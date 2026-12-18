import { sb, S, need, stale, T, cadetsAll, ok, isStaff, isCadre, inDet, defaultDet, settingsFor, multiDet, detName, termsFor, termOf, sameTerm, statusTag, audLabel } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, fmtWeek, groupBy, by, pct, AS_LEVELS, plural, listAnd, DOW, parseDay } from "../lib/util.js";
import { pageHead, filterBar, applyFilter, wireFilter, nameCell, asTag, editDialog, confirmDialog, exportRows, exportButtons, menu, mi } from "../lib/ui.js";
import { ATT, ATT_ORDER, ATTENDED, attendanceStats, attKey, eventApplies, ladderAction, belowGoal } from "../lib/calc.js";
import { icon } from "../lib/icons.js";
import { dutyEvents, dutyCadets, dutyName, dutyNameOf, canMarkAttendance, attendanceWho, myFlights, canMarkCadet } from "../lib/duties.js";
import { setMark, checkIn, clearMark, markPresent, saveNote } from "../services/attendance.js";

// termRef: a date inside the semester being viewed; asOf: the ladder's date (null for both = today, whatever day that is now)
let tab = "events", asOf = null, termRef = null;

// Semester picker, shown once a detachment has more than one semester.
const termDate = (t) => t.start || t.first || "0001-01-01";
const termPicker = () => {
  const ts = termsFor(defaultDet());
  if (ts.length < 2) return "";
  const cur = termOf(defaultDet(), termRef || today()).start;
  return `<label class="f" style="flex-direction:row;align-items:center;gap:8px">Semester <select id="term">${[...ts].reverse().map((t) => `<option value="${termDate(t)}"${t.start === cur ? " selected" : ""}>${esc(t.name)}${t.start === termOf(defaultDet(), today()).start ? " (current)" : ""}</option>`).join("")}</select></label>`;
};
const wireTerm = (el, redraw) => { const t = el.querySelector("#term"); if (t) t.onchange = () => { termRef = t.value; redraw(); }; };

export async function render(el, r) {
  const staff = isStaff();
  await need(staff ? "cadets" : "duty_roster", "events", "attendance", "det_settings", ...(staff ? ["org_positions", "flights"] : []));
  if (r.args[0] === "event" && r.args[1]) {
    // Someone taking their flight's attendance opens that week's events only.
    if (!staff && !dutyEvents().some((e) => e.id === r.args[1])) { el.innerHTML = `<div class="panel empty">You take your flight's attendance for this week's events only. <a href="#/attendance">Back to attendance</a></div>`; return; }
    const ev = T("events").find((e) => e.id === r.args[1]);
    return r.query.get("mode") === "checkin" && (!ev || anyMark(ev.detachment_id)) ? checkinView(el, r.args[1]) : eventView(el, r.args[1]);
  }
  if (!staff) return flightView(el);
  tab = r.query.get("tab") || tab;
  if (r.query.get("term")) termRef = r.query.get("term"); // Admin > Settings links to an earlier semester
  const draw = () => {
    const tabs = [["events", "Events"], ["tracker", "Tracker"], ["ladder", "Unexcused ladder"]];
    el.innerHTML = pageHead("Attendance", "Take attendance for each PT and LLAB, see the semester tracker, and who's on the unexcused ladder.",
      `<span class="seg" role="group" aria-label="View">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span>`,
      `<p>There are five statuses: Present, Late, Excused, Pending and Unexcused. Percent is attended (present or late) out of attended plus unexcused, like the F2026 tracker. Excused and pending are left out. Cadets an event doesn't apply to (by AS level) aren't listed for it.</p><p>Events that still need marking have a dark <b>Take attendance</b> button. Published OPORDs add their mandatory events here on their own.</p>`) + `<div id="body"></div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; history.replaceState(null, "", "#/attendance?tab=" + tab); draw(); }));
    const body = el.querySelector("#body");
    if (tab === "tracker") trackerView(body);
    else if (tab === "ladder") ladderView(body);
    else eventsView(body);
  };
  draw();
}

const events = () => T("events").filter((e) => inDet(e.detachment_id));
const termEvents = () => sameTerm(events(), termRef || today());
// Who an event lists: everyone it applies to, or for a flight's attendance taker, their flight.
// Who may mark: staff in the attendance office's chain (Admin > Settings), cadre and admins mark everyone; a flight's
// commander marks their own flight's cadets; a week's flight attendance taker reaches only their own flight's events.
const mayMark = (det) => !isStaff() || canMarkAttendance(det);
const markable = (c) => !isStaff() || canMarkCadet(c);
const anyMark = (det) => mayMark(det) || myFlights(det).length > 0;
const cap = (t) => t.replace(/^./, (x) => x.toUpperCase());
const flightsText = (det) => myFlights(det).map((f) => `${f} Flight`).join(" and ");
const viewOnly = (det) => `<p class="note at-ro">${icon("key")}<span>${myFlights(det).length
  ? `You can change ${esc(flightsText(det))}'s marks, as its commander. ${esc(cap(attendanceWho(det)))} can change everyone's.`
  : `View only. ${esc(cap(attendanceWho(det)))} can change attendance.`}</span></p>`;
const applicable = (ev) => (isStaff() ? cadetsAll().filter((c) => c.detachment_id === ev.detachment_id && eventApplies(ev, c)) : dutyCadets(ev));

// ---------------------------------------------------------------- events list
// One week of events: how many of the cadets each lists are marked, attended and unexcused. Staff can edit them here.
const weekPanel = ([ws, list], A) => `<div class="panel section"><h2>${esc(fmtWeek(ws))}</h2><div class="tablewrap"><table class="t"><thead><tr><th>Date</th><th>Event</th><th>Type</th>${multiDet() ? "<th>Det</th>" : ""}<th class="num">Marked</th><th class="num">Attended</th><th class="num">Unexcused</th><th></th></tr></thead><tbody>
  ${list.map((ev) => {
    const cs = applicable(ev).filter((c) => c.status === "active" || A[ev.id + "|" + c.id]);
    const marks = cs.map((c) => A[ev.id + "|" + c.id]).filter(Boolean);
    const att = marks.filter((a) => ATTENDED.has(a.status)).length;
    const unx = marks.filter((a) => a.status === "unexcused").length;
    const denom = marks.filter((a) => ATTENDED.has(a.status) || a.status === "unexcused").length;
    return `<tr data-href="#/attendance/event/${ev.id}" tabindex="0"><td class="nowrap">${esc(fmtDay(ev.event_date))}</td><td><b>${esc(ev.name)}</b>${ev.counts ? "" : ' <span class="tag">not counted</span>'}${ev.required_levels && ev.required_levels.length ? ` <span class="mut small">${esc(ev.required_levels.join(", "))}</span>` : ""}</td><td>${esc(ev.kind)}</td>${multiDet() ? `<td>${esc(detName(ev.detachment_id))}</td>` : ""}
      <td class="num">${marks.length} of ${cs.length}</td><td class="num">${denom ? pct(att / denom) : ""}</td><td class="num">${unx ? `<span class="pill bad">${unx}</span>` : ""}</td>
      <td class="num nowrap"><a class="btn small" href="#/attendance/event/${ev.id}">${marks.length || !anyMark(ev.detachment_id) ? "Open" : "Take attendance"}</a>${isStaff() ? ` <button class="btn small" data-edit="${ev.id}">Edit</button>` : ""}</td></tr>`;
  }).join("")}</tbody></table></div></div>`;

function eventsView(el) {
  const evs = [...termEvents()].sort(by((e) => e.event_date + e.name)).reverse();
  const A = attKey(T("attendance"));
  const weeks = groupBy(evs, (e) => weekStart(e.event_date));
  const draw = () => {
    const week = (w) => weekPanel(w, A);
    const cutoff = addDays(weekStart(today()), -7);
    let recent = Object.entries(weeks).filter(([ws]) => ws >= cutoff), earlier = Object.entries(weeks).filter(([ws]) => ws < cutoff);
    if (!recent.length) [recent, earlier] = [earlier, []]; // a past semester: nothing to fold away
    el.innerHTML = `<div class="toolbar">${termPicker()}<span class="sp"></span>${menu("More", mi('id="addEv"', "Add one event") + mi("", "Import the attendance tracker", { href: "#/import" }))}<button class="btn" id="addWeek">${icon("plus")}Add a week of events</button></div>` +
      nextCard(evs, A) +
      (evs.length ? recent.map(week).join("") + (earlier.length ? `<details class="panel fold at-old"><summary><h2>Earlier weeks</h2><span class="mut small">${plural(earlier.length, "week")}</span>${icon("chevd", "dd-c")}</summary>${earlier.map(week).join("")}</details>` : "")
        : `<div class="panel empty">No events yet. Add this week's PT and LLAB, or import your attendance tracker on the <a href="#/import">Import page</a>.</div>`);
    el.querySelector("#addWeek").onclick = () => addWeekDialog().then((x) => x && rerender(el));
    wireTerm(el, () => rerender(el));
    el.querySelector("#addEv").onclick = () => eventDialog(null).then((x) => x && rerender(el));
    el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => eventDialog(T("events").find((e) => e.id === b.dataset.edit)).then((x) => x && rerender(el))));
  };
  draw();
}
const rerender = (el) => eventsView(el);

