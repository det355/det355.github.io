import { S, need, T, cadetsActive, inDet, isCadre, canSeeSensitive, settingsFor, defaultDet, termOf } from "../lib/data.js";
import { esc, today, addDays, weekStart, fmtDay, fmtWeek, pct, plural, by, parseDay, fs } from "../lib/util.js";
import { attKey, ATT, ATTENDED } from "../lib/calc.js";
import { ladderData } from "./attendance.js";
import { overallOf } from "../lib/calc.js";

import { opordOf } from "../lib/portal.js";
import { resultPill, uniformName, marksText } from "../lib/inspect.js";
import { waitingOnMe, myTurn } from "../lib/jobs.js";
import { icon } from "../lib/icons.js";
export { opordOf };

let shown = null; // Monday of the week on screen (null = this week)

// "Week N" of the semester: the number in that week's event names (PT 12.1, LLAB 12), else weeks since the semester began.
function weekNo(det, ws, list) {
  const nums = list.map((e) => +(e.name.match(/(\d+)(?:\.\d)?\s*$/) || [])[1]).filter((n) => n > 0 && n < 40);
  if (nums.length) { const f = {}; nums.forEach((n) => (f[n] = (f[n] || 0) + 1)); return +Object.entries(f).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]; }
  const t = termOf(det, ws);
  return t.start ? Math.round((parseDay(ws) - parseDay(weekStart(t.start))) / 6048e5) + 1 : null;
}

