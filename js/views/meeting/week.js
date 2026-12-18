// Staff meeting: the week's data, worked out from the loaded tables, and the one-line summary per section.
import { T, settingsFor, canSeeSensitive, sameTerm, termOf } from "../../lib/data.js";
import { today, addDays, by, groupBy, pct, fs, plural, lastNames } from "../../lib/util.js";
import { attKey, ATTENDED, latestColors, pfaSummary, eventApplies } from "../../lib/calc.js";
import { ladderData } from "../attendance.js";
import { opordOf, opordFor, eventsOf } from "../../lib/portal.js";
import { ws, evMode } from "./report-state.js";
import { lines } from "./helpers.js";
import { CODES, CHARACTER, markOf, passes } from "../../lib/form2.js";
import { latestBy } from "../../lib/form2ui.js";

export function ctx(det) {
  const we = addDays(ws, 6), nws = addDays(ws, 7), nwe = addDays(ws, 13);
  const asOf = we < today() ? we : today();
  const s = settingsFor(det);
  const all = T("cadets").filter((c) => c.detachment_id === det);
  const C = Object.fromEntries(all.map((c) => [c.id, c]));
  const cad = all.filter((c) => c.status === "active");
  const evs = T("events").filter((e) => e.detachment_id === det);
  const termStart = termOf(det, asOf).start || "";
  const termEvs = sameTerm(evs, asOf).filter((e) => e.event_date <= asOf);
  const A = attKey(T("attendance"));
  const sch = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date);
  const opNow = opordFor(det, ws), opNext = opordFor(det, nws);
  const nNow = opNow ? opNow.number : opordOf(sch.filter((x) => x.event_date >= ws && x.event_date <= we));
  const nNext = opNext ? opNext.number : opordOf(sch.filter((x) => x.event_date >= nws && x.event_date <= nwe));
  const weekEvs = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date + e.name));
  // C/Wang, E. when two cadets share a last name.
  const nm = Object.fromEntries(lastNames(all).map((l, i) => [all[i].id, "C/" + l]));
  return { det, s, we, nws, nwe, asOf, all, C, cad, evs, termStart, termEvs, A, sch, opNow, opNext, nNow, nNext, weekEvs, nm };
}

// Who was at an event: the cadets it applies to, grouped by mark.
export function evStats(X, e) {
  const cs = X.all.filter((c) => eventApplies(e, c) && (c.status === "active" || X.A[e.id + "|" + c.id]));
  const g = { unexcused: [], pending: [], excused: [], late: [], present: [], none: [] };
  cs.forEach((c) => {
    const a = X.A[e.id + "|" + c.id];
    const k = !a ? "none" : a.status === "late" ? "late" : ATTENDED.has(a.status) ? "present" : g[a.status] ? a.status : "excused";
    g[k].push(c);
  });
  const att = g.present.length + g.late.length, unx = g.unexcused.length;
  return { cs, g, att, unx, pct: att + unx ? att / (att + unx) : null };
}
export const autoTitle = (X) => (X.nNow != null ? `OPORD ${X.nNow} DEBRIEF & OPORD ${X.nNext ?? X.nNow + 1} WING STAFF` : "OPS DEBRIEF & WING STAFF");
export const evalWindow = (X, mode) => (mode === "week" ? { from: ws, to: X.we } : { to: X.we });
export const sensEvals = (X) => T("evaluations").filter((e) => X.C[e.cadet_id] && canSeeSensitive(X.C[e.cadet_id]));

