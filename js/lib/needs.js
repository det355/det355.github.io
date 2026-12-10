// What needs the signed-in person: taskings waiting on them, suspenses coming due, and for staff the
// attendance nobody has taken yet. Today shows the first few; To-do shows all of them.
import { S, T, isStaff, defaultDet } from "./data.js";
import { esc, by, fmtDay, today, addDays, parseDay } from "./util.js";
import { DOW, tasksFor, isDone, taskLine, wireTasks, safeUrl } from "./portal.js";
import { taskingsOf, logOf, myTurn, isMine, curStep, dueText, whoText, lateBy, meCid } from "./jobs.js";
import { doAction } from "./taskform.js";
import { rffLinesFor } from "./rff.js";
import { icon } from "./icons.js";

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// "today", "tomorrow", "Thursday" (this week), or "Thu 17 Dec"
export function whenDay(d) {
  const n = Math.round((parseDay(d) - parseDay(today())) / 864e5);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n > 1 && n < 7) return DAY[parseDay(d).getDay()];
  return `${DOW[parseDay(d).getDay()]} ${fmtDay(d)}`;
}

// The line under a tasking's title: what it needs from you, who it's from, when it's due and when it was sent.
function meta(t, tn) {
  const cur = curStep(t);
  const what = tn === "approve" ? `Your greenlight${cur ? ` as ${esc(cur.label)}` : ""}`
    : tn === "accept" ? (t.kind === "rff" ? "You're on this RFF" : `${esc(t.from_name || "Someone")} tasked you`)
    : t.kind === "rff" ? "Your RFF was sent back" : "Sent back to you";
  const sent = logOf(t.id).filter((l) => l.action === "sent").sort(by((l) => l.at)).pop();
  const parts = [what];
  if (tn === "approve") parts.push(t.kind === "task" && whoText(t) ? `done by ${esc(whoText(t))}` : "", isMine(t) ? "you sent it" : `from ${esc(t.from_name || "")}`);
  else if (tn === "accept" && t.from_title) parts.push(esc(t.from_title));
  parts.push(dueText(t));
  const at = tn === "accept" && ((sent && sent.at) || t.created_at);
  if (at) parts.push(`sent ${esc(fmtDay(at.slice(0, 10)))}`);
  return parts.filter(Boolean).join(" · ");
}

// One tasking waiting on you, with its buttons right there.
export function turnRow(t) {
  const tn = myTurn(t);
  const lines = tn === "accept" && t.kind === "rff" ? rffLinesFor(t, meCid()) : [];
  const back = tn === "fix" ? logOf(t.id).filter((l) => l.action === "returned" || l.action === "declined").sort(by((l) => l.at)).pop() : null;
  return `<div class="wo-r ${lateBy(t) || tn === "fix" ? "late" : "hot"}" data-id="${t.id}">
    <span class="wo-i">${icon(tn === "approve" ? "check" : tn === "fix" ? "alert" : "clip")}</span>
    <div class="wo-b"><a class="wo-t" href="#/tasking/${t.id}">${t.kind === "rff" ? `<span class="tag rff">RFF</span> ` : ""}${esc(t.title)}</a>
      <span class="wo-m">${meta(t, tn)}</span>
      ${lines.length ? `<ul class="wt-l">${lines.map((l) => `<li><b>${esc(l.event)}</b><span>${esc(l.task || "No task written")}${l.dur ? ` <i>${esc(l.dur)}</i>` : ""}</span></li>`).join("")}</ul>` : ""}
      ${tn === "accept" && t.kind === "task" && t.details ? `<p class="wo-d">${esc(t.details.length > 220 ? t.details.slice(0, 220) + "…" : t.details)}</p>` : ""}
      ${tn === "approve" && t.link ? `<a class="wt-doc" href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">Open their work ${icon("ext")}</a>` : ""}
      ${back && back.note ? `<p class="wo-n"><b>${esc(back.who || "")}${back.step_label ? ` (${esc(back.step_label)})` : ""}:</b> ${esc(back.note)}</p>` : ""}
    </div>
    <div class="wo-a">${tn === "approve" ? `<button class="btn small primary" data-do="approve">Greenlight</button><button class="btn small" data-do="return">Send back</button>`
      : tn === "accept" ? `<button class="btn small primary" data-do="accept">Accept</button><button class="btn small" data-do="decline">Decline</button>`
      : `<a class="btn small primary" href="${t.kind === "rff" ? `#/rff/edit/${t.id}` : `#/tasking/${t.id}`}">${t.kind === "rff" ? "Fix the RFF" : "Open it"}</a>`}</div>
  </div>`;
}

// Staff: events in the last week that nobody has taken attendance for.
export function unmarked(det = defaultDet()) {
  if (!isStaff() || !S.t.events || !S.t.attendance) return [];
  const now = today(), from = addDays(now, -7);
  const marked = new Set(T("attendance").map((a) => a.event_id));
  return T("events").filter((e) => e.detachment_id === det && e.event_date >= from && e.event_date <= now && !marked.has(e.id)).sort(by((e) => e.event_date));
}
export const attRow = (e) => `<div class="wo-r"><span class="wo-i">${icon("att")}</span>
  <div class="wo-b"><a class="wo-t" href="#/attendance/event/${e.id}">Take attendance: ${esc(e.name)}</a><span class="wo-m">${esc(whenDay(e.event_date))} · nobody has marked it yet</span></div>
  <div class="wo-a"><a class="btn small" href="#/attendance/event/${e.id}">Take it</a></div></div>`;

// Everything that needs you, most urgent first: anything late, then taskings, attendance, and what's due soonest.
// soon: how many days ahead a suspense counts (null: all of them, however far off or undated).
export function needsMe(det = defaultDet(), { soon = 7, suspenses = true } = {}) {
  const now = today(), horizon = soon == null ? null : addDays(now, soon);
  const out = [];
  if (!S.missing.jobs) for (const t of taskingsOf(det).filter((x) => myTurn(x))) {
    out.push({ late: !!lateBy(t) || myTurn(t) === "fix", rank: 0, due: (curStep(t) && curStep(t).due) || t.due || "", html: turnRow(t) });
  }
  for (const e of unmarked(det)) out.push({ late: false, rank: 1, due: e.event_date, html: attRow(e) });
  if (suspenses && !S.missing.portal) for (const t of tasksFor(det).filter((x) => x.kind !== "announcement" && !isDone(x) && (horizon == null || (x.due && x.due <= horizon)))) {
    out.push({ late: !!t.due && t.due < now, rank: 2, due: t.due || "", html: taskLine(t) });
  }
  return out.sort((a, b) => (b.late - a.late) || a.rank - b.rank || (a.due || "9999").localeCompare(b.due || "9999"));
}

// Buttons on the rows: greenlight, accept and the rest open their dialogs; suspenses check off.
export function wireNeeds(root, redraw) {
  root.querySelectorAll("[data-do]").forEach((b) => (b.onclick = async () => {
    const t = T("taskings").find((x) => x.id === b.closest("[data-id]").dataset.id);
    if (!t) return;
    b.disabled = true;
    if (await doAction(t, b.dataset.do)) redraw(); else b.disabled = false;
  }));
  wireTasks(root, redraw);
}
