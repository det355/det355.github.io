// Today: the first page after signing in. What's next, what needs you, this week at a glance, and where you stand.
import { S, need, T, isStaff, onDuty, defaultDet, termOf, myCadet, settingsFor, sameTerm } from "../lib/data.js";
import { esc, today, addDays, weekStart, fmtDay, by, parseDay, pct, localDay, DOW, DAY } from "../lib/util.js";
import { attendanceStats, attKey, ATTENDED, eventApplies, belowGoal } from "../lib/calc.js";
import { opordFor, opordOf, eventsOf, signupCounts, suFailed, wireSignups, tasksFor } from "../lib/portal.js";
import { taskingsOf, isOpen, myLabel } from "../lib/jobs.js";
import { needsMe, wireNeeds, unmarked, whenDay } from "../lib/needs.js";
import { icon } from "../lib/icons.js";
import { term } from "../lib/terms.js";
import { SHARK, tally } from "../lib/art.js";

// Start and end, in minutes after midnight, of free-text times like "0600-0730", "6:00 AM" or "6-7pm".
// No end written: an hour after the start. Nothing readable: null.
export function times(s) {
  const parts = String(s || "").split(/\s*(?:-|–|—|\bto\b)\s*/i);
  const one = (p, ap) => {
    const m = /(\d{1,2})(?::?(\d{2}))?\s*([ap])?\.?\s*m?\b/i.exec(p || "");
    if (!m) return null;
    let h = +m[1];
    const own = (m[3] || "").toLowerCase(), min = +(m[2] || 0), x = own || ap || "";
    if (x === "p" && h < 12) h += 12;
    if (x === "a" && h === 12) h = 0;
    return h > 23 || min > 59 ? null : { at: h * 60 + min, ap: own };
  };
  // "6-7pm" starts at 6 pm: the start takes the end's am/pm, unless that puts it after the end ("11-1pm").
  const e = parts[1] ? one(parts[1]) : null;
  let a = one(parts[0], e && e.ap);
  if (a && e && a.at > e.at) a = one(parts[0]);
  if (!a) return null;
  const b = parts[1] ? one(parts[1], a.ap) : null;
  return { start: a.at, end: b && b.at > a.at ? b.at : a.at + 60 };
}
const startOf = (e) => (times(e.time_text) || { start: 9999 }).start;
// Over: on an earlier day, or earlier today with its end time gone by.
function isOver(e) {
  const now = today();
  if (e.event_date !== now) return e.event_date < now;
  const t = times(e.time_text), d = new Date();
  return !!t && t.end <= d.getHours() * 60 + d.getMinutes();
}