export async function render(el) {
  await need("cadets", "events", "attendance", "ranking_cycles", "ranking_submissions", "evaluations", "eval_items", "discipline", "det_settings", "schedule_items", "inspections", "org_positions", "taskings");
  const now = weekStart(today());
  const ws = shown || now, we = addDays(ws, 6), cur = ws === now, past = ws < now;
  const word = cur ? "this week" : "that week", asOf = we < today() ? we : today();
  const cad = cadetsActive();
  const evs = T("events").filter((e) => inDet(e.detachment_id));
  const thisWeek = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date));
  const A = attKey(T("attendance"));
  const cids = new Set(cad.map((c) => c.id));
  const marks = T("attendance").filter((a) => cids.has(a.cadet_id) && thisWeek.some((e) => e.id === a.event_id));
  const att = marks.filter((a) => ATTENDED.has(a.status)).length;
  const unx = marks.filter((a) => a.status === "unexcused");
  const denom = att + unx.length;
  const s = settingsFor(defaultDet());
  const lad = ladderData(asOf).filter((x) => x.ptNew || x.llabNew);
  const open = T("ranking_cycles").filter((c) => c.status === "open" && (!c.detachment_id || inDet(c.detachment_id)));
  const owe = open.filter((c) => { const m = T("ranking_submissions").find((x) => x.cycle_id === c.id && x.ranker_id === S.me.id); return !m || m.status !== "submitted"; });
  const C = Object.fromEntries(cad.map((c) => [c.id, c]));
  const follow = T("evaluations").filter((e) => C[e.cadet_id] && e.follow_up !== "none" && e.eval_date > addDays(asOf, -21) && e.eval_date <= asOf).sort(by((e) => e.eval_date)).reverse();
  const items = T("eval_items");
  const disc = T("discipline").filter((d) => C[d.cadet_id] && d.incident_date >= ws && d.incident_date <= we);
  const det = defaultDet(), term = termOf(det, ws), wn = weekNo(det, ws, thisWeek.filter((e) => e.detachment_id === det));
  const sched = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= we).sort(by((x) => x.event_date + x.name));
  const op = opordOf(sched);
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const unmarked = thisWeek.filter((e) => e.event_date <= today() && !T("attendance").some((a) => a.event_id === e.id));
  // Inspections: this week's results, and LLABs so far this week with nothing scored yet.
  const insp = T("inspections").filter((i) => C[i.cadet_id] && canSeeSensitive(C[i.cadet_id]) && i.inspection_date >= ws && i.inspection_date <= we);
  const inspFails = insp.filter((i) => !i.passed).sort(by((i) => +i.score));
  const jobsTodo = waitingOnMe(det);
  const unscored = S.missing.inspections ? [] : thisWeek.filter((e) => e.kind === "LLAB" && e.event_date <= today() && !T("inspections").some((i) => i.event_id === e.id));

  el.innerHTML = `<div class="ph"><div><h1>Staff overview</h1><p>${[`Week of ${esc(fmtDay(ws))}`, op != null ? `OPORD ${op}` : wn ? `Week ${wn}` : "", esc(term.name), cur ? "" : past ? "Past week" : "Coming week"].filter(Boolean).join(" · ")}</p></div>
    <div class="toolbar" style="margin:0"><span class="seg" role="group" aria-label="Week"><button id="wkPrev" title="Previous week" aria-label="Previous week">${icon("chevl")}</button>${cur ? "" : `<button id="wkNow">This week</button>`}<button id="wkNext" title="Next week" aria-label="Next week">${icon("chev")}</button></span><label class="small" style="display:flex;align-items:center;gap:6px">Go to <input type="date" id="wkPick" value="${ws}"></label><a class="btn" href="#/meeting">Staff meeting slides</a></div></div>
    <div class="facts">
      <div class="fact"><div class="v">${cad.length}</div><div class="l">Active cadets (${cad.filter((c) => c.tier === "GMC").length} GMC, ${cad.filter((c) => c.tier === "POC").length} POC)</div></div>
      <div class="fact ${denom && att / denom < s.attendance_goal ? "bad" : ""}"><div class="v">${denom ? pct(att / denom) : "n/a"}</div><div class="l">Attendance ${word}</div></div>
      <div class="fact ${unx.length ? "bad" : ""}"><div class="v">${unx.length}</div><div class="l">Unexcused absences ${word}</div></div>
      <div class="fact"><div class="v">${lad.length}</div><div class="l">Moved up the ladder ${cur ? "in the last 7 days" : word}</div></div>
      <div class="fact"><div class="v">${follow.length}</div><div class="l">Follow-ups flagged in the 3 weeks to ${esc(fmtDay(asOf))}</div></div>
    </div>
    <div class="grid2">
      <div class="panel"><h2>To do</h2><table class="t"><tbody>
        ${jobsTodo.map((t) => `<tr><td>${{ approve: "Greenlight", accept: "Accept", fix: "Fix and resubmit" }[myTurn(t)]}: <b>${esc(t.title)}</b>${t.kind === "rff" ? ' <span class="tag rff">RFF</span>' : ""}</td><td class="num"><a class="btn small primary" href="#/tasking/${t.id}">Open</a></td></tr>`).join("")}
        ${owe.map((c) => `<tr><td>Submit your ranking for <b>${esc(c.name)}</b></td><td class="num"><a class="btn small primary" href="#/rankings/${c.id}/mine">Open</a></td></tr>`).join("")}
        ${unmarked.map((e) => `<tr><td>Take attendance for <b>${esc(e.name)}</b> (${esc(fmtDay(e.event_date))})</td><td class="num"><a class="btn small" href="#/attendance/event/${e.id}">Open</a></td></tr>`).join("")}
        ${unscored.map((e) => `<tr><td>Score inspections for <b>${esc(e.name)}</b> (${esc(fmtDay(e.event_date))})</td><td class="num"><a class="btn small" href="#/inspections">Open</a></td></tr>`).join("")}
        ${!thisWeek.length ? `<tr><td>No events entered for ${word} yet</td><td class="num"><a class="btn small" href="#/attendance">Add</a></td></tr>` : ""}
        ${!owe.length && !unmarked.length && !unscored.length && !jobsTodo.length && thisWeek.length ? `<tr><td class="mut">Nothing waiting on you.</td><td></td></tr>` : ""}
      </tbody></table></div>
      <div class="panel"><h2>${cap(word)}'s events</h2>${thisWeek.length ? `<table class="t"><tbody>${thisWeek.map((e) => { const m = T("attendance").filter((a) => a.event_id === e.id && cids.has(a.cadet_id)); const u = m.filter((a) => a.status === "unexcused").length; return `<tr data-href="#/attendance/event/${e.id}"><td class="nowrap">${esc(fmtDay(e.event_date))}</td><td><b>${esc(e.name)}</b></td><td class="num">${m.length ? plural(m.length, "mark") : '<span class="mut">not taken</span>'}</td><td class="num">${u ? `<span class="pill bad">${u} unexcused</span>` : ""}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">None yet.</p>`}</div>
    </div>
    ${sched.length ? `<div class="panel section"><h2>On the master schedule${op != null ? ` · OPORD ${op}` : ""}</h2><table class="t"><tbody>${sched.map((x) => `<tr data-href="#/calendar?view=semester"><td class="nowrap" style="width:110px">${esc(fmtDay(x.event_date))}</td><td><b>${esc(x.name || "Untitled")}</b></td></tr>`).join("")}</tbody></table></div>` : ""}
    <div class="grid2">
      <div class="panel"><h2>Unexcused absences ${word}</h2>${unx.length ? `<table class="t"><tbody>${unx.map((a) => { const e = evs.find((x) => x.id === a.event_id), c = C[a.cadet_id]; return `<tr data-href="#/cadet/${c.id}"><td><b>C/${esc(c.last_name)}</b></td><td>${esc(e.name)}</td><td class="mut">${esc(a.note || "")}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">None.</p>`}</div>
      <div class="panel"><h2>Evaluation follow-ups</h2>${follow.length ? `<table class="t"><tbody>${follow.slice(0, 12).map((e) => { const c = C[e.cadet_id], o = overallOf(e, items); return `<tr data-href="#/cadet/${c.id}"><td><b>C/${esc(c.last_name)}</b></td><td>${e.follow_up === "significant" ? '<span class="tag bad">Significant</span>' : '<span class="tag warn">Developmental</span>'}</td><td class="mut">${esc(e.event_label || "")} · ${esc(fmtDay(e.eval_date))}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut">None flagged.</p>`}</div>
    </div>
    ${insp.length ? `<div class="panel section"><h2>Inspections ${word}</h2><p class="mut small" style="margin:-4px 0 10px">${insp.length} inspected · ${inspFails.length} failed · average ${fs(insp.reduce((a, i) => a + +i.score, 0) / insp.length)}. <a href="#/inspections">All results</a></p>${inspFails.length ? `<table class="t"><tbody>${inspFails.map((i) => `<tr data-href="#/cadet/${i.cadet_id}"><td><b>C/${esc(C[i.cadet_id].last_name)}</b></td><td>${resultPill(i)}</td><td class="mut">${esc(i.event_label || fmtDay(i.inspection_date))} · ${esc(uniformName(i.uniform))}</td><td class="small">${esc(marksText(i))}</td></tr>`).join("")}</tbody></table>` : `<p class="mut" style="margin:0">Everyone inspected passed.</p>`}</div>` : ""}
    ${disc.length ? `<div class="panel"><h2>Discipline ${word}</h2><table class="t"><tbody>${disc.map((d) => `<tr><td><a href="#/cadet/${d.cadet_id}"><b>C/${esc(C[d.cadet_id].last_name)}</b></a></td><td>${esc(d.reason)}</td><td>${esc(d.action)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
  const go = (w) => { shown = w === now ? null : w; render(el); window.scrollTo(0, 0); };
  el.querySelector("#wkPrev").onclick = () => go(addDays(ws, -7));
  el.querySelector("#wkNext").onclick = () => go(addDays(ws, 7));
  el.querySelector("#wkNow")?.addEventListener("click", () => go(now));
  el.querySelector("#wkPick").onchange = (e) => e.target.value && go(weekStart(e.target.value));
}
