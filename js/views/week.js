// This week: the home page for everyone. The week's OPORD events (or the master schedule before the OPORD is out),
// sign-ups, your flight position, what's due and the latest announcements.
import { S, need, T, isStaff, defaultDet, termOf, myCadet, settingsFor, sameTerm } from "../lib/data.js";
import { eyebrow } from "../lib/ui.js";
import { esc, today, addDays, weekStart, fmtDay, fmtWeek, by, parseDay, pct } from "../lib/util.js";
import { attendanceStats, attKey } from "../lib/calc.js";
import { DOW, MON, opordFor, opordOf, eventsOf, signupCounts, signupBox, wireSignups, tasksFor, isDone, taskLine, wireTasks, linkify } from "../lib/portal.js";
import { taskingsOf, myTurn, imDoing, statusOf, dueText, TURN_LABEL } from "../lib/jobs.js";

let shown = null; // Monday of the week on screen (null = this week)

export async function render(el) {
  await need("cadets", "events", "attendance", "det_settings", "schedule_items", "opords", "opord_events", "tasks", "task_done", "flight_roles", "org_positions", "taskings");
  const det = defaultDet(), now = weekStart(today());
  const ws = shown || now, we = addDays(ws, 6), cur = ws === now, past = ws < now;
  const o = opordFor(det, ws);
  const evs = o ? eventsOf(o) : [];
  const counts = o ? await signupCounts(o.id) : {};
  const sched = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= we).sort(by((x) => x.event_date + x.name));
  const num = o ? o.number : opordOf(sched);
  const term = termOf(det, ws);
  const me = myCadet();

  // Days of the week with something on them.
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const list = o ? evs.filter((e) => e.event_date === d) : sched.filter((x) => x.event_date === d);
    if (list.length) days.push({ d, list });
  }
  const undated = o ? evs.filter((e) => !e.event_date) : [];
  const card = (e) => {
    const meta = [e.time_text, e.location, e.uod && `UOD: ${e.uod}`].filter(Boolean);
    const more = e.details || {};
    const extra = [["Background", more.background], ["Address", e.address], ["References / CONOP", more.refs], ["SOB", more.sob], ["Admin", more.admin], ["Point of contact", more.contact]].filter(([, v]) => v);
    return `<article class="evc k-${esc(e.kind)}${e.mandatory ? "" : " vol"}">
      <div class="evc-h"><h3>${esc(e.name || "Untitled event")}</h3><span class="evc-k">${esc(e.kind === "Other" ? "" : e.kind)}${e.mandatory ? "" : `<span class="tag">Voluntary</span>`}</span></div>
      ${meta.length ? `<div class="evc-m">${meta.map(esc).join('<i aria-hidden="true">/</i>')}</div>` : ""}
      ${signupBox(e, counts)}
      ${extra.length ? `<details class="evc-d"><summary>Details</summary><dl>${extra.map(([k, v]) => `<dt>${k}</dt><dd>${k === "Address" ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : linkify(v)}</dd>`).join("")}</dl></details>` : ""}
    </article>`;
  };
  const schedCard = (x) => `<article class="evc k-${/^\s*pt\b/i.test(x.name) ? "PT" : /llab/i.test(x.name) ? "LLAB" : "Other"}"><div class="evc-h"><h3>${esc(x.name || "Untitled")}</h3></div></article>`;

  // Sidebar
  const myRoles = me ? T("flight_roles").filter((r) => r.cadet_id === me.id && r.week_start === ws) : [];
  const mine = tasksFor(det);
  const due = mine.filter((t) => t.kind !== "announcement" && !isDone(t) && (!t.due || t.due <= addDays(we, 7)))
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")).slice(0, 7);
  const anns = mine.filter((t) => t.kind === "announcement" && (t.due ? t.due >= ws : t.created_at.slice(0, 10) >= addDays(ws, -14)))
    .sort(by((t) => t.created_at)).reverse().slice(0, 5);
  let att = null;
  if (me) {
    const s = settingsFor(me.detachment_id);
    const evAll = sameTerm(T("events").filter((e) => e.detachment_id === me.detachment_id && e.event_date <= today()), today());
    att = { st: attendanceStats(me, evAll, attKey(T("attendance").filter((a) => a.cadet_id === me.id))), goal: s.attendance_goal };
  }
  const unmarked = isStaff() ? T("events").filter((e) => e.detachment_id === det && e.event_date >= ws && e.event_date <= we && e.event_date <= today() && !T("attendance").some((a) => a.event_id === e.id)) : [];
  const word = cur ? "this week" : "that week";

  el.innerHTML = `<div class="ph wk-h"><div>${eyebrow(term.name, cur ? "This week" : past ? "Past week" : "Coming week")}
      <h1>${num != null ? `OPORD <span class="o-n">${num}</span>` : "Week of " + esc(fmtDay(ws))}</h1>
      <p>${esc(fmtWeek(ws))}${o && o.title ? ` · ${esc(o.title)}` : ""}${o && !o.published ? ` · <span class="tag warn">Draft: only staff see it</span>` : ""}</p></div>
    <div class="toolbar" style="margin:0"><span class="seg" role="group" aria-label="Week"><button id="wkPrev">&larr; Previous</button>${cur ? "" : `<button id="wkNow">This week</button>`}<button id="wkNext">Next &rarr;</button></span>
      ${o ? `<a class="btn" href="#/opord/${o.id}">Read the OPORD</a>` : isStaff() ? `<a class="btn primary" href="#/opord/new?week=${ws}">Write OPORD ${num != null ? num : ""}</a>` : ""}</div></div>
  <div class="wk">
    <section class="wk-main">
      ${!o && sched.length ? `<p class="note">${isStaff() ? `The OPORD for ${word} hasn't been written yet. These are the events on the master schedule.` : `The OPORD for ${word} isn't out yet. Here's what's on the master schedule.`}</p>` : ""}
      ${days.length || undated.length ? days.map(({ d, list }) => { const dt = parseDay(d); return `<div class="day${d === today() ? " today" : d < today() ? " past" : ""}">
        <div class="day-d"><small>${DOW[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${MON[dt.getMonth()]}</small></div>
        <div class="day-e">${list.map(o ? card : schedCard).join("")}</div></div>`; }).join("") + (undated.length ? `<div class="day"><div class="day-d"><small>Date</small><b>?</b><small>TBD</small></div><div class="day-e">${undated.map(card).join("")}</div></div>` : "")
      : `<div class="panel empty">Nothing on the schedule for ${word}.${isStaff() ? ` Add events on the <a href="#/schedule">master schedule</a>, or <a href="#/opord/new?week=${ws}">write the OPORD</a>.` : ""}</div>`}
      ${o && o.notes ? `<div class="panel wk-notes"><h2>From the OPORD</h2><div>${linkify(o.notes)}</div></div>` : ""}
    </section>
    <aside class="wk-side">
      ${me ? `<div class="role-card${myRoles.length ? "" : " none"}"><span class="lbl">Your position ${word}</span>${myRoles.length ? myRoles.map((r) => `<b>${esc(r.position)}</b><small>${esc(r.flight)}</small>`).join("") : `<b>None</b><small>${me.flight ? esc(me.flight) + " · " : ""}<a href="#/flights">See the rotation</a></small>`}</div>` : ""}
      ${S.missing.portal ? (isStaff() ? `<div class="panel"><h2>Setup</h2><p class="note">Tasks, OPORDs and sign-ups need a one-time database update. <a href="#/tasks">Open Suspenses</a> to finish it.</p></div>` : "") : `
      <div class="panel"><h2>Due</h2>${due.length ? `<div class="tks">${due.map((t) => taskLine(t)).join("")}</div>` : `<p class="mut small" style="margin:0">Nothing due. </p>`}<p class="small" style="margin:10px 0 0"><a href="#/tasks">All suspenses &rarr;</a></p></div>
      ${anns.length ? `<div class="panel"><h2>Announcements</h2><div class="tks">${anns.map((t) => taskLine(t)).join("")}</div></div>` : ""}`}
      ${jobsPanel(det)}
      ${att ? `<a class="panel att-mini" href="#/me"><h2>Your attendance</h2><div class="att-k"><div><span>PT</span><b class="${att.st.PT.pct != null && att.st.PT.pct < att.goal ? "neg" : ""}">${pct(att.st.PT.pct)}</b></div><div><span>LLAB</span><b class="${att.st.LLAB.pct != null && att.st.LLAB.pct < att.goal ? "neg" : ""}">${pct(att.st.LLAB.pct)}</b></div><div><span>Unexcused</span><b class="${att.st.PT.unx + att.st.LLAB.unx ? "neg" : ""}">${att.st.PT.unx + att.st.LLAB.unx}</b></div></div><small class="mut">${esc(termOf(me.detachment_id, today()).name)} · My record &rarr;</small></a>` : ""}
      ${isStaff() ? `<div class="panel staff-mini"><h2>Staff</h2><ul>${unmarked.map((e) => `<li><a href="#/attendance/event/${e.id}">Take attendance: ${esc(e.name)}</a></li>`).join("")}
        ${o ? `<li><a href="#/opord/${o.id}/edit">Edit OPORD ${o.number}</a></li>` : ""}<li><a href="#/staff">Staff overview &rarr;</a></li></ul></div>` : ""}
    </aside>
  </div>`;

  const go = (w) => { shown = w === now ? null : w; render(el); window.scrollTo(0, 0); };
  el.querySelector("#wkPrev").onclick = () => go(addDays(ws, -7));
  el.querySelector("#wkNext").onclick = () => go(addDays(ws, 7));
  el.querySelector("#wkNow")?.addEventListener("click", () => go(now));
  wireSignups(el, () => render(el));
  wireTasks(el);
}

// Jobs: taskings waiting on you first, then the ones you're doing.
function jobsPanel(det) {
  if (S.missing.jobs) return "";
  const mine = taskingsOf(det).filter((t) => myTurn(t) || imDoing(t));
  if (!mine.length) return "";
  mine.sort((a, b) => (myTurn(b) ? 1 : 0) - (myTurn(a) ? 1 : 0) || (a.due || "9999").localeCompare(b.due || "9999"));
  return `<div class="panel wk-jobs"><h2>Jobs</h2><div class="wk-jb">${mine.slice(0, 5).map((t) => { const tn = myTurn(t); return `<a href="#/tasking/${t.id}"${tn ? ' class="turn"' : ""}><b>${t.kind === "rff" ? '<span class="tag rff">RFF</span> ' : ""}${esc(t.title)}</b><small>${tn ? `<span class="jb-turn">${esc(TURN_LABEL[tn])}</span>` : esc(statusOf(t).label)}${dueText(t) ? " " + dueText(t) : ""}</small></a>`; }).join("")}</div>
    <p class="small" style="margin:10px 0 0"><a href="#/jobs">${mine.length > 5 ? `All ${mine.length} in My jobs` : "My jobs"} &rarr;</a></p></div>`;
}