// Form 2s for the Evaluations slide, the same way round as the evaluations: those dated this week, or each
// cadet's latest this semester. "Most often -1" counts the competencies marked -1 and the Leader of
// character lines marked Fail (keyed loc:live and so on).
export const f2Short = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + fs(Math.abs(n));
export function f2Data(X, mode = evMode) {
  const all = T("form2s").filter((f) => X.C[f.cadet_id] && canSeeSensitive(X.C[f.cadet_id]) && f.assess_date <= X.we);
  const pool = mode === "week" ? all.filter((f) => f.assess_date >= ws) : Object.values(latestBy(all.filter((f) => f.assess_date >= X.termStart)));
  const name = (f) => X.C[f.cadet_id].last_name;
  const fails = pool.filter((f) => !passes(f.score)).sort((a, b) => a.score - b.score || name(a).localeCompare(name(b)));
  const n = {};
  pool.forEach((f) => {
    CODES.forEach((c) => { if (markOf(f.marks, c) === -1) n[c] = (n[c] || 0) + 1; });
    CHARACTER.forEach(([k]) => { if ((f.loc || {})[k] === "F") n["loc:" + k] = (n["loc:" + k] || 0) + 1; });
  });
  const order = [...CODES, ...CHARACTER.map(([k]) => "loc:" + k)];
  const top = Object.entries(n).sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0])).slice(0, 6);
  const avg = pool.length ? pool.reduce((s, f) => s + (+f.score || 0), 0) / pool.length : null;
  const events = [...new Set([...pool].sort(by((f) => f.assess_date)).map((f) => f.event_label).filter(Boolean))];
  return { pool, fails, top, avg, events, week: mode === "week" };
}
// Inspections staff may see (POC: GMC only), this week and this semester to date.
export function inspData(X) {
  const all = T("inspections").filter((i) => X.C[i.cadet_id] && canSeeSensitive(X.C[i.cadet_id]) && i.inspection_date <= X.we);
  const wk = all.filter((i) => i.inspection_date >= ws), term = all.filter((i) => i.inspection_date >= X.termStart);
  const fails = wk.filter((i) => !i.passed).sort(by((i) => +i.score));
  const avg = wk.length ? wk.reduce((a, i) => a + +i.score, 0) / wk.length : null;
  // Most common discrepancies: this week's, or the semester's when nothing was inspected this week.
  const pool = wk.length ? wk : term, f = {};
  pool.forEach((i) => { (i.marks || []).forEach((m) => (f[m] = (f[m] || 0) + 1)); if (i.missed) f["Knowledge question"] = (f["Knowledge question"] || 0) + i.missed; });
  const top = Object.entries(f).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  const rep = Object.entries(groupBy(term.filter((i) => !i.passed), (i) => i.cadet_id)).filter(([, l]) => l.length > 1).map(([id, l]) => ({ c: X.C[id], n: l.length })).sort((a, b) => b.n - a.n || a.c.last_name.localeCompare(b.c.last_name));
  return { all, wk, term, fails, avg, top, rep, scope: wk.length ? "week" : "term" };
}
export const lad = (X) => (X.lad ||= ladderData(X.we, X.det));
export const pfraTests = (X) => T("pfa_tests").filter((t) => t.detachment_id === X.det && (!t.test_date || t.test_date <= X.we));
// A week's lines: the OPORD's events if it has any, else attendance events plus master schedule lines.
export function weekLines(X, from, to, op) {
  if (op) { const l = eventsOf(op); if (l.length) return l.map((e) => ({ oe: e, name: e.name, date: e.event_date, time: e.time_text, where: e.location, uod: e.uod })); }
  const evs = X.evs.filter((e) => e.event_date >= from && e.event_date <= to);
  const key = (n, dt) => n.toLowerCase().replace(/[^a-z0-9]+/g, "") + dt;
  const have = new Set(evs.map((e) => key(e.name, e.event_date)));
  const extra = X.sch.filter((x) => x.name && x.event_date >= from && x.event_date <= to && !have.has(key(x.name, x.event_date)));
  return [...evs.map((e) => ({ ev: e, name: e.name, date: e.event_date })), ...extra.map((x) => ({ name: x.name, date: x.event_date }))].sort((a, b) => a.date.localeCompare(b.date));
}
// "A3 - need two more PTLs", "A3: …" or "A3 need…" → ["A3", "need two more PTLs"]. A bare "A3" raised nothing.
export function roadParts(l) {
  let m = l.match(/^(A\d+(?:\/\d+)?|Wing Staff)\b\s*(?:[:\-–—]\s*)?(.*)$/i);
  if (m) return [m[1], m[2].trim()];
  m = l.match(/^([^:\-–—]{1,18}?)\s*[:\-–—]\s*(.+)$/);
  return m ? [m[1], m[2].trim()] : ["", l];
}

