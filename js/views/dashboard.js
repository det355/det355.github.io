import { need, T, cadetsActive, inDet, canSeeSensitive, settingsFor, defaultDet, termOf } from "../lib/data.js";
import { esc, today, addDays, weekStart, fmtDay, pct, plural, by, parseDay, fs, groupBy, DOW } from "../lib/util.js";
import { ladderData } from "./attendance.js";
import { ATTENDED, belowGoal } from "../lib/calc.js";
import { opordOf } from "../lib/portal.js";
import { resultPill, uniformName, marksText } from "../lib/inspect.js";
import { icon } from "../lib/icons.js";

let shown = null; // Monday of the week on screen (null = this week)

// "Week N" of the semester: the number in that week's event names (PT 12.1, LLAB 12), else weeks since the semester began.
function weekNo(det, ws, list) {
  const nums = list.map((e) => +(e.name.match(/(\d+)(?:\.\d)?\s*$/) || [])[1]).filter((n) => n > 0 && n < 40);
  if (nums.length) { const f = {}; nums.forEach((n) => (f[n] = (f[n] || 0) + 1)); return +Object.entries(f).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]; }
  const t = termOf(det, ws);
  return t.start ? Math.round((parseDay(ws) - parseDay(weekStart(t.start))) / 6048e5) + 1 : null;
}

// Same event in both lists: an OPORD/schedule item named like an attendance event that day ("LLAB 14 - Final LLAB" and "LLAB 14").
const norm = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
const sameItem = (x, e) => x.event_date === e.event_date && (norm(x.name).startsWith(norm(e.name)) || norm(e.name).startsWith(norm(x.name)));

