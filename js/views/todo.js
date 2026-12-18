// My to-do: everything that needs you in one place. Taskings someone is waiting on you for, your suspenses by
// due date, the taskings you're doing or gave out, and what's finished.
import { S, T, need, isStaff, defaultDet, inDet } from "../lib/data.js";
import { esc, by, today, addDays, fmtDay, plural } from "../lib/util.js";
import { pageHead } from "../lib/ui.js";
import { tasksFor, isDone, taskLine } from "../lib/portal.js";
import { orgTree, orgOf, chainUp, meCid, holdsCadet, taskingsOf, myTurn, isMine, myAssignment, imDoing, onStep, isOpen, dueOf, taskRow, lateBy } from "../lib/jobs.js";
import { taskDialog } from "../lib/taskform.js";
import { turnRow, wireNeeds } from "../lib/needs.js";
import { myDuties, DUTY_TABLES } from "../lib/duties.js";
import { icon } from "../lib/icons.js";
import { term } from "../lib/terms.js";
import { postDialog } from "./tasks.js";

export async function render(el, r) {
  const staff = isStaff();
  await need("cadets", "det_settings", "tasks", "task_done", "org_positions", "taskings", "tasking_log", ...(staff ? [...DUTY_TABLES, "profiles", "ranking_cycles", "ranking_submissions"] : []));
  const det = defaultDet(), now = today(), wk = addDays(now, 7);

  const all = S.missing.jobs ? [] : taskingsOf(det);
  const dueKey = (t) => dueOf(t) || "9999";
  const turn = all.filter((t) => myTurn(t)).sort((a, b) => (!!lateBy(b) - !!lateBy(a)) || dueKey(a).localeCompare(dueKey(b)));
  const att = myDuties(det).sort(by((d) => (d.due || "9999") + d.rank));
  const doing = all.filter((t) => imDoing(t) && !myTurn(t)).sort(by(dueKey));
  const gave = all.filter((t) => isOpen(t) && isMine(t) && !myTurn(t) && !myAssignment(t)).sort(by(dueKey));
  const done = all.filter((t) => !isOpen(t) && (myAssignment(t) || isMine(t) || t.route.some(onStep))).sort(by((t) => t.closed_at || t.updated_at)).reverse();

  const posts = S.missing.portal ? [] : tasksFor(det);
  const work = posts.filter((t) => t.kind !== "announcement");
  const open = work.filter((t) => !isDone(t)), fin = work.filter((t) => isDone(t));
  const groups = [
    ["Overdue", open.filter((t) => t.due && t.due < now), "late"],
    ["Due this week", open.filter((t) => t.due && t.due >= now && t.due <= wk)],
    ["Later", open.filter((t) => t.due && t.due > wk)],
    ["No due date", open.filter((t) => !t.due)],
  ].filter(([, l]) => l.length);
  const anns = posts.filter((t) => t.kind === "announcement").sort(by((t) => t.created_at)).reverse().slice(0, 8);
  const mine = S.missing.jobs ? [] : orgTree(orgOf(det)).flat.filter((n) => holdsCadet(n, meCid()));
  const waiting = turn.length + att.length;
  // Open ranking cycles you haven't submitted a list for (staff). Not part of the To-do count, as before.
  const owe = staff ? T("ranking_cycles").filter((c) => c.status === "open" && (!c.detachment_id || inDet(c.detachment_id))
    && T("ranking_submissions").find((x) => x.cycle_id === c.id && x.ranker_id === S.me.id)?.status !== "submitted") : [];
  // Standing duties, with "take attendance" for several events folded into one row of buttons, one per event.
  const attD = att.filter((d) => d.key === "attendance"), otherD = att.filter((d) => d.key !== "attendance");
  const attRow = attD.length > 1 ? `<div class="wo-r${attD.some((d) => d.due && d.due < now) ? " late" : ""}"><span class="wo-i">${icon("att")}</span><div class="wo-b"><span class="wo-t">Take attendance</span>
      <span class="wo-m">Nobody has marked ${plural(attD.length, "event")} yet</span>
      <div class="wo-evs">${attD.map((d) => `<a class="btn small" href="${d.href}">${esc(d.text.replace(/^Take attendance for /, ""))} <span class="mut">${esc(fmtDay(d.due))}</span></a>`).join("")}</div></div></div>`
    : attD.map((d) => d.html).join("");
  const dutyRows = attRow + otherD.map((d) => d.html).join("");

  const help = `<p><b>Waiting on you</b> is work someone else is held up on: a ${term("Tasking")} to accept, a ${term("Greenlight")} to give, or something sent back to you.</p>
    <p>A ${term("Suspense")} is a deadline aimed at you. Check it off when it's done; staff see who has.</p>
    <p>How a tasking moves: <b>tasked</b> (you accept it, or decline with a reason), <b>done</b> (add the link to your work and submit it), <b>greenlights</b> (it goes up the chain in order, and each person greenlights it or sends it back with notes), <b>approved</b> (the last greenlight closes it out). ${term("RFF")}s work the same way: everyone named accepts their part first.</p>`;

  el.innerHTML = pageHead("My to-do", "Everything that needs you, most urgent first.",
    staff ? `<button class="btn" id="newPost">New post</button><button class="btn primary" id="newTask">${icon("plus")}New tasking</button>` : "", help) + `
    <div class="tdo">
      <div class="tdo-main">
        <section class="panel"><h2>Waiting on you${waiting ? ` <span class="cnt hot">${waiting}</span>` : ""}</h2>
          ${waiting ? `${turn.length ? `${att.length ? `<h3 class="grp-l">Taskings</h3>` : ""}<div class="wo">${turn.map(turnRow).join("")}</div>` : ""}
            ${att.length ? `${turn.length ? `<h3 class="grp-l">Standing duties</h3>` : ""}<div class="wo">${dutyRows}</div>` : ""}`
            : `<p class="wo-none">${icon("check")}<span><b>Nothing needs you right now.</b>Taskings to accept or greenlight, and your office's standing duties, show up here.</span></p>`}</section>
        ${owe.length ? `<section class="panel"><h2>Rankings to submit <span class="cnt">${owe.length}</span></h2><div class="wo">${owe.map((c) => `<div class="wo-r"><span class="wo-i">${icon("rank")}</span><div class="wo-b"><a class="wo-t" href="#/rankings/${c.id}/mine">${esc(c.name)}</a><span class="wo-m">Open for rankings · you haven't submitted your list</span></div><div class="wo-a"><a class="btn small primary" href="#/rankings/${c.id}/mine">Rank cadets</a></div></div>`).join("")}</div></section>` : ""}
        ${S.missing.portal ? "" : `<section class="panel"><h2>Suspenses${open.length ? ` <span class="cnt">${open.length}</span>` : ""}</h2>
          ${groups.length ? groups.map(([h, l, cls]) => `<h3 class="grp-l${cls ? " " + cls : ""}">${h}</h3><div class="tks">${l.sort(by((t) => t.due || "")).map((t) => taskLine(t)).join("")}</div>`).join("")
            : `<p class="wo-none">${icon("check")}<span><b>All caught up.</b>When a suspense is aimed at you, it shows up here.</span></p>`}
          ${fin.length ? `<details class="fold tdo-fin"><summary><h3 class="grp-l">Checked off <span class="cnt">${fin.length}</span></h3>${icon("chevd", "dd-c")}</summary><div class="tks">${fin.sort(by((t) => t.due || "")).reverse().slice(0, 30).map((t) => taskLine(t)).join("")}</div></details>` : ""}</section>`}
        ${doing.length ? `<section class="panel"><h2>You're doing <span class="cnt">${doing.length}</span></h2><div class="jb-list">${doing.map((t) => taskRow(t)).join("")}</div></section>` : ""}
        ${gave.length ? `<section class="panel"><h2>You gave out <span class="cnt">${gave.length}</span></h2><div class="jb-list">${gave.map((t) => taskRow(t, { from: false })).join("")}</div></section>` : ""}
        ${done.length ? `<details class="panel fold"><summary><h2>Finished taskings <span class="cnt">${done.length}</span></h2>${icon("chevd", "dd-c")}</summary><div class="jb-list">${done.slice(0, 40).map((t) => taskRow(t, { turn: false })).join("")}</div></details>` : ""}
      </div>
      <aside class="tdo-side">
        ${anns.length ? `<section class="panel"><h2>Announcements</h2><div class="tks">${anns.map((t) => taskLine(t)).join("")}</div></section>` : ""}
        ${S.missing.jobs ? "" : `<section class="panel"><h2>Your positions</h2>
          ${mine.length ? mine.map((n) => `<div class="mj-p c-${n.cc}"><b>${esc(n.title)}</b><small>${chainUp(n).reverse().map((p) => esc(p.title)).join(" › ") || "Top of the chart"}</small></div>`).join("")
            + `<a class="small" href="#/org?find=${encodeURIComponent(meCid())}">Find yourself on the org chart</a>`
            : `<p class="note" style="margin-bottom:8px">${meCid() ? "You're not on the org chart." : "Your account isn't linked to a cadet, so you aren't on the org chart."} Taskings sent to you still show up here.</p><a class="small" href="#/org">Org chart</a>`}</section>`}
      </aside>
    </div>`;

  const redraw = () => render(el, r);
  el.querySelector("#newTask")?.addEventListener("click", async () => { if (await taskDialog(det)) redraw(); });
  el.querySelector("#newPost")?.addEventListener("click", async () => { if (await postDialog(det, null, "suspense")) redraw(); });
  wireNeeds(el, redraw);
  // #/todo?task=<cadet>: open "New tasking" addressed to them (from a cadet's profile).
  const to = r.query.get("task");
  if (to && staff) { r.query.delete("task"); history.replaceState(null, "", "#/todo"); if (await taskDialog(det, null, { to: [to] })) redraw(); }
}
