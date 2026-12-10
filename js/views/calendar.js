// Calendar: one page for the week and the semester (it used to be This week, OPORDs and Master schedule).
// Week opens on this week: the OPORD's week brief, every day with its events and sign-ups, then next week.
// Semester is the master schedule by OPORD; staff flip on Edit there to change it.
import { S, need, T, isStaff, defaultDet, termOf, guessTerm, myCadet } from "../lib/data.js";
import { esc, today, addDays, weekStart, fmtDay, fmtWeek, by, parseDay, plural } from "../lib/util.js";
import { DOW, MON, opordFor, opordOf, eventsOf, signupCounts, signupBox, wireSignups, linkify } from "../lib/portal.js";
import { pageHead } from "../lib/ui.js";
import { icon } from "../lib/icons.js";
import { term } from "../lib/terms.js";

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");

// The page heading with the Week / Semester switch; the semester view (schedule.js) uses it too.
export function calHead(view, sub, right = "", help = "") {
  const sw = `<span class="seg" role="group" aria-label="View">${[["week", "Week"], ["semester", "Semester"]].map(([k, l]) => `<button type="button" data-view="${k}" aria-pressed="${view === k}">${l}</button>`).join("")}</span>`;
  return pageHead("Calendar", sub, sw + right, help);
}
function wireHead(el) {
  el.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { location.hash = b.dataset.view === "semester" ? "#/calendar?view=semester" : "#/calendar"; }));
}

export async function render(el, r) {
  if (r.query.get("view") === "semester") {
    const m = await import("./schedule.js");
    await m.render(el, { head: (sub, right, help) => calHead("semester", sub, right, help), edit: r.query.get("edit") === "1" && isStaff() });
    return wireHead(el);
  }
  await week(el, r);
  wireHead(el);
}

