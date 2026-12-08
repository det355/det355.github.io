import { S, need, T, cadetsActive, inDet, isCadre, canSeeSensitive, settingsFor, defaultDet } from "../lib/data.js";
import { eyebrow } from "../lib/ui.js";
import { esc, today, addDays, weekStart, fmtDay, fmtWeek, pct, plural, by } from "../lib/util.js";
import { attKey, ATT } from "../lib/calc.js";
import { ladderData } from "./attendance.js";
import { overallOf } from "../lib/calc.js";

export async function render(el) {
  await need("cadets", "events", "attendance", "ranking_cycles", "ranking_submissions", "evaluations", "eval_items", "discipline", "det_settings");
  const ws = weekStart(today()), we = addDays(ws, 6);
  const cad = cadetsActive();
  const evs = T("events").filter((e) => inDet(e.detachment_id));
  const thisWeek = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date));
  const A = attKey(T("attendance"));
  const cids = new Set(cad.map((c) => c.id));
  const marks = T("attendance").filter((a) => cids.has(a.cadet_id) && thisWeek.some((e) => e.id === a.event_id));
  const att = marks.filter((a) => ["present", "alt_pt", "made_up"].includes(a.status)).length;
  const unx = marks.filter((a) => a.status === "unexcused");
  const denom = att + unx.length;
  const s = settingsFor(defaultDet());
  const lad = ladderData(today()).filter((x) => x.ptNew || x.llabNew);
  const open = T("ranking_cycles").filter((c) => c.status === "open" && (!c.detachment_id || inDet(c.detachment_id)));
  const owe = open.filter((c) => { const m = T("ranking_submissions").find((x) => x.cycle_id === c.id && x.ranker_id === S.me.id); return !m || m.status !== "submitted"; });
  const C = Object.fromEntries(cad.map((c) => [c.id, c]));
  const follow = T("evaluations").filter((e) => C[e.cadet_id] && e.follow_up !== "none" && e.eval_date >= addDays(today(), -21)).sort(by((e) => e.eval_date)).reverse();
  const items = T("eval_items");
  const disc = T("discipline").filter((d) => C[d.cadet_id] && d.incident_date >= ws);
  const unmarked = thisWeek.filter((e) => e.event_date <= today() && !T("attendance").some((a) => a.event_id === e.id));

  el.innerHTML = `<div class="ph"><div>${eyebrow("This week")}<h1>Week of ${esc(fmtDay(ws))}</h1><p>${esc(fmtWeek(ws))}. Signed in as ${esc(S.me.display_name)}.</p></div>
    <div class="toolbar" style="margin:0"><a class="btn" href="#/meeting">Staff meeting briefing</a></div></div>
    <div class="facts">
      <div class="fact"><div class="v">${cad.length}</div><div class="l">Active cadets (${cad.filter((c) => c.tier === "GMC").length} GMC, ${cad.filter((c) => c.tier === "POC").length} POC)</div></div>
      <div class="fact ${denom && att / denom < s.attendance_goal ? "bad" : ""}"><div class="v">${denom ? pct(att / denom) : "n/a"}</div><div class="l">Attendance this week</div></div>
      <div class="fact ${unx.length ? "bad" : ""}"><div class="v">${unx.length}</div><div class="l">Unexcused absences this week</div></div>
      <div class="fact"><div class="v">${lad.length}</div><div class="l">Moved up the ladder in the last 7 days</div></div>
      <div class="fact"><div class="v">${follow.length}</div><div class="l">Follow-ups flagged in the last 3 weeks</div></div>
    </div>
    <div class="grid2">
      <div class="panel"><h2>To do</h2><table class="t"><tbody>
        ${owe.map((c) => `<tr><td>Submit your ranking for <b>${esc(c.name)}</b></td><td class="num"><a class="btn small primary" href="#/rankings/${c.id}/mine">Open</a></td></tr>`).join("")}
        ${unmarked.map((e) => `<tr><td>Take attendance for <b>${esc(e.name)}</b> (${esc(fmtDay(e.event_date))})</td><td class="num"><a class="btn small" href="#/attendance/event/${e.id}">Open</a></td></tr>`).join("")}
        ${!thisWeek.length ? `<tr><td>No events entered for this week yet</td><td class="num"><a class="btn small" href="#/attendance">Add</a></td></tr>` : ""}
        ${!owe.length && !unmarked.length && thisWeek.length ? `<tr><td class="mut">Nothing waiting on you.</td><td></td></tr>` : ""}
      </tbody></table></div>
      <div class="panel"><h2>This week's events</h2>${thisWeek.length ? `<table class="t"><tbody>${thisWeek.map((e) => { const m = T("attendance").filter((a) => a.event_id === e.id && cids.has(a.cadet_id)); const u = m.filter((a) => a.status === "unexcused").length; return `<tr data-href="#/attendance/event/${e.id}"><td class="nowrap">${esc(fmtDay(e.event_date))}</td><td><b>${esc(e.name)}</b></td><td class="num">${m.length ? plural(m.length, "mark") : '<span class="mut">not taken</span>'}</td><td class="num">${u ? `<span class="pill bad">${u} unexcused</span>` : ""}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">None yet.</p>`}</div>
    </div>
    <div class="grid2">
      <div class="panel"><h2>Unexcused absences this week</h2>${unx.length ? `<table class="t"><tbody>${unx.map((a) => { const e = evs.find((x) => x.id === a.event_id), c = C[a.cadet_id]; return `<tr data-href="#/cadet/${c.id}"><td><b>C/${esc(c.last_name)}</b></td><td>${esc(e.name)}</td><td class="mut">${esc(a.note || "")}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">None.</p>`}</div>
      <div class="panel"><h2>Evaluation follow-ups</h2>${follow.length ? `<table class="t"><tbody>${follow.slice(0, 12).map((e) => { const c = C[e.cadet_id], o = overallOf(e, items); return `<tr data-href="#/cadet/${c.id}"><td><b>C/${esc(c.last_name)}</b></td><td>${e.follow_up === "significant" ? '<span class="tag bad">Significant</span>' : '<span class="tag warn">Developmental</span>'}</td><td class="mut">${esc(e.event_label || "")} · ${esc(fmtDay(e.eval_date))}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">None flagged.</p>`}</div>
    </div>
    ${disc.length ? `<div class="panel"><h2>Discipline this week</h2><table class="t"><tbody>${disc.map((d) => `<tr><td><b>C/${esc(C[d.cadet_id].last_name)}</b></td><td>${esc(d.reason)}</td><td>${esc(d.action)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
}