export async function render(el) {
  await need("cadets", "events", "attendance", "evaluations", "discipline", "det_settings", "schedule_items", "inspections");
  const draw = () => {
    const now = weekStart(today());
    const ws = shown || now, we = addDays(ws, 6), cur = ws === now, past = ws < now, future = ws > now;
    const word = cur ? "this week" : "that week", asOf = we < today() ? we : today();
    const cad = cadetsActive();
    const evs = T("events").filter((e) => inDet(e.detachment_id));
    const thisWeek = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date));
    // The week's marks for active cadets, by event. The figures count only events that count, as the staff meeting does.
    const cids = new Set(cad.map((c) => c.id)), wk = new Set(thisWeek.map((e) => e.id)), counted = new Set(thisWeek.filter((e) => e.counts).map((e) => e.id));
    const byEv = groupBy(T("attendance").filter((a) => cids.has(a.cadet_id) && wk.has(a.event_id)), (a) => a.event_id);
    const marks = Object.values(byEv).flat().filter((a) => counted.has(a.event_id));
    const att = marks.filter((a) => ATTENDED.has(a.status)).length;
    const evDate = Object.fromEntries(thisWeek.map((e) => [e.id, e.event_date]));
    const unx = marks.filter((a) => a.status === "unexcused").sort(by((a) => evDate[a.event_id]));
    const denom = att + unx.length;
    const s = settingsFor(defaultDet());
    const lad = ladderData(asOf).filter((x) => x.ptNew || x.llabNew);
    const C = Object.fromEntries(cad.map((c) => [c.id, c]));
    const follow = T("evaluations").filter((e) => C[e.cadet_id] && e.follow_up !== "none" && e.eval_date > addDays(asOf, -21) && e.eval_date <= asOf).sort(by((e) => e.eval_date)).reverse();
    const disc = T("discipline").filter((d) => C[d.cadet_id] && d.incident_date >= ws && d.incident_date <= we);
    const det = defaultDet(), term = termOf(det, ws), wn = weekNo(det, ws, thisWeek.filter((e) => e.detachment_id === det));
    const sched = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= we).sort(by((x) => x.event_date + x.name));
    const schedOnly = sched.filter((x) => !thisWeek.some((e) => sameItem(x, e)));
    const op = opordOf(sched);
    // Inspections: this week's results, for the cadets this account may see.
    const insp = T("inspections").filter((i) => C[i.cadet_id] && canSeeSensitive(C[i.cadet_id]) && i.inspection_date >= ws && i.inspection_date <= we);
    const inspFails = insp.filter((i) => !i.passed).sort(by((i) => +i.score));
    const NYR = "Not yet recorded";
    const day = (d) => { const x = parseDay(d); return `<span class="ag-d"><b>${DOW[x.getDay()]}</b>${x.getDate()}</span>`; };
    const nm = (c) => `<a href="#/cadet/${c.id}"><b>C/${esc(c.last_name)}</b></a>`;

    const evRows = thisWeek.map((e) => {
      const m = byEv[e.id] || [], u = m.filter((a) => a.status === "unexcused").length;
      const sub = m.length ? `${plural(m.length, "mark")}${e.counts ? "" : " · not counted"}` : e.event_date > today() ? NYR : "No attendance records yet";
      return `<li class="${e.event_date === today() ? "today" : ""}">${day(e.event_date)}<span class="ag-n"><a href="#/attendance/event/${e.id}">${esc(e.name)}</a><small>${sub}</small></span>${u ? `<span class="tag bad">${u} unexcused</span>` : m.length || e.event_date > today() ? "" : `<span class="tag">Not taken</span>`}</li>`;
    }).join("");

    el.innerHTML = `<div class="ph"><div><h1>Staff overview</h1><p>${[`Week of ${esc(fmtDay(ws))}`, op != null ? `OPORD ${op}` : wn ? `Week ${wn}` : "", esc(term.name), cur ? "" : past ? "Past week" : "Coming week"].filter(Boolean).join(" · ")}</p></div>
      <div class="toolbar" style="margin:0"><span class="seg" role="group" aria-label="Week"><button id="wkPrev" title="Previous week" aria-label="Previous week">${icon("chevl")}</button>${cur ? "" : `<button id="wkNow">This week</button>`}<button id="wkNext" title="Next week" aria-label="Next week">${icon("chev")}</button></span><label class="small" style="display:flex;align-items:center;gap:6px">Go to <input type="date" id="wkPick" value="${ws}"></label><a class="btn" href="#/meeting">Staff meeting slides</a></div></div>
      <div class="facts ov-facts">
        <div class="fact"><div class="v">${cad.length}</div><div class="l">Active cadets</div><div class="s">${cad.filter((c) => c.tier === "GMC").length} GMC · ${cad.filter((c) => c.tier === "POC").length} POC</div></div>
        <div class="fact ${!future && denom && belowGoal(att / denom, s.attendance_goal) ? "bad" : ""}"><div class="v">${future ? "&mdash;" : denom ? pct(att / denom) : "n/a"}</div><div class="l">Attendance ${word}</div><div class="s">${future ? NYR : denom ? `Present or late, of ${plural(denom, "resolved mark")}` : "No resolved marks yet"}</div></div>
        <div class="fact ${!future && unx.length ? "bad" : ""}"><div class="v">${future ? "&mdash;" : unx.length}</div><div class="l">Unexcused marks ${word}</div><div class="s">${future ? NYR : unx.length ? `${plural(new Set(unx.map((a) => a.cadet_id)).size, "cadet")} · counted events` : "Counted events only"}</div></div>
        <div class="fact"><div class="v">${follow.length}</div><div class="l">Evaluation follow-ups</div><div class="s">In the 3 weeks to ${esc(fmtDay(asOf))}</div></div>
      </div>
      <div class="ov">
        <div class="ov-col">
          <section class="panel"><div class="ov-h"><h2>Events and attendance</h2><a class="small" href="#/attendance">Attendance</a></div>
            ${thisWeek.length ? `<ul class="ag">${evRows}</ul>` : `<p class="mut">No events entered for ${word}. <a href="#/attendance">Add one</a></p>`}</section>
          ${sched.length ? `<section class="panel"><div class="ov-h"><h2>Master schedule${op != null ? ` · OPORD ${op}` : ""}</h2><a class="small" href="#/calendar?view=semester">Semester schedule</a></div>
            ${schedOnly.length ? `<ul class="ag">${schedOnly.map((x) => `<li>${day(x.event_date)}<span class="ag-n">${esc(x.name || "Untitled")}<small>On the schedule, no attendance event</small></span></li>`).join("")}</ul>`
              : `<p class="mut" style="margin:0">Everything on the master schedule ${word} is in the events above.</p>`}</section>` : ""}
        </div>
        <div class="ov-col">
          <section class="panel"><h2>Attendance exceptions</h2>
            <h3 class="grp-l">Unexcused ${word}</h3>
            ${future ? `<p class="mut ov-e">${NYR}.</p>` : unx.length ? `<ul class="ov-l">${unx.map((a) => { const e = evs.find((x) => x.id === a.event_id), c = C[a.cadet_id]; return `<li>${nm(c)}<span><a href="#/attendance/event/${e.id}">${esc(e.name)}</a>${a.note ? ` · ${esc(a.note)}` : ""}</span></li>`; }).join("")}</ul>` : `<p class="mut ov-e">None recorded.</p>`}
            <h3 class="grp-l">Moved up the unexcused ladder ${cur ? "in the last 7 days" : word}</h3>
            ${future ? `<p class="mut ov-e">${NYR}.</p>` : lad.length ? `<ul class="ov-l">${lad.map((x) => `<li>${nm(x.c)}<span>${[x.ptNew && `PT: ${x.pt} unexcused`, x.llabNew && `LLAB: ${x.llab} unexcused`].filter(Boolean).join(" · ")}</span></li>`).join("")}</ul><a class="small" href="#/attendance?tab=ladder">The ladder</a>` : `<p class="mut ov-e">Nobody moved up.</p>`}</section>
          <section class="panel"><h2>Evaluation follow-ups</h2>
            ${follow.length ? `<ul class="ov-l">${follow.slice(0, 12).map((e) => `<li>${nm(C[e.cadet_id])}<span>${esc(e.event_label || "")} · ${esc(fmtDay(e.eval_date))}</span>${e.follow_up === "significant" ? '<span class="tag bad">Significant</span>' : '<span class="tag warn">Developmental</span>'}</li>`).join("")}</ul>${follow.length > 12 ? `<p class="small mut" style="margin:8px 0 0">And ${follow.length - 12} more. <a href="#/evaluations">Evaluations</a></p>` : ""}`
              : `<p class="mut ov-e">No follow-ups recorded in this period.</p>`}</section>
          <section class="panel"><div class="ov-h"><h2>Inspections ${word}</h2><a class="small" href="#/inspections">All results</a></div>
            ${insp.length ? `<p class="small ov-sum">${insp.length} inspected · ${inspFails.length} failed · average ${fs(insp.reduce((a, i) => a + +i.score, 0) / insp.length)}</p>
              ${inspFails.length ? `<ul class="ov-l">${inspFails.map((i) => `<li>${nm(C[i.cadet_id])}<span>${esc(i.event_label || fmtDay(i.inspection_date))} · ${esc(uniformName(i.uniform))}${marksText(i) ? ` · ${esc(marksText(i))}` : ""}</span>${resultPill(i)}</li>`).join("")}</ul>` : `<p class="mut ov-e">Everyone inspected passed.</p>`}`
              : `<p class="mut ov-e">${future ? NYR : "No inspections scored"}.</p>`}</section>
          ${disc.length ? `<section class="panel"><h2>Discipline ${word}</h2><ul class="ov-l">${disc.map((d) => `<li>${nm(C[d.cadet_id])}<span>${esc(d.reason)} · ${esc(d.action)}</span></li>`).join("")}</ul></section>` : ""}
        </div>
      </div>`;
    const go = (w) => { shown = w === now ? null : w; draw(); window.scrollTo(0, 0); };
    el.querySelector("#wkPrev").onclick = () => go(addDays(ws, -7));
    el.querySelector("#wkNext").onclick = () => go(addDays(ws, 7));
    el.querySelector("#wkNow")?.addEventListener("click", () => go(now));
    el.querySelector("#wkPick").onchange = (e) => e.target.value && go(weekStart(e.target.value));
  };
  draw();
}