async function week(el, r) {
  await need("cadets", "det_settings", "schedule_items", "opords", "opord_events", "flight_roles", ...(isStaff() ? ["events", "attendance"] : []));
  const det = defaultDet(), now = weekStart(today()), td = today();
  const want = r.query.get("w");
  const ws = isDay(want) ? weekStart(want) : now, we = addDays(ws, 6), cur = ws === now, past = ws < now;
  const o = opordFor(det, ws);
  const evs = o ? eventsOf(o) : [];
  const counts = o ? await signupCounts(o.id) : {};
  const schedIn = (a, b) => T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= a && x.event_date <= b).sort(by((x) => x.event_date + x.name));
  const sched = schedIn(ws, we);
  const num = o ? o.number : opordOf(sched);
  const sem = termOf(det, ws);
  // Cadets don't load every event, so an unnamed semester is named from the week itself.
  const semName = sem.implicit && !sem.first ? guessTerm(ws) : sem.name;
  const me = myCadet();
  const word = cur ? "this week" : "that week";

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
  const kindOfName = (n) => (/^\s*pt\b/i.test(n) ? "PT" : /llab/i.test(n) ? "LLAB" : "Other");
  const schedCard = (x) => `<article class="evc k-${kindOfName(x.name || "")}"><div class="evc-h"><h3>${esc(x.name || "Untitled")}</h3>${kindOfName(x.name || "") !== "Other" ? `<span class="evc-k">${term(kindOfName(x.name))}</span>` : ""}</div></article>`;

  // Every day of the week, empty ones included, so the week reads as a week.
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    days.push({ d, list: o ? evs.filter((e) => e.event_date === d) : sched.filter((x) => x.event_date === d) });
  }
  const undated = o ? evs.filter((e) => !e.event_date) : [];
  const any = days.some((x) => x.list.length) || undated.length;
  const dayRow = ({ d, list }) => {
    const dt = parseDay(d), cls = d === td ? " today" : d < td ? " past" : "";
    const tile = `<div class="day-d"><small>${DOW[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${MON[dt.getMonth()]}</small></div>`;
    return list.length
      ? `<div class="day${cls}">${tile}<div class="day-e">${list.map(o ? card : schedCard).join("")}</div></div>`
      : `<div class="day none${cls}">${tile}<p class="day-none">Nothing scheduled</p></div>`;
  };

  // The week brief: the OPORD's own words, and the way into the OPORD itself.
  const unmarked = isStaff() ? T("events").filter((e) => e.detachment_id === det && e.event_date >= ws && e.event_date <= we && e.event_date <= td && !T("attendance").some((a) => a.event_id === e.id)).sort(by((e) => e.event_date)) : [];
  const brief = o
    ? `<section class="panel cw-brief"><div class="cw-bh">${icon("book")}<h2>Week brief</h2>${!o.published ? `<span class="tag warn">Draft: only staff see it</span>` : ""}</div>
        <div class="cw-bt">${o.notes ? linkify(o.notes) : `<p class="mut">${esc(o.title || `OPORD ${o.number} is out.`)}</p>`}</div>
        <div class="cw-ba"><a class="btn" href="#/opord/${o.id}">Read the OPORD</a>${isStaff() ? `<a class="btn" href="#/opord/${o.id}/edit">Edit</a>` : ""}</div></section>`
    : sched.length || isStaff()
      ? `<section class="panel cw-brief quiet"><div class="cw-bt"><p>${isStaff() ? `The OPORD for ${word} hasn't been written yet.${sched.length ? " These are the events on the master schedule." : ""}` : `The OPORD for ${word} isn't out yet. Here's what's on the master schedule.`}</p></div>
        ${isStaff() ? `<div class="cw-ba"><a class="btn primary" href="#/opord/new?week=${ws}">Write OPORD${num != null ? " " + num : ""}</a></div>` : ""}</section>`
      : "";
  const myRoles = me ? T("flight_roles").filter((x) => x.cadet_id === me.id && x.week_start === ws) : [];
  const facts = [
    myRoles.length ? `<span>${icon("me")}<span>Your position: ${myRoles.map((x) => `<b>${esc(x.position)}</b> <span class="mut">(${esc(x.flight)})</span>`).join(", ")}</span></span>` : "",
    unmarked.length ? `<span>${icon("att")}<span>Attendance to take: ${unmarked.map((e) => `<a href="#/attendance/event/${e.id}">${esc(e.name)}</a>`).join(", ")}</span></span>` : "",
  ].filter(Boolean);

  // Next week, in one line.
  const nws = addDays(ws, 7), no = opordFor(det, nws), nsched = schedIn(nws, addDays(nws, 6));
  const nn = no ? no.number : opordOf(nsched), nCount = no ? eventsOf(no).length : nsched.length;
  const nextRow = `<a class="day cw-next" href="#/calendar?w=${nws}"><div class="day-d"><small>Next</small><b>${parseDay(nws).getDate()}</b><small>${MON[parseDay(nws).getMonth()]}</small></div>
    <span class="cw-nt"><b>${nn != null ? `OPORD ${nn}` : "Next week"}</b><span>${esc(fmtWeek(nws))} · ${nCount ? plural(nCount, "event") : "nothing scheduled yet"}</span></span>${icon("chev")}</a>`;

  el.innerHTML = calHead("week", `${esc(semName)}${cur ? "" : past ? " · a past week" : " · a coming week"}`) + `
    <div class="cw">
      <div class="cw-bar"><button class="btn icon" id="wkPrev" aria-label="Previous week" title="Previous week">${icon("chevl")}</button>
        <h2><b>${num != null ? `${term("OPORD")} ${num}` : "Week of " + esc(fmtDay(ws))}</b><small>${esc(fmtWeek(ws))}</small></h2>
        <button class="btn icon" id="wkNext" aria-label="Next week" title="Next week">${icon("chev")}</button>
        ${cur ? "" : `<button class="btn" id="wkNow">This week</button>`}</div>
      ${S.missing.portal && isStaff() ? `<p class="note">OPORDs and sign-ups need a one-time database update. <a href="#/tasks">Open Posts &amp; tracker</a> to finish it.</p>` : ""}
      ${brief}
      ${facts.length ? `<p class="cw-facts">${facts.join("")}</p>` : ""}
      <div class="cw-days">
        ${any ? days.map(dayRow).join("") + (undated.length ? `<div class="day"><div class="day-d"><small>Date</small><b>?</b><small>TBD</small></div><div class="day-e">${undated.map(card).join("")}</div></div>` : "")
          : `<div class="panel empty">${icon("cal")}Nothing on the schedule for ${word}.${isStaff() ? ` Add events in the <a href="#/calendar?view=semester&amp;edit=1">semester schedule</a>, or <a href="#/opord/new?week=${ws}">write the OPORD</a>.` : ""}</div>`}
        ${nextRow}
      </div>
    </div>`;

  const go = (w) => { location.hash = w === now ? "#/calendar" : `#/calendar?w=${w}`; window.scrollTo(0, 0); };
  el.querySelector("#wkPrev").onclick = () => go(addDays(ws, -7));
  el.querySelector("#wkNext").onclick = () => go(nws);
  el.querySelector("#wkNow")?.addEventListener("click", () => go(now));
  wireSignups(el, () => week(el, r).then(() => wireHead(el)));
}