// One short line per section, for the agenda rail and the overview cards.
export function heads(X, D) {
  const H = {};
  const op = X.opNow;
  H.opord = op ? { b: `#${op.number}`, t: `${plural(eventsOf(op).length, "event")}${op.published ? "" : " · draft"}` } : X.nNow != null ? { b: `#${X.nNow}`, t: "From the master schedule" } : { b: "", t: "No OPORD this week" };
  let att = 0, unx = 0;
  X.weekEvs.filter((e) => e.counts).forEach((e) => { const s = evStats(X, e); att += s.att; unx += s.unx; });
  const up = lad(X).filter((x) => x.ptNew || x.llabNew).length;
  H.attendance = { b: att + unx ? pct(att / (att + unx)) : "", t: att + unx ? `${pct(att / (att + unx))} attended · ${unx} unexcused${up ? ` · ${up} up the ladder` : ""}` : "Nothing taken this week", bad: unx > 0 };
  const disc = T("discipline").filter((x) => X.C[x.cadet_id] && canSeeSensitive(X.C[x.cadet_id]) && x.incident_date >= ws && x.incident_date <= X.we).length;
  H.discipline = { b: disc ? String(disc) : "", t: disc ? plural(disc, "new entry", "new entries") : "No new entries", bad: disc > 0 };
  const I = inspData(X);
  H.inspections = { b: I.wk.length ? (I.fails.length ? String(I.fails.length) : String(I.wk.length)) : "", t: I.wk.length ? `${plural(I.wk.length, "inspected", "inspected")} · ${I.fails.length} failed · average ${fs(I.avg)}` : "None this week", bad: I.fails.length > 0 };
  const col = latestColors(sensEvals(X), T("eval_items"), evalWindow(X, evMode));
  const n = { green: 0, yellow: 0, red: 0 }; Object.values(col).forEach((x) => n[x.color]++);
  const ne = n.green + n.yellow + n.red;
  H.evals = { b: ne ? String(ne) : "", t: ne ? `${n.green} green · ${n.yellow} yellow · ${n.red} red` : evMode === "week" ? "None dated this week" : "None yet", bad: n.red > 0 };
  const tests = pfraTests(X);
  const P = pfaSummary(X.cad, tests, T("pfa_results"));
  const below = X.cad.filter((c) => P.by[c.id].latest == null || P.by[c.id].latest < X.s.pfa_pass).length;
  H.pfra = { b: tests.length ? String(below) : "", t: tests.length ? `${below} below ${fs(X.s.pfa_pass)} or no score` : "No tests yet", bad: below > 0 };
  const pts = ["strengths", "weaknesses", "lessons"].reduce((a, k) => a + lines(D[k]).length, 0);
  H.debrief = { b: pts ? String(pts) : "", t: pts ? plural(pts, "point") : "Nothing typed yet" };
  H.aar = { b: D.aars.length ? String(D.aars.length) : "", t: D.aars.length ? D.aars.map((a) => a.title || "AAR").join(", ") : "None this week" };
  const nx = weekLines(X, X.nws, X.nwe, X.opNext).length + lines(D.upcoming).length;
  H.upcoming = { b: nx ? String(nx) : "", t: X.nNext != null ? `OPORD ${X.nNext} · ${plural(nx, "item")}` : plural(nx, "item") };
  const rb = lines(D.roadblocks).filter((l) => roadParts(l)[1]).length;
  H.roadblocks = { b: rb ? String(rb) : "", t: rb ? plural(rb, "roadblock") : "None raised", bad: rb > 0 };
  H.other = { b: D.other.length ? String(D.other.length) : "", t: D.other.length ? D.other.map((a) => a.title || "Topic").join(", ") : "Nothing added" };
  return H;
}

export function bins(s) {
  const p = +s.pfa_pass, t = +s.pfa_top;
  const cut = [...new Set([0, 70, 75, 80, p, (p + t) / 2, t, 100.01])].filter((x) => x <= 100.01).sort((a, b) => a - b);
  const out = [{ label: "None", cls: "low", has: (v) => v == null }];
  for (let i = 0; i < cut.length - 1; i++) {
    const lo = cut[i], hi = cut[i + 1];
    out.push({ label: lo === 0 ? `< ${fs(hi)}` : hi > 100 ? `${fs(lo)}+` : `${fs(lo)}–${fs(hi)}`, cls: hi <= p ? "low" : lo >= t ? "top" : "", has: (v) => v != null && v >= lo && v < hi });
  }
  return out;
}