export async function render(el) {
  await need("cadets", "det_settings", "events", "attendance", "schedule_items", "opords", "opord_events", "tasks", "task_done", "flight_roles", "org_positions", "taskings", "tasking_log", ...(isStaff() ? ["inspections", "flights"] : []), ...(onDuty() ? ["duty_roster"] : []));
  const det = defaultDet(), now = today(), ws = weekStart(now), we = addDays(ws, 6);
  const sem = termOf(det, now), me = myCadet(), staff = isStaff();

  // This week and next: the published OPORD's events, or the master schedule until the OPORD is out.
  // (An OPORD event has an opord_id; a master schedule item has only the OPORD number.)
  const pub = (w) => { const o = opordFor(det, w); return o && o.published ? o : null; };
  const o1 = pub(ws), o2 = pub(addDays(ws, 7));
  const [c1, c2] = await Promise.all([o1 ? signupCounts(o1.id) : {}, o2 ? signupCounts(o2.id) : {}]);
  const counts = { ...c1, ...c2 };
  const week = (o, from) => (o ? eventsOf(o).filter((e) => e.event_date && e.event_date >= from && e.event_date <= addDays(from, 6))
    : T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= from && x.event_date <= addDays(from, 6)))
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || startOf(a) - startOf(b));
  const thisWeek = week(o1, ws), nextWeek = week(o2, addDays(ws, 7));
  const next = [...thisWeek, ...nextWeek].find((e) => !isOver(e));
  const num = o1 ? o1.number : opordOf(T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= we));

  const h = new Date().getHours();
  const hello = h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : "Good evening";
  const d = parseDay(now);
  const needs = needsMe(det), first = needs.slice(0, 6);

  el.innerHTML = `<div class="td-h"><h1>${hello}, ${esc(myLabel())}</h1>
      <p>${DAY[d.getDay()]} ${esc(fmtDay(now))}${num != null ? ` · ${term("OPORD")} ${num}` : ""} · ${esc(sem.name)}</p></div>
    <div class="td">
      <div class="td-next">${nextCard(next, counts)}</div>
      <div class="td-main">
        <section class="panel"><div class="ph2"><h2>Waiting on you${needs.length ? ` <span class="cnt hot">${needs.length}</span>` : ""}</h2><a href="#/todo">My to-do</a></div>
          ${needs.length ? `<div class="wo">${first.map((x) => x.html).join("")}</div>${needs.length > first.length ? `<p class="wo-more"><a href="#/todo">${needs.length - first.length} more in My to-do</a></p>` : ""}`
            : `<p class="wo-none">${icon("check")}<span><b>Nothing needs you right now.</b>New suspenses and taskings show up here.</span></p>`}</section>
        <section class="panel"><div class="ph2"><h2>This week</h2><a href="#/calendar">Calendar</a></div>
          ${!o1 && thisWeek.length ? `<p class="note">The OPORD for this week isn't out yet. This is the master schedule.</p>` : ""}
          ${agenda(thisWeek, counts)}</section>
      </div>
      <aside class="td-side">${side(det, me, sem, ws, we, staff)}</aside>
    </div>`;

  const redraw = () => render(el);
  wireSignups(el, redraw);
  wireNeeds(el, redraw);
}

// The one olive card: the next thing on the schedule, with the P-40's shark mouth at its nose.
function nextCard(e, counts) {
  if (!e) return `<section class="nx quiet"><div class="nx-b"><h2>Nothing on the schedule</h2><p class="nx-w">Nothing in the next two weeks. The master schedule has the rest of the term.</p><div class="nx-a"><a class="btn" href="#/schedule">Master schedule</a></div></div></section>`;
  const when = whenDay(e.event_date);
  const meta = [
    e.time_text && `<li>${icon("clock")}${esc(e.time_text)}</li>`,
    e.location && `<li>${icon("pin")}${esc(e.location)}</li>`,
    e.uod && `<li>${icon("shirt")}<span>${term("UOD")}: ${esc(e.uod)}</span></li>`,
  ].filter(Boolean).join("");
  let su = "";
  if (e.opord_id && e.signup && suFailed(counts, e)) su = `<button class="btn" data-su-retry>Try again</button><small>Sign-ups didn't load</small>`;
  else if (e.opord_id && e.signup) {
    const c = counts[e.id] || { n: 0, mine: false };
    const full = e.signup_cap && c.n >= e.signup_cap && !c.mine;
    su = (c.mine ? `<span class="su-me">You're signed up</span><button class="btn small" data-su="${e.id}" data-on="0">Cancel</button>`
      : `<button class="btn primary" data-su="${e.id}" data-on="1"${full ? " disabled" : ""}>${full ? "Full" : "Sign up"}</button>`)
      + `<small>${c.n}${e.signup_cap ? ` of ${e.signup_cap}` : ""} signed up</small>`;
  }
  return `<section class="nx" aria-labelledby="nxH"><div class="nx-b">
      <h2 id="nxH"><span>Next up:</span> ${esc(e.name || "Untitled event")}</h2>
      <p class="nx-w">${esc(when)}${when.includes(" ") ? "" : `, ${esc(fmtDay(e.event_date))}`}${e.opord_id && e.mandatory === false ? " · voluntary" : ""}</p>
      ${meta ? `<ul class="nx-m">${meta}</ul>` : ""}
      <div class="nx-a">${su}<a class="btn" href="#/calendar">The whole week</a></div>
    </div>${SHARK}</section>`;
}

function agenda(items, counts) {
  if (!items.length) return `<p class="mut" style="margin:0">Nothing on the schedule this week.</p>`;
  const now = today();
  return `<ul class="ag">${items.map((e) => {
    const dt = parseDay(e.event_date), over = isOver(e);
    const sub = [e.time_text, e.location].filter(Boolean).map(esc).join(" · ");
    const c = counts[e.id];
    const tag = c && c.mine ? `<span class="tag good">Signed up</span>` : e.opord_id && e.signup && !over ? `<span class="tag">Sign-up open</span>` : e.opord_id && e.mandatory === false ? `<span class="tag">Voluntary</span>` : "";
    return `<li class="${over ? "past" : e.event_date === now ? "today" : ""}"><span class="ag-d"><b>${DOW[dt.getDay()]}</b>${dt.getDate()}</span><span class="ag-n">${esc(e.name || "Untitled")}${sub ? `<small>${sub}</small>` : ""}</span>${tag}</li>`;
  }).join("")}</ul>`;
}

