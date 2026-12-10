// This week: the week's OPORD events (or the master schedule before the OPORD is out), with sign-ups.
// Suspenses, announcements and taskings are on Today, so this page stays about the days.
import { S, need, T, isStaff, defaultDet, termOf, guessTerm, myCadet } from "../lib/data.js";
import { esc, today, addDays, weekStart, fmtDay, fmtWeek, by, parseDay } from "../lib/util.js";
import { DOW, MON, opordFor, opordOf, eventsOf, signupCounts, signupBox, wireSignups, linkify } from "../lib/portal.js";
import { icon } from "../lib/icons.js";
import { term } from "../lib/terms.js";

let shown = null; // Monday of the week on screen (null = this week)

export async function render(el) {
  await need("cadets", "det_settings", "schedule_items", "opords", "opord_events", "flight_roles", ...(isStaff() ? ["events", "attendance"] : []));
  const det = defaultDet(), now = weekStart(today());
  const ws = shown || now, we = addDays(ws, 6), cur = ws === now, past = ws < now;
  const o = opordFor(det, ws);
  const evs = o ? eventsOf(o) : [];
  const counts = o ? await signupCounts(o.id) : {};
  const sched = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= we).sort(by((x) => x.event_date + x.name));
  const num = o ? o.number : opordOf(sched);
  const sem = termOf(det, ws);
  // Cadets don't load every event, so an unnamed semester is named from the week itself.
  const semName = sem.implicit && !sem.first ? guessTerm(ws) : sem.name;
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
    const meta = [esc(e.time_text), esc(e.location), e.uod && `${term("UOD")}: ${esc(e.uod)}`].filter(Boolean);
    const more = e.details || {};
    const extra = [["Background", more.background], ["Address", e.address], ["References / CONOP", more.refs], ["SOB", more.sob], ["Admin", more.admin], ["Point of contact", more.contact]].filter(([, v]) => v);
    return `<article class="evc k-${esc(e.kind)}${e.mandatory ? "" : " vol"}">
      <div class="evc-h"><h3>${esc(e.name || "Untitled event")}</h3><span class="evc-k">${e.kind === "Other" ? "" : term(e.kind)}${e.mandatory ? "" : `<span class="tag">Voluntary</span>`}</span></div>
      ${meta.length ? `<div class="evc-m">${meta.map((m) => `<span>${m}</span>`).join('<i aria-hidden="true">·</i>')}</div>` : ""}
      ${signupBox(e, counts)}
      ${extra.length ? `<details class="evc-d"><summary>Details</summary><dl>${extra.map(([k, v]) => `<dt>${k}</dt><dd>${k === "Address" ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : linkify(v)}</dd>`).join("")}</dl></details>` : ""}
    </article>`;
  };
  const schedCard = (x) => `<article class="evc k-${/^\s*pt\b/i.test(x.name) ? "PT" : /llab/i.test(x.name) ? "LLAB" : "Other"}"><div class="evc-h"><h3>${esc(x.name || "Untitled")}</h3></div></article>`;

  // Side column: your flight position, and for staff what this week still needs.
  const myRoles = me ? T("flight_roles").filter((r) => r.cadet_id === me.id && r.week_start === ws) : [];
  const unmarked = isStaff() ? T("events").filter((e) => e.detachment_id === det && e.event_date >= ws && e.event_date <= we && e.event_date <= today() && !T("attendance").some((a) => a.event_id === e.id)) : [];
  const word = cur ? "this week" : "that week";

  const staffList = isStaff() ? [
    ...unmarked.map((e) => `<li><a href="#/attendance/event/${e.id}">Take attendance: ${esc(e.name)}</a></li>`),
    o ? `<li><a href="#/opord/${o.id}/edit">Edit OPORD ${o.number}</a></li>` : "",
  ].filter(Boolean) : [];
  const side = [
    me ? `<div class="panel pos-c"><h2>Your position ${word}</h2>${myRoles.length ? myRoles.map((r) => `<b>${esc(r.position)}</b><small>${esc(r.flight)}</small>`).join("") : `<b class="mut">None</b><small>${me.flight ? esc(me.flight) + " · " : ""}<a href="#/flights">See the rotation</a></small>`}</div>` : "",
    S.missing.portal && isStaff() ? `<div class="panel"><h2>Setup</h2><p class="note" style="margin:0">OPORDs and sign-ups need a one-time database update. <a href="#/tasks">Open Posts &amp; tracker</a> to finish it.</p></div>` : "",
    staffList.length ? `<div class="panel staff-mini"><h2>For staff</h2><ul>${staffList.join("")}</ul></div>` : "",
  ].join("");

  el.innerHTML = `<div class="ph wk-h"><div>
      <h1>${num != null ? `OPORD ${num}` : "Week of " + esc(fmtDay(ws))}</h1>
      <p>${[esc(fmtWeek(ws)), esc(semName), o && o.title ? esc(o.title) : "", cur ? "" : past ? "Past week" : "Coming week"].filter(Boolean).join(" · ")}${o && !o.published ? ` <span class="tag warn">Draft: only staff see it</span>` : ""}</p></div>
    <div class="toolbar" style="margin:0"><span class="seg" role="group" aria-label="Week"><button id="wkPrev" aria-label="Previous week" title="Previous week">${icon("chevl")}</button>${cur ? "" : `<button id="wkNow">This week</button>`}<button id="wkNext" aria-label="Next week" title="Next week">${icon("chev")}</button></span>
      ${o ? `<a class="btn" href="#/opord/${o.id}">Read the OPORD</a>` : isStaff() ? `<a class="btn primary" href="#/opord/new?week=${ws}">Write OPORD ${num != null ? num : ""}</a>` : ""}</div></div>
  <div class="wk${side ? "" : " solo"}">
    <section class="wk-main">
      ${!o && sched.length ? `<p class="note">${isStaff() ? `The OPORD for ${word} hasn't been written yet. These are the events on the master schedule.` : `The OPORD for ${word} isn't out yet. Here's what's on the master schedule.`}</p>` : ""}
      ${days.length || undated.length ? days.map(({ d, list }) => { const dt = parseDay(d); return `<div class="day${d === today() ? " today" : d < today() ? " past" : ""}">
        <div class="day-d"><small>${DOW[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${MON[dt.getMonth()]}</small></div>
        <div class="day-e">${list.map(o ? card : schedCard).join("")}</div></div>`; }).join("") + (undated.length ? `<div class="day"><div class="day-d"><small>Date</small><b>?</b><small>TBD</small></div><div class="day-e">${undated.map(card).join("")}</div></div>` : "")
      : `<div class="panel empty">${icon("cal")}Nothing on the schedule for ${word}.${isStaff() ? ` Add events on the <a href="#/schedule">master schedule</a>, or <a href="#/opord/new?week=${ws}">write the OPORD</a>.` : ""}</div>`}
      ${o && o.notes ? `<div class="panel wk-notes"><h2>From the OPORD</h2><div>${linkify(o.notes)}</div></div>` : ""}
    </section>
    ${side ? `<aside class="wk-side">${side}</aside>` : ""}
  </div>`;

  const go = (w) => { shown = w === now ? null : w; render(el); window.scrollTo(0, 0); };
  el.querySelector("#wkPrev").onclick = () => go(addDays(ws, -7));
  el.querySelector("#wkNext").onclick = () => go(addDays(ws, 7));
  el.querySelector("#wkNow")?.addEventListener("click", () => go(now));
  wireSignups(el, () => render(el));
}