// ---------------------------------------------------------------- one flight's attendance
// A cadet in their flight's rotation as ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL takes its attendance for that week's
// events: the same sheets staff use, listing only their flight.
function flightView(el) {
  const A = attKey(T("attendance")), evs = dutyEvents();
  const who = T("duty").map((d) => `${esc(audLabel("flt:" + d.flight))}'s ${esc(listAnd(d.positions || []))} for the week of ${esc(fmtDay(d.week_start))}`);
  const n = T("duty_roster").filter((c) => c.status === "active").length;
  el.innerHTML = pageHead(`${dutyName()} attendance`, `You're ${listAnd(who)}, so you take attendance for ${plural(n, "cadet")} at ${who.length > 1 ? "those weeks'" : "that week's"} events. Your marks go straight onto the detachment's tracker.`, "",
    `<p>There are five statuses: Present, Late, Excused, Pending and Unexcused. Cadets an event doesn't apply to (by AS level) aren't listed for it.</p><p>Check-in mode is for a phone at the door: tap a name and they're Present. Late, Excused and Unexcused are on the full sheet.</p><p>Staff take attendance for everyone, so they can see and change what you mark.</p>`)
    + (evs.length ? nextCard(evs, A) + Object.entries(groupBy(evs, (e) => weekStart(e.event_date))).reverse().map((w) => weekPanel(w, A)).join("")
      : `<div class="panel empty">No events this week yet. Published OPORDs add their events here on their own.</div>`);
}

// The event to take next: the latest one up to today that isn't fully marked, else the next one coming.
function nextCard(evs, A) {
  const td = today();
  const mine = (ev) => applicable(ev).filter(markable);
  const left = (ev) => mine(ev).filter((c) => c.status === "active" && !A[ev.id + "|" + c.id]).length;
  const past = evs.filter((e) => e.event_date <= td && left(e)).sort(by((e) => e.event_date)).pop();
  const ev = past || evs.filter((e) => e.event_date > td).sort(by((e) => e.event_date))[0];
  if (!ev || !anyMark(ev.detachment_id)) return "";
  const n = mine(ev).filter((c) => c.status === "active").length, l = left(ev);
  const when = ev.event_date === td ? "Today" : fmtDay(ev.event_date);
  return `<section class="panel at-next"><div><h2>${past ? "Take next" : "Coming up"}: ${esc(ev.name)}</h2>
      <p class="mut">${esc(when)} · ${plural(n, "cadet")} · ${l === n ? "nobody marked yet" : `${l} still to mark`}</p></div>
    <div class="at-na"><a class="btn" href="#/attendance/event/${ev.id}?mode=checkin">Check-in mode</a><a class="btn primary" href="#/attendance/event/${ev.id}">Take attendance</a></div></section>`;
}

