// My record: a cadet's own attendance, PFRA scores, LLAB evaluations, inspections and discipline. Nothing about anyone else.
import { need, T, myCadet, settingsFor, sameTerm, termOf, termsFor, statusTag } from "../lib/data.js";
import { esc, today, fmtDay, fs, pct, plural, by } from "../lib/util.js";
import { attendanceStats, attKey, ATT, eventApplies, pfaSummary, belowGoal, RATING, overallOf } from "../lib/calc.js";
import { resultPill, uniformName, marksText } from "../lib/inspect.js";
import { sortItems, shortNames, ratedItems, evalCard, ratingGrid } from "../lib/evals.js";

const termRef = {}; // the semester picked on this page, per cadet

export async function render(el) {
  await need("cadets", "events", "attendance", "pfa_tests", "pfa_results", "det_settings", "flight_roles", "inspections", "discipline", "evaluations", "eval_items");
  const c = myCadet();
  if (!c) { el.innerHTML = `<div class="panel empty" style="margin-top:30px">Your account isn't linked to a roster row yet. Ask an admin to link it (Admin &rsaquo; Accounts). Until then, <a href="#/calendar">the Calendar</a> and <a href="#/todo">your to-do</a> work as usual.</div>`; return; }
  const det = c.detachment_id, s = settingsFor(det);
  const ref = termRef[c.id] || today(), term = termOf(det, ref), ts = termsFor(det);
  const evs = sameTerm(T("events").filter((e) => e.detachment_id === det), ref).filter((e) => eventApplies(e, c)).sort(by((e) => e.event_date));
  const A = attKey(T("attendance").filter((a) => a.cadet_id === c.id));
  const st = attendanceStats(c, evs, A, today());
  const P = pfaSummary([c], T("pfa_tests").filter((t) => t.detachment_id === det), T("pfa_results").filter((r) => r.cadet_id === c.id));
  const p = P.by[c.id];
  const rows = P.tests.map((t, i) => ({ t, r: p.recs[i], v: p.sc[i] })).filter((x) => x.r).reverse();
  const past = evs.filter((e) => e.event_date <= today()).reverse();
  const roles = T("flight_roles").filter((r) => r.cadet_id === c.id).sort(by((r) => r.week_start)).reverse().slice(0, 8);
  const cls = (v) => (belowGoal(v, s.attendance_goal) ? "neg" : "");
  const nextT = ts[ts.findIndex((t) => t.start === term.start) + 1];
  const inT = (d) => d >= (term.start || "") && (!nextT || d < nextT.start);
  const insp = T("inspections").filter((i) => i.cadet_id === c.id && inT(i.inspection_date)).sort(by((i) => i.inspection_date + i.created_at)).reverse();
  const disc = T("discipline").filter((d) => d.cadet_id === c.id).sort(by((d) => d.incident_date + d.created_at)).reverse();
  // LLAB evaluations, oldest first. GMC always get the panel; anyone else once they've been evaluated.
  const items = sortItems(T("eval_items")), lab = shortNames(items);
  const mine = T("evaluations").filter((e) => e.cadet_id === c.id), showEv = c.tier === "GMC" || mine.length > 0;
  const ev = mine.filter((e) => inT(e.eval_date)).sort(by((e) => e.eval_date + e.created_at));
  const lastO = ev.length ? overallOf(ev[ev.length - 1], items) : null, rated = ratedItems(ev, items);

  el.innerHTML = `${ts.length > 1 ? `<div class="toolbar no-print pf-tb"><label class="pf-term">Semester <select id="term">${[...ts].reverse().map((t) => `<option value="${t.start || t.first || "0001-01-01"}"${t.start === term.start ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label></div>` : ""}
  <header class="prof-h"><div><h1>${esc(c.last_name)}${c.first_name ? `, ${esc(c.first_name)}` : ""}</h1>
      <div class="sub">${["My record", term.name, c.as_level, c.tier, c.flight && c.flight + " Flight", c.directorate].filter(Boolean).map(esc).join(" · ")}${c.status !== "active" ? ` · ${statusTag(c)}` : ""}</div></div>
    <div class="keys"><div><span>PT attendance</span><b class="${cls(st.PT.pct)}">${pct(st.PT.pct)}</b></div><div><span>LLAB attendance</span><b class="${cls(st.LLAB.pct)}">${pct(st.LLAB.pct)}</b></div>
      <div><span>Unexcused</span><b class="${st.PT.unx + st.LLAB.unx ? "neg" : ""}">${st.PT.unx + st.LLAB.unx}</b></div><div><span>Latest PFRA</span><b class="${p.latest != null && p.latest < s.pfa_pass ? "neg" : ""}">${p.latest == null ? "None" : fs(p.latest)}</b></div>
      <div><span>Latest inspection</span><b class="${insp.length && !insp[0].passed ? "neg" : ""}">${insp.length ? `${fs(+insp[0].score)}` : "None"}</b></div>
      ${showEv ? `<div><span>Latest evaluation</span><b class="${lastO === "red" ? "neg" : ""}">${ev.length ? (lastO ? RATING[lastO].label : "No rating") : "None"}</b></div>` : ""}</div></header>
  <div class="split"><div>
    ${showEv ? `<section class="panel"><h2>Evaluations · ${esc(term.name)}</h2>${ev.length ? [...ev].reverse().map((e) => evalCard(e, items, lab)).join("")
      + (rated.length ? `<div class="mx-h"><h3>Every rated SOB and trait</h3></div>${ratingGrid(ev, rated, false)}` : "") : `<p class="mut">No evaluations yet this semester.</p>`}</section>` : ""}
    <section class="panel"><h2>Attendance · ${esc(term.name)}</h2>
      <p class="note">Percent is attended (present or late) out of attended plus unexcused. Excused absences don't count against you. The goal is ${pct(s.attendance_goal)}. ${plural(st.PT.exc + st.LLAB.exc, "excused absence")}${st.PT.pend + st.LLAB.pend ? `, ${st.PT.pend + st.LLAB.pend} pending` : ""}.</p>
      ${past.length ? `<table class="t"><thead><tr><th>Date</th><th>Event</th><th>Status</th><th>Note</th></tr></thead><tbody>${past.map((e) => { const a = A[e.id + "|" + c.id], k = a && ATT[a.status]; return `<tr><td class="nowrap">${esc(fmtDay(e.event_date))}</td><td>${esc(e.name)}${e.counts ? "" : ' <span class="tag">Voluntary</span>'}</td><td>${k ? `<span class="chip ${k.cls}">${k.label}</span>` : '<span class="mut small">Not taken yet</span>'}</td><td class="mut small">${esc(a && a.note ? a.note : "")}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">No events yet this semester.</p>`}
      <p class="note" style="margin:12px 0 0">Think something's wrong? Tell your flight commander or the A1.</p></section></div>
    <div>
      <section class="panel"><h2>PFRA</h2>${rows.length ? `<table class="t"><thead><tr><th>Test</th><th class="num">Push-ups</th><th class="num">Sit-ups</th><th class="num">Run</th><th class="num">Score</th></tr></thead><tbody>
        ${rows.map(({ t, r, v }) => `<tr><td><b>${esc(t.name)}</b><div class="mut small">${t.test_date ? esc(fmtDay(t.test_date)) : ""}${t.official ? " · official" : ""}</div></td><td class="num">${r.pushups ?? ""}</td><td class="num">${r.situps ?? ""}</td><td class="num">${esc(r.run_time || "")}</td>
          <td class="num"><b class="${v != null && v < s.pfa_pass ? "neg" : ""}">${v == null ? esc(r.status || "") : fs(v)}</b></td></tr>`).join("")}</tbody></table>` : `<p class="mut">No PFRA scores yet.</p>`}</section>
      <section class="panel"><h2>Inspections · ${esc(term.name)}</h2>${insp.length ? `<table class="t"><thead><tr><th>Date</th><th>Uniform</th><th class="num">Result</th></tr></thead><tbody>
        ${insp.map((i) => `<tr><td class="nowrap"><b>${esc(fmtDay(i.inspection_date))}</b><div class="mut small">${esc(i.event_label || "")}</div></td><td>${esc(uniformName(i.uniform))}<div class="mut small">${esc(marksText(i))}</div>${i.comments ? `<div class="small">${esc(i.comments)}</div>` : ""}<div class="mut small">Inspected by ${esc(i.inspector_label)}</div></td><td class="num">${resultPill(i)}</td></tr>`).join("")}</tbody></table>
        <p class="note" style="margin:10px 0 0">Appearance is 80 points and each knowledge question is 10. Pass is ${fs(s.insp_pass)} or better with at least one knowledge question right.</p>` : `<p class="mut">No inspections yet this semester.</p>`}</section>
      <section class="panel"><h2>Discipline</h2>${disc.length ? `<table class="t"><thead><tr><th>Date</th><th>Reason</th><th>Action</th></tr></thead><tbody>${disc.map((d) => `<tr><td class="nowrap">${esc(fmtDay(d.incident_date))}${d.opord ? `<div class="mut small">OPORD ${esc(d.opord)}</div>` : ""}</td><td>${esc(d.reason)}</td><td>${esc(d.action)}</td></tr>`).join("")}</tbody></table>` : `<p class="mut">Nothing on file.</p>`}</section>
      ${roles.length ? `<section class="panel"><h2>Flight positions</h2><table class="t"><tbody>${roles.map((r) => `<tr><td class="nowrap">${esc(fmtDay(r.week_start))}</td><td><b>${esc(r.position)}</b></td><td class="mut">${esc(r.flight)}</td></tr>`).join("")}</tbody></table></section>` : ""}
    </div></div>`;
  el.querySelector("#term")?.addEventListener("change", (e) => { termRef[c.id] = e.target.value; render(el); });
}
