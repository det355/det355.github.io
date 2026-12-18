// Staff meeting: the side panel's views (a cadet, an event, an OPORD event, an evaluation item, a discrepancy,
// a PFRA bar).
import { T, canSeeSensitive, termOf } from "../../lib/data.js";
import { esc, today, fmtDay, fmtDayY, by, pct, fs, signed, plural } from "../../lib/util.js";
import { ATT, latestColors, pfaSummary, eventApplies, attendanceStats, ladderAction, overallOf, RATING, belowGoal } from "../../lib/calc.js";
import { typeOf, PMT, pmtOf, opExtras } from "../../lib/portal.js";
import { uniformName, marksText, resultPill } from "../../lib/inspect.js";
import { icon } from "../../lib/icons.js";
import { ws } from "./report-state.js";
import { nb, none, f2Label } from "./helpers.js";
import { evStats, evalWindow, sensEvals, inspData, pfraTests, bins, f2Data } from "./week.js";
import { markOf, passes } from "../../lib/form2.js";
import { scoreText, byDate } from "../../lib/form2ui.js";

const tiles = (list) => `<div class="mt-tl">${list.filter(Boolean).map(([l, b, sm, bad]) => `<div class="${bad ? "bad" : ""}"><span>${l}</span><b>${b}</b><small>${sm || ""}</small></div>`).join("")}</div>`;
export const DRAWERS = {
  cadet(X, v) {
    const c = T("cadets").find((x) => x.id === v.id); if (!c) return "";
    const sens = canSeeSensitive(c), s = X.s;
    const st = attendanceStats(c, X.termEvs, X.A);
    const lp = ladderAction(s.ladder_pt, st.PT.unx), ll = ladderAction(s.ladder_llab, st.LLAB.unx);
    const P = pfaSummary([c], pfraTests(X), T("pfa_results")).by[c.id];
    const items = T("eval_items");
    const lab = Object.fromEntries(items.map((i) => [i.code, i.kind === "sob" ? i.code : i.label]));
    const evs = sens ? T("evaluations").filter((e) => e.cadet_id === c.id && e.eval_date >= X.termStart && e.eval_date <= X.we).sort(by((e) => e.eval_date + e.created_at)).reverse() : [];
    const n = { green: 0, yellow: 0, red: 0 }; evs.forEach((e) => { const o = overallOf(e, items); if (o) n[o]++; });
    const disc = sens ? T("discipline").filter((x) => x.cadet_id === c.id && x.incident_date >= X.termStart && x.incident_date <= X.we).sort(by((x) => x.incident_date)).reverse() : [];
    const f2s = sens ? T("form2s").filter((f) => f.cadet_id === c.id && f.assess_date >= X.termStart && f.assess_date <= X.we).sort(byDate).reverse() : [];
    const insp = sens ? T("inspections").filter((x) => x.cadet_id === c.id && x.inspection_date >= X.termStart && x.inspection_date <= X.we).sort(by((x) => x.inspection_date + x.created_at)).reverse() : [];
    const notes = sens ? T("cadet_notes").filter((x) => x.cadet_id === c.id).sort(by((x) => x.created_at)).reverse() : [];
    const counted = X.termEvs.filter((e) => e.counts && eventApplies(e, c)).sort(by((e) => e.event_date));
    const pc = (k) => [k, pct(st[k].pct), `${st[k].att} of ${st[k].att + st[k].unx}${st[k].exc ? ` · ${st[k].exc} exc` : ""}`, belowGoal(st[k].pct, s.attendance_goal)];
    const dot = { green: "var(--green)", yellow: "#E2A400", red: "var(--red)" };
    return `<h3 class="nm">${esc(c.last_name)}${c.first_name ? `<span>, ${esc(c.first_name)}</span>` : ""}</h3><p class="mt-eb">Cadet · ${esc(termOf(c.detachment_id, X.asOf).name)}</p>
      <p class="mt-sub">${[c.as_level, c.tier, c.school, c.flight && c.flight + " Flight"].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="mt-acts"><a class="btn small" href="#/cadet/${c.id}" target="_blank" rel="noopener">Full profile${icon("ext")}</a>${sens ? `<a class="btn small" href="#/evals/new?cadet=${c.id}" target="_blank" rel="noopener">New evaluation${icon("ext")}</a>` : ""}</p>
      ${tiles([pc("PT"), pc("LLAB"),
        ["Unexcused", String(st.PT.unx + st.LLAB.unx), esc([lp && `PT: ${lp.action}`, ll && `LLAB: ${ll.action}`].filter(Boolean).join(" · ") || "None"), st.PT.unx + st.LLAB.unx > 0],
        ["PFRA", P.latest == null ? "—" : fs(P.latest), P.delta != null ? `${signed(P.delta)} since first` : P.latest == null ? "No score" : "One score", P.latest == null || P.latest < s.pfa_pass],
        sens && ["Evaluations", String(evs.length), evs.length ? `${n.green} green · ${n.yellow} yel · ${n.red} red` : "None yet", n.red > 0],
        sens && ["Form 2s", f2s.length ? scoreText(f2s[0].score) : "—", f2s.length ? `Latest ${passes(f2s[0].score) ? "pass" : "fail"} · ${esc(f2s[0].event_label || "")} · ${f2s.length} filed` : "None yet", f2s.length > 0 && !passes(f2s[0].score)],
        sens && ["Discipline", String(disc.length), disc.length ? esc(disc[0].action || disc[0].reason || "") : "None", disc.length > 0],
        sens && ["Inspections", insp.length ? fs(+insp[0].score) : "—", insp.length ? `Latest ${insp[0].passed ? "pass" : "fail"} · ${insp.filter((x) => !x.passed).length} failed of ${insp.length}` : "None yet", insp.length > 0 && !insp[0].passed]])}
      ${counted.length ? `<h4>Attendance</h4><div class="ast-c mt-dots">${counted.map((e) => { const r = X.A[e.id + "|" + c.id], k = r ? ATT[r.status] : null; return `<button type="button" class="ast-i ${k ? k.cls : "none"}" data-event="${e.id}" title="${esc(fmtDay(e.event_date) + " · " + e.name + ": " + (k ? k.label : "Not taken") + (r && r.note ? " (" + r.note + ")" : ""))}"></button>`; }).join("")}</div>` : ""}
      ${sens ? `<h4>Evaluations</h4>${evs.length ? evs.slice(0, 3).map((e) => { const o = overallOf(e, items); const fl = Object.entries(e.scores || {}).filter(([, x]) => x === "yellow" || x === "red");
        return `<div class="mt-ec" style="--c:${dot[o] || "var(--line)"}"><p><b>${esc(fmtDay(e.eval_date))}</b> ${esc(e.event_label || "")} <span class="mut">· ${esc(e.evaluator_label || "")}</span> ${o ? `<span class="chip ${RATING[o].cls}">${RATING[o].label}</span>` : ""}${e.follow_up !== "none" ? ` <span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${esc(e.follow_up)} follow-up</span>` : ""}</p>
          ${fl.length ? `<p>${fl.map(([k, x]) => `<span class="chip ${RATING[x].cls}" title="${esc((e.comments || {})[k] || "")}">${esc(lab[k] || k)}</span>`).join(" ")}</p>` : ""}
          ${e.did_well ? `<p><b>Did well:</b> ${esc(e.did_well)}</p>` : ""}${e.focus_area ? `<p><b>Focus on:</b> ${esc(e.focus_area)}</p>` : ""}<p><a class="small" href="#/evals/${e.id}" target="_blank" rel="noopener">Open${icon("ext")}</a></p></div>`; }).join("") + (evs.length > 3 ? `<p class="mut small">${evs.length - 3} more on the full profile.</p>` : "") : none("None this semester.")}` : ""}
      ${insp.length ? `<h4>Inspections</h4>${insp.slice(0, 3).map((x) => `<p class="mt-li"><b>${esc(fmtDay(x.inspection_date))}</b> ${resultPill(x)} ${esc(x.event_label || "")} · ${esc(uniformName(x.uniform))}<br><span class="mut">${esc(marksText(x))}${x.comments ? ` · ${esc(x.comments)}` : ""}</span></p>`).join("")}${insp.length > 3 ? `<p class="mut small">${insp.length - 3} more on the full profile.</p>` : ""}` : ""}
      ${disc.length ? `<h4>Discipline</h4>${disc.map((x) => `<p class="mt-li"><b>${esc(fmtDay(x.incident_date))}</b>${x.opord ? ` · OPORD ${esc(x.opord)}` : ""} · ${esc(x.reason || "")}${x.action ? ` · ${esc(x.action)}` : ""}</p>`).join("")}` : ""}
      ${sens ? `<h4>Observations</h4>${notes.slice(0, 4).map((x) => `<p class="mt-li"><b>${esc(fmtDay(x.created_at))}</b> <span class="mut">${esc(x.source || "")}</span><br>${esc(x.body)}</p>`).join("")}${notes.length > 4 ? `<p class="mut small">${notes.length - 4} more on the full profile.</p>` : ""}
        <form class="mt-obs" data-obs="${c.id}"><textarea name="body" required placeholder="Add an observation. Staff can read it; the cadet can't." aria-label="New observation"></textarea><div><button class="btn small primary">Save observation</button> <span class="mt-ok mut small"></span></div></form>` : ""}`;
  },

  event(X, v) {
    const e = X.evs.find((x) => x.id === v.id) || T("events").find((x) => x.id === v.id); if (!e) return "";
    const s = evStats(X, e);
    const grp = (k, label, cls, open = true) => {
      const l = s.g[k].sort(by((c) => c.last_name)); if (!l.length) return "";
      const names = `<div data-list>${l.map((c) => { const r = X.A[e.id + "|" + c.id]; return nb(X, c, r && r.note ? ` <small>${esc(r.note)}</small>` : ""); }).join("")}</div>`;
      return open ? `<h4><i class="sw ${cls}"></i>${label} <span class="mut">${l.length}</span></h4>${names}` : `<details class="mt-more"><summary><i class="sw ${cls}"></i>${label} <span class="mut">${l.length}</span></summary>${names}</details>`;
    };
    return `<h3 class="nm">${esc(e.name)}</h3><p class="mt-eb">${esc(e.kind)} · ${esc(fmtDayY(e.event_date))}${e.counts ? "" : " · not counted"}</p>
      <p class="mt-acts"><a class="btn small" href="#/attendance/event/${e.id}" target="_blank" rel="noopener">Take or fix attendance${icon("ext")}</a></p>
      ${tiles([["Attended", s.pct == null ? "—" : pct(s.pct), `${s.att} of ${s.cs.length}`, belowGoal(s.pct, X.s.attendance_goal)], ["Unexcused", String(s.unx), "", s.unx > 0], ["Excused", String(s.g.excused.length), s.g.pending.length ? `${s.g.pending.length} pending` : ""]])}
      ${grp("unexcused", "Unexcused", "a-u")}${grp("pending", "Pending", "a-pe")}${grp("excused", "Excused", "a-e")}${grp("late", "Late", "a-l")}${grp("none", "Not marked yet", "none")}${grp("present", "Present", "a-p", false)}`;
  },

  oe(X, v, counts) {
    const oe = T("opord_events").find((x) => x.id === v.id); if (!oe) return "";
    const ev = oe.event_id ? X.evs.find((e) => e.id === oe.event_id) : null;
    const s = ev ? evStats(X, ev) : null;
    const su = oe.signup ? counts[oe.id] || { n: 0 } : null;
    const row = (l, x) => (x ? `<div><span>${l}</span><p>${esc(x)}</p></div>` : "");
    return `<h3 class="nm">${esc(oe.name)}</h3><p class="mt-eb">${esc(typeOf(oe))} · ${PMT[pmtOf(oe)]}</p>
      <div class="mt-kv">${row("When", [fmtDayY(oe.event_date), oe.time_text].filter(Boolean).join(" · "))}${row("Where", [oe.location, oe.address].filter(Boolean).join(", "))}${row("Uniform", oe.uod)}
        ${su ? `<div><span>Sign-ups</span><p>${su.n}${oe.signup_cap ? ` of ${oe.signup_cap}` : ""} signed up</p></div>` : ""}
        ${opExtras(oe).filter(([l]) => l !== "Address").map(([l, x]) => `<div><span>${l}</span><p>${x}</p></div>`).join("")}</div>
      ${ev ? `<h4>Attendance</h4><button type="button" class="mt-ev wide" data-event="${ev.id}"><span class="k">${esc(ev.name)}</span><span class="p${belowGoal(s.pct, X.s.attendance_goal) ? " bad" : ""}">${s.pct == null ? "—" : pct(s.pct)}</span><span class="m">${s.att} there · ${s.unx} unexcused · ${s.g.excused.length} excused${s.g.none.length ? ` · ${s.g.none.length} not marked` : ""}. Click for names.</span></button>` : oe.event_date && oe.event_date <= today() ? `<p class="mt-cap">No attendance event is linked to this yet. Publishing the OPORD makes one.</p>` : ""}`;
  },

  item(X, v) {
    const items = T("eval_items");
    const it = items.find((i) => i.code === v.id);
    const pool = v.mode === "week" ? sensEvals(X).filter((e) => e.eval_date >= ws && e.eval_date <= X.we) : Object.values(latestColors(sensEvals(X), items, evalWindow(X, v.mode))).map((x) => x.ev);
    const hit = pool.filter((e) => ["yellow", "red"].includes((e.scores || {})[v.id])).sort(by((e) => (e.scores[v.id] === "red" ? "0" : "1") + X.C[e.cadet_id].last_name));
    return `<h3 class="nm">${esc(it ? (it.kind === "sob" ? `${it.code} ${it.label}` : it.label) : v.id)}</h3><p class="mt-eb">${it && it.kind === "sob" ? "SOB" : "Trait"} · ${v.mode === "week" ? "dated this week" : "latest to date"}</p><p class="mt-sub">${plural(hit.length, "cadet")} below green</p>
      <div data-list>${hit.map((e) => { const c = X.C[e.cadet_id], r = e.scores[v.id], cm = (e.comments || {})[v.id]; return `<div class="mt-ec" style="--c:${r === "red" ? "var(--red)" : "#E2A400"}"><p>${nb(X, c)} <span class="chip ${RATING[r].cls}">${RATING[r].label}</span> <span class="mut small">${esc(fmtDay(e.eval_date))} · ${esc(e.event_label || "")}</span></p>${cm ? `<p>${esc(cm)}</p>` : ""}</div>`; }).join("") || none("Nobody.")}</div>`;
  },

  form2(X, v) {
    const F = f2Data(X, v.mode), loc = v.id.startsWith("loc:") ? v.id.slice(4) : null;
    const hit = F.pool.filter((f) => (loc ? (f.loc || {})[loc] === "F" : markOf(f.marks, v.id) === -1)).sort(by((f) => X.C[f.cadet_id].last_name + f.assess_date));
    return `<h3 class="nm">${esc(f2Label(v.id))}</h3><p class="mt-eb">Form 2 · ${F.week ? "dated this week" : "each cadet's latest this semester"}</p><p class="mt-sub">${plural(hit.length, "cadet")} ${loc ? "marked Fail" : "with a −1"}</p>
      <div data-list>${hit.map((f) => { const cm = loc ? "" : (f.comments || {})[v.id]; return `<div class="mt-ec" style="--c:var(--red)"><p>${nb(X, X.C[f.cadet_id])} <span class="mut small">${esc(fmtDay(f.assess_date))} · ${esc(f.event_label || "")} · ${esc(f.assessor_label || "")}</span></p>${cm ? `<p>${esc(cm)}</p>` : ""}<p><a class="small" href="#/form2/${f.id}" target="_blank" rel="noopener">Open the Form 2${icon("ext")}</a></p></div>`; }).join("") || none("Nobody.")}</div>`;
  },

  insp(X, v) {
    const I = inspData(X), pool = I.scope === "week" ? I.wk : I.term;
    const hit = pool.filter((i) => (v.id === "Knowledge question" ? i.missed > 0 : (i.marks || []).includes(v.id))).sort(by((i) => X.C[i.cadet_id].last_name + i.inspection_date));
    return `<h3 class="nm">${esc(v.id === "Knowledge question" ? "Knowledge questions missed" : v.id)}</h3><p class="mt-eb">Inspection discrepancy · ${I.scope === "week" ? "this week" : "this semester"}</p><p class="mt-sub">${plural(hit.length, "inspection")}</p>
      <div data-list>${hit.map((i) => `<div class="mt-ec" style="--c:${i.passed ? "#E2A400" : "var(--red)"}"><p>${nb(X, X.C[i.cadet_id])} ${resultPill(i)} <span class="mut small">${esc(fmtDay(i.inspection_date))} · ${esc(i.event_label || "")} · ${esc(uniformName(i.uniform))}</span></p>${i.comments ? `<p>${esc(i.comments)}</p>` : ""}</div>`).join("") || none("Nobody.")}</div>`;
  },

  bin(X, v) {
    const b = bins(X.s)[v.id];
    const P = pfaSummary(X.cad, pfraTests(X), T("pfa_results"));
    const l = X.cad.filter((c) => b.has(P.by[c.id].latest)).sort(by((c) => (P.by[c.id].latest ?? -1)));
    return `<h3 class="nm">${esc(b.label === "None" ? "No complete score" : b.label)}</h3><p class="mt-eb">PFRA · latest score</p><p class="mt-sub">${plural(l.length, "cadet")}</p>
      <div data-list>${l.map((c) => nb(X, c, P.by[c.id].latest != null ? ` <small>${fs(P.by[c.id].latest)}${P.by[c.id].delta ? ` · ${signed(P.by[c.id].delta)}` : ""}</small>` : "")).join("") || none("Nobody.")}</div>`;
  },
};

// The panel around the view on top of the stack: Back, previous/next through a list, and Close.
export function panelHtml(stack, body) {
  const v = stack[stack.length - 1];
  const i = v.list ? v.list.indexOf(v.id) : -1;
  const nav = v.list && v.list.length > 1 && i >= 0 ? `<span class="mt-drn"><button type="button" data-drstep="-1" aria-label="Previous"${i <= 0 ? " disabled" : ""}>${icon("chevl")}</button>${i + 1} of ${v.list.length}<button type="button" data-drstep="1" aria-label="Next"${i >= v.list.length - 1 ? " disabled" : ""}>${icon("chev")}</button></span>` : "";
  return `<div class="mt-drh">${stack.length > 1 ? `<button type="button" class="linkbtn" data-dr="back">${icon("back")}Back</button>` : ""}${nav}<span class="sp"></span><button type="button" class="mt-x" data-dr="close" aria-label="Close">${icon("x")}</button></div><div class="mt-drb">${body}</div>`;
}