function nextWeekNumber() {
  // Counts within the current semester, so a new semester starts again at week 1. Only PT and LLAB names count
  // ("PT 9.1", "LLAB 9"), so "Dining Out 2026" isn't week 2026.
  const nums = sameTerm(events(), today()).filter((e) => e.kind === "PT" || e.kind === "LLAB").map((e) => (e.name.match(/\b(\d{1,2})(?:\.\d)?\s*$/) || [])[1]).filter(Boolean).map(Number);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

async function addWeekDialog() {
  const n = nextWeekNumber();
  const mon = weekStart(addDays(today(), 2)); // on a Saturday or Sunday, next week
  const rows = [[`PT ${n}.1`, "PT", addDays(mon, 1)], [`LLAB ${n}`, "LLAB", addDays(mon, 2)], [`PT ${n}.2`, "PT", addDays(mon, 4)]];
  const body = `<p class="note">One row per event. Untick any you don't need. Names and dates can be changed.</p>
    <div class="form" style="grid-template-columns:auto 1fr 110px 160px;align-items:end">${rows.map(([nm, k, d], i) => `
      <label class="check" style="padding-bottom:8px"><input type="checkbox" name="use${i}" checked></label>
      <label class="f">Name<input type="text" name="name${i}" value="${esc(nm)}"></label>
      <label class="f">Type<select name="kind${i}">${["PT", "LLAB", "Other"].map((x) => `<option${x === k ? " selected" : ""}>${x}</option>`).join("")}</select></label>
      <label class="f">Date<input type="date" name="date${i}" value="${d}"></label>`).join("")}</div>
    ${detPicker()}`;
  let added = 0;
  await editDialog("Add a week of events", body, async (f) => {
    const det = f.detachment_id ? Number(f.detachment_id) : defaultDet();
    const ins = rows.map((_, i) => f["use" + i] ? { detachment_id: det, name: f["name" + i].trim(), kind: f["kind" + i], event_date: f["date" + i] } : null).filter(Boolean);
    if (ins.some((x) => !x.name || !x.event_date)) throw new Error("Every event needs a name and a date.");
    if (ins.length) ok(await sb.from("events").insert(ins));
    added = ins.length;
  }, { okText: "Add events", wide: true });
  if (added) { stale("events"); await need("events"); toast(`${plural(added, "event")} added.`); }
  return added > 0;
}
const detPicker = (cur) => multiDet() ? `<label class="f" style="max-width:220px">Detachment<select name="detachment_id">${S.dets.map((d) => `<option value="${d.id}"${d.id === (cur || defaultDet()) ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select></label>` : "";

async function eventDialog(ev) {
  const lv = new Set(ev ? ev.required_levels : []);
  const body = `<div class="form">
    <label class="f">Name<input type="text" name="name" required value="${esc(ev ? ev.name : "")}" placeholder="PT 9.1"></label>
    <label class="f">Type<select name="kind">${["PT", "LLAB", "Other"].map((x) => `<option${ev && ev.kind === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>
    <label class="f">Date<input type="date" name="event_date" required value="${ev ? ev.event_date : today()}"></label>
    ${detPicker(ev && ev.detachment_id)}
    <div class="wide"><span class="lbl">Who must attend (none ticked = everyone)</span>${AS_LEVELS.map((a) => `<label class="check" style="margin-right:12px"><input type="checkbox" name="lv" value="${a}"${lv.has(a) ? " checked" : ""}>${a}</label>`).join("")}</div>
    <label class="check wide"><input type="checkbox" name="counts"${!ev || ev.counts ? " checked" : ""}> Count toward attendance percentages and the ladder</label>
  </div>${ev && isCadre() ? `<p><button type="button" class="btn small danger" id="delEv">Delete this event</button></p>` : ""}`;
  let changed = false;
  await editDialog(ev ? "Edit event" : "Add an event", body, async (f) => {
    const row = { name: f.name.trim(), kind: f.kind, event_date: f.event_date, required_levels: [].concat(f.lv || []).filter(Boolean), counts: !!f.counts, detachment_id: f.detachment_id ? Number(f.detachment_id) : ev ? ev.detachment_id : defaultDet() };
    if (ev) ok(await sb.from("events").update(row).eq("id", ev.id));
    else ok(await sb.from("events").insert(row));
    changed = true;
  }, {
    onOpen: (d) => {
      const del = d.querySelector("#delEv");
      if (del) del.onclick = async () => {
        d.querySelector("[data-cancel]").click();
        if (await confirmDialog(`Delete ${ev.name}?`, "Every attendance mark for this event is deleted too.")) {
          try { ok(await sb.from("events").delete().eq("id", ev.id)); changed = true; toast("Event deleted."); } catch (e) { toast(e.message, "err"); }
          stale("events", "attendance"); await need("events", "attendance");
          location.hash = "#/attendance"; window.dispatchEvent(new HashChangeEvent("hashchange"));
        }
      };
    },
  });
  if (changed) { stale("events"); await need("events"); }
  return changed;
}

// ---------------------------------------------------------------- take attendance
const fst = { q: "", as: "", tier: "", school: "" };
const filtered = () => !!(fst.q.trim() || fst.as || fst.tier || fst.school);
// A bulk change this big asks first, saying how many marks it writes.
const ASK_AT = 10;
function eventView(el, id) {
  const ev = T("events").find((e) => e.id === id);
  if (!ev) { el.innerHTML = `<div class="panel empty">That event was not found. <a href="#/attendance">Back to attendance</a></div>`; return; }
  const full = mayMark(ev.detachment_id), can = anyMark(ev.detachment_id);
  const draw = () => {
    const A = attKey(T("attendance").filter((a) => a.event_id === ev.id));
    const base = applicable(ev).filter((c) => c.status === "active" || A[ev.id + "|" + c.id]);
    // A flight commander outside the attendance office sees their own flight first.
    const list = applyFilter(base, fst).sort(by((c) => (full || markable(c) ? "0" : "1") + (c.school || "~") + "|" + c.last_name));
    const counts = {}; base.forEach((c) => { const a = A[ev.id + "|" + c.id]; const k = a ? a.status : "unmarked"; counts[k] = (counts[k] || 0) + 1; });
    // The bulk button acts on the cadets shown, so it says how many, and whether a filter hides others.
    const fl = filtered(), todo = list.filter((c) => !A[ev.id + "|" + c.id] && markable(c)), n = todo.length, hidden = base.length - list.length;
    const who = full ? "" : `${flightsText(ev.detachment_id)}'s `;
    const allLabel = !n ? (fl ? "Everyone shown is marked" : who ? `Everyone in ${flightsText(ev.detachment_id)} is marked` : "Everyone is marked") : fl ? `Mark the ${plural(n, "unmarked cadet")} shown Present` : who ? `Mark ${who}${plural(n, "unmarked cadet")} Present` : n === 1 ? "Mark the 1 unmarked cadet Present" : `Mark all ${n} unmarked cadets Present`;
    el.innerHTML = `<div class="ph"><div><h1>${esc(ev.name)}</h1><p>${esc(ev.kind)} on ${esc(fmtDayY(ev.event_date))}${multiDet() ? " · " + esc(detName(ev.detachment_id)) : ""}${isStaff() ? "" : " · " + esc(dutyNameOf(ev))}.${can ? " Tap a status to save it right away." : ""}</p></div><div class="toolbar" style="margin:0"><a class="btn" href="#/attendance">${icon("back")}Attendance</a>${can ? `<a class="btn" href="#/attendance/event/${ev.id}?mode=checkin">Check-in mode</a>` : ""}</div></div>
      <div class="facts">${["unmarked", ...ATT_ORDER].filter((k) => counts[k]).map((k) => `<div class="fact${k === "unexcused" ? " bad" : ""}"><div class="v">${counts[k]}</div><div class="l">${k === "unmarked" ? "Not marked yet" : `<i class="sw ${ATT[k].cls}"></i>${ATT[k].label}`}</div></div>`).join("")}</div>
      ${full ? "" : viewOnly(ev.detachment_id)}
      ${filterBar(base, fst, can ? `<span class="sp"></span><button class="btn" id="allP"${n ? "" : " disabled"}>${esc(allLabel)}</button>` : "")}
      ${fl ? `<p class="mut small" id="fshow">Showing ${list.length} of ${base.length} · <button type="button" class="linkbtn" id="fclr">Clear filters</button></p>` : ""}
      <div class="panel tablewrap"><table class="t"><thead><tr><th>Cadet</th><th>AS</th><th>School</th><th>Status</th><th>Note</th></tr></thead><tbody>
      ${list.map((c) => { const a = A[ev.id + "|" + c.id]; return `<tr><td>${nameCell(c)}</td><td>${asTag(c)}</td><td>${esc(c.school || "")}</td>
        <td>${markable(c) ? `<div class="stat-row" role="group" aria-label="Status for ${esc(c.last_name)}">${ATT_ORDER.map((k) => `<button type="button" data-c="${c.id}" data-s="${k}" aria-pressed="${a && a.status === k}" class="${a && a.status === k ? ATT[k].cls : ""}" title="${ATT[k].label}">${ATT[k].short}</button>`).join("")}${a ? `<button type="button" data-c="${c.id}" data-s="" title="Clear" aria-label="Clear">${icon("x")}</button>` : ""}</div>` : a ? `<span class="chip ${ATT[a.status].cls}">${ATT[a.status].label}</span>` : `<span class="mut">Not marked</span>`}</td>
        <td>${markable(c) ? `<input type="text" data-note="${c.id}" value="${esc(a ? a.note || "" : "")}" placeholder="optional" ${a ? "" : "disabled"} style="width:100%;min-width:120px">` : esc(a ? a.note || "" : "")}</td></tr>`; }).join("")}
      </tbody></table>${list.length ? "" : `<div class="empty">No cadets match.</div>`}</div>
      <p class="legend">${ATT_ORDER.map((k) => `<span><span class="chip ${ATT[k].cls}">${ATT[k].short}</span> ${ATT[k].label}</span>`).join("")}</p>`;
    wireFilter(el, fst, draw);
    el.querySelectorAll("[data-s]").forEach((b) => (b.onclick = async () => {
      const cid = b.dataset.c, s = b.dataset.s;
      try { await setMark(ev.id, cid, s); draw(); } catch (e) { toast(e.message, "err"); }
    }));
    el.querySelectorAll("[data-note]").forEach((inp) => inp.addEventListener("change", async () => {
      try { await saveNote(ev.id, inp.dataset.note, inp.value); toast("Note saved."); }
      catch (e) { toast(e.message, "err"); }
    }));
    el.querySelector("#fclr")?.addEventListener("click", () => { fst.q = fst.as = fst.tier = fst.school = ""; draw(); });
    const allP = el.querySelector("#allP");
    if (allP) allP.onclick = async () => {
      if (!n) return toast("Everyone shown is already marked.");
      // Asked with a plain (not red) button: nothing is deleted.
      if (n >= ASK_AT && !(await editDialog(`Mark ${plural(n, "cadet")} Present?`,
        `<p>This saves ${plural(n, "attendance mark")} for ${esc(ev.name)}.${fl ? ` The list is filtered, so only cadets shown are marked: ${plural(hidden, "cadet")} hidden by the filters ${hidden === 1 ? "isn't" : "aren't"} changed.` : full ? " That's everyone not marked yet." : ` That's everyone in ${esc(flightsText(ev.detachment_id))} not marked yet.`}</p>`, async () => {}, { okText: "Mark Present" }))) return;
      try { await markPresent(ev.id, todo.map((c) => c.id)); toast(`${plural(n, "cadet")} marked present.`); draw(); }
      catch (e) { toast(e.message, "err"); }
    };
  };
  draw();
}
// Check-in mode, for a phone at the door: tap a name and they're Present. Everything else is on the full sheet.
const cst = { q: "", show: "todo" };
function checkinView(el, id) {
  const ev = T("events").find((e) => e.id === id);
  if (!ev) { el.innerHTML = `<div class="panel empty">That event was not found. <a href="#/attendance">Back to attendance</a></div>`; return; }
  const draw = () => {
    const A = attKey(T("attendance").filter((a) => a.event_id === ev.id));
    const base = applicable(ev).filter((c) => c.status === "active" && markable(c)).sort(by((c) => c.last_name + "|" + c.first_name));
    const q = cst.q.trim().toLowerCase();
    const mark = (c) => A[ev.id + "|" + c.id];
    const list = base.filter((c) => (cst.show === "all" || !mark(c)) && (!q || `${c.last_name} ${c.first_name}`.toLowerCase().includes(q)));
    const done = base.filter(mark).length;
    el.innerHTML = `<div class="ph"><div><h1>${esc(ev.name)}</h1><p>Check-in · ${esc(fmtDayY(ev.event_date))}${isStaff() ? "" : " · " + esc(dutyNameOf(ev))}. Tap a name to mark them Present.</p></div>
        <div class="toolbar" style="margin:0"><a class="btn" href="#/attendance/event/${ev.id}">${icon("back")}Full sheet</a></div></div>
      <div class="ci-top"><div class="ci-n"><b>${done}</b> of ${base.length} marked</div><div class="ci-bar" aria-hidden="true"><i style="width:${base.length ? (100 * done) / base.length : 0}%"></i></div></div>
      <div class="toolbar ci-tools"><input type="search" id="ciq" placeholder="Find a name" value="${esc(cst.q)}" aria-label="Find a name">
        <span class="seg" role="group" aria-label="Show">${[["todo", "Not marked"], ["all", "Everyone"]].map(([k, l]) => `<button data-show="${k}" aria-pressed="${cst.show === k}">${l}</button>`).join("")}</span></div>
      <ul class="ci">${list.map((c) => { const a = mark(c); return `<li class="${a ? "on " + ATT[a.status].cls : ""}"><button type="button" data-ci="${c.id}"${a ? " disabled" : ""}><span class="nm"><b>${esc(c.last_name)}</b> ${esc(c.first_name || "")}</span>${asTag(c)}<span class="ci-s">${a ? ATT[a.status].label : "Tap for Present"}</span></button>${a ? `<button type="button" class="ci-u" data-undo="${c.id}" aria-label="Undo ${esc(c.last_name)}">Undo</button>` : ""}</li>`; }).join("")}</ul>
      ${list.length ? "" : `<div class="panel empty">${base.length && !q ? `Everyone is marked. <a href="#/attendance/event/${ev.id}">Open the full sheet</a> to change anyone to Late, Excused or Unexcused.` : "No one matches."}</div>`}`;
    const qi = el.querySelector("#ciq");
    qi.addEventListener("input", () => { cst.q = qi.value; const pos = qi.selectionStart; draw(); const n = el.querySelector("#ciq"); n.focus(); n.setSelectionRange(pos, pos); });
    el.querySelectorAll("[data-show]").forEach((b) => (b.onclick = () => { cst.show = b.dataset.show; draw(); }));
    el.querySelectorAll("[data-ci]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { await checkIn(ev.id, b.dataset.ci); draw(); }
      catch (e) { toast(e.message, "err"); b.disabled = false; }
    }));
    el.querySelectorAll("[data-undo]").forEach((b) => (b.onclick = async () => {
      try { await clearMark(ev.id, b.dataset.undo); draw(); }
      catch (e) { toast(e.message, "err"); }
    }));
  };
  draw();
}

// ---------------------------------------------------------------- tracker matrix
const tst = { q: "", as: "", tier: "", school: "", status: "" };
// The semester at a glance: one row per cadet, one column per event, grouped into weeks. Present is a quiet dot so
// late, excused, pending and unexcused marks stand out; an empty ring is a mark nobody has made yet.
// Staff can turn on Edit marks to change any mark right here: click a square for the statuses and a note, or use
// the keyboard (arrows to move, P L E N U to mark, Delete to clear, Enter for the menu).
let trkEdit = false;
const KEYS = { p: "present", l: "late", e: "excused", n: "pending", u: "unexcused" };
const KEY_OF = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [v, k.toUpperCase()]));
function trackerView(el) {
  let focusKey = null;
  const draw = () => {
    const evs = [...termEvents()].sort(by((e) => e.event_date + e.name));
    const A = attKey(T("attendance"));
    const cad = applyFilter(cadetsAll(), tst).sort(by((c) => (c.school || "~") + "|" + c.last_name));
    const bySchool = groupBy(cad, (c) => c.school || "No school set");
    const stats = Object.fromEntries(cad.map((c) => [c.id, attendanceStats(c, evs, A)]));
    const goal = settingsFor(defaultDet()).attendance_goal, now = today();
    // weeks, numbered within the semester; every other week is shaded so the columns read in blocks
    const wks = [...new Set(evs.map((e) => weekStart(e.event_date)))];
    const wkOf = (e) => wks.indexOf(weekStart(e.event_date));
    const firsts = new Set(wks.map((w) => evs.find((e) => weekStart(e.event_date) === w).id));
    const band = (e) => (wkOf(e) % 2 ? " wk2" : "") + (firsts.has(e.id) && wkOf(e) > 0 ? " wk-s" : "");
    const can = isStaff() && anyMark(defaultDet()), part = can && !mayMark(defaultDet());
    if (!can) trkEdit = false;
    const editable = (ev, c) => can && trkEdit && c.detachment_id === ev.detachment_id && eventApplies(ev, c) && markable(c);
    const mark = (a, ev) => a ? (a.status === "present" || a.status === "alt_pt" ? `<i class="tm tm-p"></i>` : `<span class="tm tm-x ${ATT[a.status].cls}">${ATT[a.status].short}</span>`) + (a.note ? `<i class="tm-n" aria-hidden="true"></i>` : "")
      : ev.event_date <= now ? `<i class="tm tm-o"></i>` : "";
    const label = (ev, c, a) => `${c.last_name}, ${ev.name} ${fmtDay(ev.event_date)}: ${a ? ATT[a.status].label + (a.note ? ` (${a.note})` : "") : ev.event_date <= now ? "not marked" : "upcoming"}`;
    const cell = (ev, c) => {
      const b = band(ev);
      if (c.detachment_id !== ev.detachment_id) return `<td class="tc${b}"></td>`;
      if (!eventApplies(ev, c)) return `<td class="tc nr${b}" title="${esc(ev.name)}: not required for ${esc(c.as_level || "this AS level")}"></td>`;
      const a = A[ev.id + "|" + c.id], k = ev.id + "|" + c.id;
      if (editable(ev, c)) return `<td class="tc${b}"><button type="button" class="tcb" data-k="${k}" aria-label="${esc(label(ev, c, a))}" tabindex="-1">${mark(a, ev)}</button></td>`;
      return `<td class="tc${b}"${a || ev.event_date <= now ? ` title="${esc(label(ev, c, a))}"` : ""}>${mark(a, ev)}</td>`;
    };
    const pc = (v) => v == null ? `<td class="ts mut">–</td>` : `<td class="ts"><b class="${belowGoal(v, goal) ? "neg" : ""}">${pct(v)}</b></td>`;
    // each event's turnout: attended out of attended plus unexcused, like the cadets' percentages
    const turnout = (ev) => {
      let at = 0, unx = 0, miss = 0;
      for (const c of cad) { if (c.detachment_id !== ev.detachment_id || !eventApplies(ev, c)) continue; const a = A[ev.id + "|" + c.id]; if (!a) miss++; else if (ATTENDED.has(a.status)) at++; else if (a.status === "unexcused") unx++; }
      return ev.event_date > now ? "" : at + unx ? `<span class="${belowGoal(at / (at + unx), goal) ? "neg" : ""}">${Math.round((at / (at + unx)) * 100)}</span>` : miss ? '<span class="mut">–</span>' : "";
    };
    const wkHead = wks.map((w, i) => { const n = evs.filter((e) => weekStart(e.event_date) === w).length; return `<th class="tw${i % 2 ? " wk2" : ""}${i ? " wk-s" : ""}" colspan="${n}" title="Week of ${esc(fmtDay(w))}">${n > 1 ? `Wk ${i + 1}` : i + 1}</th>`; }).join("");
    const evHead = evs.map((e) => `<th class="te k-${esc((e.kind || "other").toLowerCase())}${e.counts ? "" : " nc"}${e.event_date > now ? " fut" : ""}${band(e)}" title="${esc(e.name)}, ${esc(DOW[parseDay(e.event_date).getDay()])} ${esc(fmtDay(e.event_date))}${e.counts ? "" : " (not counted)"}"><a href="#/attendance/event/${e.id}"><span class="te-n">${esc(e.name)}</span></a><span class="te-d"><small>${esc(DOW[parseDay(e.event_date).getDay()].slice(0, 2))}</small>${+e.event_date.slice(8)}</span></th>`).join("");
    const row = (c) => { const x = stats[c.id], unx = x.PT.unx + x.LLAB.unx; return `<tr><th class="tn" scope="row"><a href="#/cadet/${c.id}">${esc(c.last_name)}${c.first_name ? `<span class="mut">, ${esc(c.first_name)}</span>` : ""}</a>${c.status !== "active" ? ` ${statusTag(c)}` : ""}</th>${pc(x.PT.pct)}${pc(x.LLAB.pct)}<td class="ts ts-u">${unx ? `<span class="pill bad">${unx}</span>` : ""}</td>${evs.map((e) => cell(e, c)).join("")}<td class="tpad"></td></tr>`; };
    const keep = el.querySelector(".trk-wrap"), sx = keep ? keep.scrollLeft : null, sy = keep ? keep.scrollTop : null;
    el.innerHTML = filterBar(cadetsAll(), tst, `<span class="sp"></span>${termPicker()}${can ? `<button type="button" class="btn${trkEdit ? " primary" : ""}" id="trkEdit" aria-pressed="${trkEdit}">${trkEdit ? "Done editing" : "Edit marks"}</button>` : `<span class="mut small trk-ro" title="${esc(attendanceWho(defaultDet()).replace(/^./, (x) => x.toUpperCase()))} can change attendance.">${icon("key")} View only</span>`}${exportButtons("tracker")}`) +
      (trkEdit ? `<p class="trk-hint">${part ? `<b>${esc(flightsText(defaultDet()))} only.</b> ` : ""}<span class="tap-only">Tap a square to change its mark or add a note.</span><span class="kb-only">Click a square to change its mark or add a note. Or use the keyboard: arrows move, <kbd>P</kbd> Present, <kbd>L</kbd> Late, <kbd>E</kbd> Excused, <kbd>N</kbd> Pending, <kbd>U</kbd> Unexcused, <kbd>Delete</kbd> clears.</span> Each change saves right away.</p>` : "") +
      `<div class="panel trk-wrap${trkEdit ? " editing" : ""}">${evs.length && cad.length ? `<table class="trk"><thead>
        <tr class="tr-w"><th class="tn" rowspan="2"><span class="mut">${plural(cad.length, "cadet")} · ${plural(evs.length, "event")}</span></th><th class="ts" rowspan="2" title="PT attendance">PT</th><th class="ts" rowspan="2" title="LLAB attendance">LLAB</th><th class="ts ts-u" rowspan="2" title="Unexcused PT and LLAB">Unx</th>${wkHead}<th class="tpad" rowspan="2"></th></tr>
        <tr class="tr-e">${evHead}</tr></thead><tbody>
        ${Object.entries(bySchool).map(([s, list]) => `<tr class="grp"><th class="tn" scope="rowgroup">${esc(s)} <span class="mut">${list.length}</span></th><td colspan="${evs.length + 4}"></td></tr>` + list.map(row).join("")).join("")}
        </tbody><tfoot><tr><th class="tn">Turnout %</th><td class="ts"></td><td class="ts"></td><td class="ts ts-u"></td>${evs.map((e) => `<td class="tc tt${band(e)}">${turnout(e)}</td>`).join("")}<td class="tpad"></td></tr></tfoot></table>` : `<div class="empty">Nothing to show yet.</div>`}</div>
      <p class="legend trk-legend"><span><i class="tm tm-p"></i> Present</span>${ATT_ORDER.filter((k) => k !== "present").map((k) => `<span><span class="tm tm-x ${ATT[k].cls}">${ATT[k].short}</span> ${ATT[k].label}</span>`).join("")}<span><i class="tm tm-o"></i> Not marked yet</span><span><i class="tm tm-nr"></i> Not required for their AS level</span><span><i class="tm-n tm-n-l"></i> Has a note</span><span class="mut">Red percentages are below the ${Math.round(goal * 100)}% goal.</span></p>`;
    const wrap = el.querySelector(".trk-wrap");
    if (sx != null) { wrap.scrollLeft = sx; wrap.scrollTop = sy; }
    else { // start at the most recent events
      const last = [...el.querySelectorAll("th.te")].filter((t) => !t.classList.contains("fut")).pop();
      if (last) {
        // ...lined up on the start of a week, so no column shows cut in half under the names
        const pinned = [...el.querySelectorAll("thead .tn, thead .ts")].filter((t) => getComputedStyle(t).position === "sticky").reduce((w, t) => w + t.offsetWidth, 0);
        const want = last.offsetLeft + last.offsetWidth - wrap.clientWidth + 8;
        const max = wrap.scrollWidth - wrap.clientWidth;
        const starts = [...el.querySelectorAll("th.te")].filter((t, i) => i === 0 || t.classList.contains("wk-s")).map((t) => t.offsetLeft - pinned).filter((x) => x >= 0 && x <= max);
        wrap.scrollLeft = starts.find((x) => x >= want) ?? Math.max(0, want);
      }
    }
    wireFilter(el, tst, draw);
    wireTerm(el, draw);
    el.querySelector("#trkEdit")?.addEventListener("click", () => { trkEdit = !trkEdit; closePop(); draw(); });
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows("Attendance tracker", [
      ["Last name", "First name", "AS level", "School", ...evs.map((e) => `${e.name} (${e.event_date})`), "PT %", "LLAB %", "Unexcused PT", "Unexcused LLAB"],
      ...cad.map((c) => { const x = stats[c.id]; return [c.last_name, c.first_name, c.as_level || "", c.school || "", ...evs.map((e) => { const a = A[e.id + "|" + c.id]; return a ? ATT[a.status].label : c.detachment_id === e.detachment_id && !eventApplies(e, c) ? "Not required" : ""; }), x.PT.pct == null ? "" : Math.round(x.PT.pct * 100), x.LLAB.pct == null ? "" : Math.round(x.LLAB.pct * 100), x.PT.unx, x.LLAB.unx]; }),
    ], b.dataset.fmt, "Attendance")));
    if (!trkEdit) return;
    // ---- editing
    const btns = [...wrap.querySelectorAll(".tcb")];
    const at = (k) => btns.find((b) => b.dataset.k === k);
    const focus = (b) => { if (!b) return; btns.forEach((x) => (x.tabIndex = -1)); b.tabIndex = 0; b.focus({ preventScroll: false }); focusKey = b.dataset.k; };
    (at(focusKey) || btns[0]) && ((at(focusKey) || btns[0]).tabIndex = 0);
    if (focusKey && at(focusKey) && document.activeElement === document.body) focus(at(focusKey));
    const save = async (k, status) => {
      const [eid, cid] = k.split("|");
      const cur = A[k];
      if ((cur ? cur.status : "") === (status || "")) return;
      try { focusKey = k; await setMark(eid, cid, status); draw(); focus(at(k)); }
      catch (x) { toast(x.message, "err"); }
    };
    // moving with the arrows: same row or same column among the editable squares
    const move = (b, dx, dy) => {
      const td = b.closest("td"), tr = td.parentElement, ci = td.cellIndex;
      if (dx) { let x = td; do { x = dx > 0 ? x.nextElementSibling : x.previousElementSibling; } while (x && !x.querySelector(".tcb")); return x && x.querySelector(".tcb"); }
      let r = tr; do { r = dy > 0 ? r.nextElementSibling : r.previousElementSibling; } while (r && !(r.cells[ci] && r.cells[ci].querySelector(".tcb")));
      return r && r.cells[ci].querySelector(".tcb");
    };
    wrap.addEventListener("click", (e) => { const b = e.target.closest(".tcb"); if (b) { focus(b); openPop(b); } });
    wrap.addEventListener("keydown", (e) => {
      const b = e.target.closest(".tcb"); if (!b || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase(), arrows = { arrowright: [1, 0], arrowleft: [-1, 0], arrowdown: [0, 1], arrowup: [0, -1] };
      if (arrows[k]) { e.preventDefault(); focus(move(b, ...arrows[k])); }
      else if (KEYS[k]) { e.preventDefault(); save(b.dataset.k, KEYS[k]); }
      else if (k === "delete" || k === "backspace") { e.preventDefault(); save(b.dataset.k, ""); }
      else if (k === "enter" || k === " ") { e.preventDefault(); openPop(b); }
    });
    // the menu for one square: the five statuses, clear, and a note once there's a mark
    function openPop(b) {
      closePop();
      const k = b.dataset.k, [eid, cid] = k.split("|"), ev = evs.find((x) => x.id === eid), c = cad.find((x) => x.id === cid), a = A[k];
      const pop = document.createElement("div");
      pop.className = "trk-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", `C/${c.last_name}, ${ev.name}`);
      pop.innerHTML = `<div class="tp-h"><b>C/${esc(c.last_name)}</b><span>${esc(ev.name)} · ${esc(DOW[parseDay(ev.event_date).getDay()])} ${esc(fmtDay(ev.event_date))}</span></div>
        <div class="stat-row tp-s">${ATT_ORDER.map((s) => `<button type="button" data-s="${s}" aria-pressed="${!!a && a.status === s}">${ATT[s].label}<kbd>${KEY_OF[s]}</kbd></button>`).join("")}</div>
        ${a ? `<label class="tp-note">Note<input type="text" maxlength="300" value="${esc(a.note || "")}" placeholder="e.g. doctor's note, arrived 0612"></label>` : ""}
        <div class="tp-f">${a ? `<button type="button" class="linkbtn" data-clear>Clear mark</button>` : `<span class="mut small">Not marked yet</span>`}<button type="button" class="btn small" data-close>Done</button></div>`;
      document.body.appendChild(pop);
      const r = b.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
      if (innerWidth > 600) {
        let x = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), innerWidth - pw - 8), y = r.bottom + 8;
        if (y + ph > innerHeight - 8) y = Math.max(8, r.top - ph - 8);
        pop.style.left = x + "px"; pop.style.top = y + "px";
      } else pop.classList.add("sheet");
      pop.querySelectorAll("[data-s]").forEach((x) => (x.onclick = () => { closePop(); save(k, x.dataset.s); }));
      pop.querySelector("[data-clear]")?.addEventListener("click", () => { closePop(); save(k, ""); });
      pop.querySelector("[data-close]").onclick = () => { closePop(); focus(at(k)); };
      const inp = pop.querySelector(".tp-note input");
      if (inp) {
        const keepNote = async () => { if ((inp.value.trim() || null) === (A[k]?.note || null)) return; try { await saveNote(eid, cid, inp.value); toast("Note saved."); } catch (x) { toast(x.message, "err"); } };
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); keepNote().then(() => { closePop(); draw(); focus(at(k)); }); } });
        pop.dataset.note = "1"; pop._keep = keepNote;
      }
      pop.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePop(); focus(at(k)); return; }
        if (e.target.matches("input")) return;
        const s = KEYS[e.key.toLowerCase()]; if (s) { e.preventDefault(); closePop(); save(k, s); }
      });
      (pop.querySelector('[aria-pressed="true"]') || pop.querySelector("[data-s]")).focus();
      setTimeout(() => document.addEventListener("pointerdown", outside, true));
    }
    function outside(e) { const p = document.querySelector(".trk-pop"); if (p && !p.contains(e.target) && !e.target.closest(".tcb")) { const n = p._keep; closePop(); if (n) n().then(draw); } }
  };
  function closePop() { document.querySelectorAll(".trk-pop").forEach((p) => p.remove()); }
  draw();
}

