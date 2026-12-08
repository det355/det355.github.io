// My record: a cadet's own attendance and PFRA scores. Nothing about anyone else, and no evaluations.
import { need, T, myCadet, settingsFor, sameTerm, termOf, termsFor, statusTag } from "../lib/data.js";
import { esc, today, fmtDay, fs, pct, plural, by } from "../lib/util.js";
import { attendanceStats, attKey, ATT, eventApplies, pfaSummary } from "../lib/calc.js";

let termRef = null;

export async function render(el) {
  await need("cadets", "events", "attendance", "pfa_tests", "pfa_results", "det_settings", "flight_roles");
  const c = myCadet();
  if (!c) { el.innerHTML = `<div class="panel empty" style="margin-top:30px">Your account isn't linked to a roster row yet. Ask an admin to link it (Admin &rsaquo; Units).</div>`; return; }
  const det = c.detachment_id, s = settingsFor(det);
  const ref = termRef || today(), term = termOf(det, ref), ts = termsFor(det);
  const evs = sameTerm(T("events").filter((e) => e.detachment_id === det), ref).filter((e) => eventApplies(e, c)).sort(by((e) => e.event_date));
  const A = attKey(T("attendance").filter((a) => a.cadet_id === c.id));
  const st = attendanceStats(c, evs, A, today());
  const P = pfaSummary([c], T("pfa_tests").filter((t) => t.detachment_id === det), T("pfa_results").filter((r) => r.cadet_id === c.id));
  const p = P.by[c.id];
  const rows = P.tests.map((t, i) => ({ t, r: p.recs[i], v: p.sc[i] })).filter((x) => x.r).reverse();
  const past = evs.filter((e) => e.event_date <= today()).reverse();
  const roles = T("flight_roles").filter((r) => r.cadet_id === c.id).sort(by((r) => r.week_start)).reverse().slice(0, 8);
  const cls = (v) => (v != null && v < s.attendance_goal ? "neg" : "");

  el.innerHTML = `<header class="prof-h"><div><div class="eyebrow"><span>My record</span><span>${esc(term.name)}</span></div><h1>${esc(c.last_name)}${c.first_name ? `, ${esc(c.first_name)}` : ""}</h1>
      <div class="sub">${[c.as_level, c.tier, c.flight, c.squadron, c.directorate].filter(Boolean).map(esc).join(" · ")}${c.status !== "active" ? ` · ${statusTag(c)}` : ""}</div></div>
    <div class="keys"><div><span>PT attendance</span><b class="${cls(st.PT.pct)}">${pct(st.PT.pct)}</b></div><div><span>LLAB attendance</span><b class="${cls(st.LLAB.pct)}">${pct(st.LLAB.pct)}</b></div>
      <div><span>Unexcused</span><b class="${st.PT.unx + st.LLAB.unx ? "neg" : ""}">${st.PT.unx + st.LLAB.unx}</b></div><div><span>Latest PFRA</span><b class="${p.latest != null && p.latest < s.pfa_pass ? "neg" : ""}">${p.latest == null ? "None" : fs(p.latest)}</b></div></div></header>
  <div class="split">
    <section class="panel"><h2>Attendance · ${esc(term.name)}</h2>
      ${ts.length > 1 ? `<div class="toolbar"><select id="term" aria-label="Semester">${[...ts].reverse().map((t) => `<option value="${t.start || t.first || "0001-01-01"}"${t.start === term.start ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>` : ""}
      <p class="note">Percent is attended (present, late, Alt PT or made up) out of attended plus unexcused. Excused absences don't count against you. The goal is ${pct(s.attendance_goal)}. ${plural(st.PT.exc + st.LLAB.exc, "excused absence")}${st.PT.pend + st.LLAB.pend ? `, ${st.PT.pend + st.LLAB.pend} pending` : ""}.</p>
      ${past.length ? `<table class="t"><thead><tr><th>Date</th><th>Event</th><th>Status</th><th>Note</th></tr></thead><tbody>${past.map((e) => { const a = A[e.id + "|" + c.id], k = a && ATT[a.status]; return `<tr><td class="nowrap">${esc(fmtDay(e.event_date))}</td><td>${esc(e.name)}${e.counts ? "" : ' <span class="tag">Voluntary</span>'}</td><td>${k ? `<span class="chip ${k.cls}">${k.label}</span>` : '<span class="mut small">Not taken yet</span>'}</td><td class="mut small">${esc(a && a.note ? a.note : "")}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">No events yet this semester.</p>`}
      <p class="note" style="margin:12px 0 0">Think something's wrong? Tell your flight commander or the A1.</p></section>
    <div>
      <section class="panel"><h2>PFRA</h2>${rows.length ? `<table class="t"><thead><tr><th>Test</th><th class="num">Push-ups</th><th class="num">Sit-ups</th><th class="num">Run</th><th class="num">Score</th></tr></thead><tbody>
        ${rows.map(({ t, r, v }) => `<tr><td><b>${esc(t.name)}</b><div class="mut small">${t.test_date ? esc(fmtDay(t.test_date)) : ""}${t.official ? " · official" : ""}</div></td><td class="num">${r.pushups ?? ""}</td><td class="num">${r.situps ?? ""}</td><td class="num">${esc(r.run_time || "")}</td>
          <td class="num"><b class="${v != null && v < s.pfa_pass ? "neg" : ""}">${v == null ? esc(r.status || "") : fs(v)}</b></td></tr>`).join("")}</tbody></table>` : `<p class="mut">No PFRA scores yet.</p>`}</section>
      ${roles.length ? `<section class="panel"><h2>Flight positions</h2><table class="t"><tbody>${roles.map((r) => `<tr><td class="nowrap">${esc(fmtDay(r.week_start))}</td><td><b>${esc(r.position)}</b></td><td class="mut">${esc(r.flight)}</td></tr>`).join("")}</tbody></table></section>` : ""}
    </div></div>`;
  el.querySelector("#term")?.addEventListener("change", (e) => { termRef = e.target.value; render(el); });
}