function side(det, me, sem, ws, we, staff) {
  const out = [];
  if (me) {
    const roles = T("flight_roles").filter((r) => r.cadet_id === me.id && r.week_start === ws);
    out.push(`<section class="panel pos-c"><h2>Your position this week</h2>${roles.length
      ? roles.map((r) => `<b>${term(r.position)}</b><small>${esc(r.flight)} · <a href="#/flights">Flights</a></small>`).join("")
      : `<b class="mut">None this week</b><small>${me.flight ? esc(me.flight) + " · " : ""}<a href="#/flights">See the rotation</a></small>`}${onDuty() ? `<a class="btn small primary" href="#/attendance">${icon("att")}Take attendance</a>` : ""}</section>`);
    out.push(attPanel(me, sem));
  }
  if (!S.missing.portal) {
    const now = today();
    const anns = tasksFor(det).filter((t) => t.kind === "announcement" && (t.due ? t.due >= now : localDay(t.created_at) >= addDays(now, -21)))
      .sort(by((t) => t.created_at)).reverse().slice(0, 3);
    if (anns.length) out.push(`<section class="panel"><div class="ph2"><h2>Announcements</h2><a href="#/todo">All</a></div><div class="news">${anns.map((t) => `<div><b>${esc(t.title)}</b>${t.body ? `<small>${esc(t.body.length > 140 ? t.body.slice(0, 140).trim() + "…" : t.body)}</small>` : ""}<small>${[t.author_name, fmtDay(t.created_at)].filter(Boolean).map(esc).join(" · ")}</small></div>`).join("")}</div></section>`);
  }
  if (staff) {
    const evs = T("events").filter((e) => e.detachment_id === det && e.event_date >= ws && e.event_date <= we).length;
    const todo = unmarked(det).length;
    const open = S.missing.jobs ? null : taskingsOf(det).filter(isOpen).length;
    const active = T("cadets").filter((c) => c.detachment_id === det && c.status === "active").length;
    out.push(`<section class="panel"><div class="ph2"><h2>Wing this week</h2><a href="#/staff">Overview</a></div><dl class="kv">
      <dt>Events</dt><dd>${evs}</dd><dt>Attendance to take</dt><dd class="${todo ? "neg" : ""}">${todo}</dd>${open == null ? "" : `<dt>Open taskings</dt><dd>${open}</dd>`}<dt>Active cadets</dt><dd>${active}</dd></dl></section>`);
  }
  return out.join("");
}

// Attendance this term as mission tallies: a filled mark for each session attended, an outlined one for each
// unexcused miss. Excused and not-yet-marked sessions don't count either way, same as the percentage.
function attPanel(me, sem) {
  const s = settingsFor(me.detachment_id), now = today();
  const evs = sameTerm(T("events").filter((e) => e.detachment_id === me.detachment_id && e.event_date <= now), now);
  const byKey = attKey(T("attendance").filter((a) => a.cadet_id === me.id));
  const st = attendanceStats(me, evs, byKey);
  const row = (k) => {
    const marks = evs.filter((e) => e.kind === k && e.counts && eventApplies(e, me)).sort(by((e) => e.event_date))
      .map((e) => byKey[e.id + "|" + me.id]).filter((a) => a && (ATTENDED.has(a.status) || a.status === "unexcused"))
      .map((a) => (ATTENDED.has(a.status) ? "y" : "n"));
    const p = st[k].pct;
    return `<div class="at-r"><span>${term(k)}</span>${marks.length ? tally(marks) : `<small class="mut">None marked yet</small>`}<b class="${belowGoal(p, s.attendance_goal) ? "neg" : ""}">${pct(p)}</b><span class="sr">${st[k].att} attended, ${st[k].unx} unexcused</span></div>`;
  };
  return `<section class="panel"><h2>Attendance</h2>${row("PT")}${row("LLAB")}
    <p class="at-f">${esc(sem.name)} · goal ${pct(s.attendance_goal)} · <a href="#/me">My record</a></p></section>`;
}