// ---------------------------------------------------------------- ladder
export function ladderData(asOfDate, detId) {
  // Only the semester that asOfDate falls in: the ladder starts over each semester.
  const evs = sameTerm(T("events").filter((e) => (detId ? e.detachment_id === detId : inDet(e.detachment_id))), asOfDate);
  const A = attKey(T("attendance"));
  const weekAgo = addDays(asOfDate, -7);
  const cad = cadetsAll().filter((c) => c.status === "active" && (!detId || c.detachment_id === detId));
  const rows = cad.map((c) => {
    const now = attendanceStats(c, evs, A, asOfDate), before = attendanceStats(c, evs, A, weekAgo);
    return { c, pt: now.PT.unx, llab: now.LLAB.unx, ptNew: now.PT.unx > before.PT.unx, llabNew: now.LLAB.unx > before.LLAB.unx };
  });
  return rows;
}
function ladderView(el) {
  const det = defaultDet();
  const s = settingsFor(det);
  const draw = () => {
    const when = asOf || today(), rows = ladderData(when);
    const col = (key, ladder, label) => {
      const max = Math.max(...ladder.map((r) => r.n));
      return `<div class="panel"><h2>${label}</h2><table class="t"><tbody>${[...ladder].sort((a, b) => b.n - a.n).map((r) => {
        // Each cadet on the highest rung their count reaches, so a count between rungs (2 on a 1, 3, 5 ladder) shows too.
        const hit = rows.filter((x) => ladderAction(ladder, x[key])?.n === r.n);
        return `<tr><td style="width:46%"><b>${r.n}${r.n === max ? "+" : ""}</b> <span class="mut">${esc(r.action)}</span></td><td>${hit.length ? hit.map((x) => `<a href="#/cadet/${x.c.id}" class="${x[key + "New"] ? "tag warn" : ""}" style="margin-right:8px">C/${esc(x.c.last_name)}</a>`).join("") : '<span class="mut">None</span>'}</td></tr>`;
      }).join("")}</tbody></table></div>`;
    };
    el.innerHTML = `<div class="toolbar"><label class="f" style="flex-direction:row;align-items:center;gap:8px">Counts as of <input type="date" id="asOf" value="${when}"></label><span class="mut small">${esc(termOf(defaultDet(), when).name)} only. Highlighted names moved up in the 7 days before this date. Rungs and actions are set on the Admin page.</span><span class="sp"></span>${exportButtons("ladder")}</div>
      <div class="grid2">${col("pt", s.ladder_pt, "Unexcused PT absences")}${col("llab", s.ladder_llab, "Unexcused LLAB absences")}</div>`;
    el.querySelector("#asOf").onchange = (e) => { asOf = e.target.value && e.target.value !== today() ? e.target.value : null; draw(); };
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows(`Unexcused ladder ${when}`, [["Last name", "First name", "AS level", "Unexcused PT", "PT action", "Unexcused LLAB", "LLAB action"],
      ...rows.filter((x) => x.pt || x.llab).map((x) => [x.c.last_name, x.c.first_name, x.c.as_level || "", x.pt, (ladderAction(s.ladder_pt, x.pt) || {}).action || "", x.llab, (ladderAction(s.ladder_llab, x.llab) || {}).action || ""])], b.dataset.fmt, "Ladder")));
  };
  draw();
}
