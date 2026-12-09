// My jobs: your positions on the org chart, what's waiting on you, and the taskings you're doing or gave out.
import { S, need, isStaff, defaultDet } from "../lib/data.js";
import { esc, by, fmtDay } from "../lib/util.js";
import { pageHead } from "../lib/ui.js";
import { safeUrl } from "../lib/portal.js";
import { orgTree, orgOf, chainUp, meCid, holdsCadet, taskingsOf, logOf, myTurn, isMine, myAssignment, imDoing, onStep, isOpen, curStep, taskRow, dueText, whoText, jobsSetup } from "../lib/jobs.js";
import { taskDialog, doAction } from "../lib/taskform.js";
import { rffLinesFor } from "../lib/rff.js";

export async function render(el, r) {
  await need("org_positions", "det_settings", "taskings", "tasking_log");
  if (S.missing.jobs) return jobsSetup(el, "My jobs");
  const det = defaultDet(), tree = orgTree(orgOf(det));
  const mine = tree.flat.filter((n) => holdsCadet(n, meCid()));
  const all = taskingsOf(det);
  const dueKey = (t) => (curStep(t) && curStep(t).due) || t.due || "9999";
  const turn = all.filter((t) => myTurn(t)).sort(by(dueKey));
  const doing = all.filter((t) => imDoing(t) && !myTurn(t)).sort(by(dueKey));
  const gave = all.filter((t) => isOpen(t) && isMine(t) && !myTurn(t) && !myAssignment(t)).sort(by(dueKey));
  const done = all.filter((t) => !isOpen(t) && (myAssignment(t) || isMine(t) || t.route.some(onStep))).sort(by((t) => t.closed_at || t.updated_at)).reverse();
  const staff = isStaff();
  const empty = !turn.length && !doing.length && !gave.length && !done.length;

  el.innerHTML = pageHead("My jobs", staff ? "Your positions, what's waiting on you, and the work you're doing or gave out." : "Your positions and the work you've been given.",
    staff ? `<a class="btn" href="#/rff/new">New RFF</a><button class="btn primary" id="newTask">New tasking</button>` : "") + `
    <div class="mj">
      <div class="mj-main">
        <section class="panel mj-turn${turn.length ? " has" : ""}"><h2>Waiting on you${turn.length ? ` <b class="mj-n">${turn.length}</b>` : ""}</h2>
          ${turn.length ? turn.map(turnRow).join("") : `<p class="mut mj-none">Nothing's waiting on you.</p>`}</section>
        <section class="panel"><h2>You're doing${doing.length ? ` <b class="mj-n quiet">${doing.length}</b>` : ""}</h2>
          ${doing.length ? `<div class="jb-list">${doing.map((t) => taskRow(t)).join("")}</div>` : `<p class="mut mj-none">${empty ? "When someone tasks you, it shows up here to accept." : "Nothing else assigned to you."}</p>`}</section>
        ${staff || gave.length ? `<section class="panel"><h2>You gave out${gave.length ? ` <b class="mj-n quiet">${gave.length}</b>` : ""}</h2>
          ${gave.length ? `<div class="jb-list">${gave.map((t) => taskRow(t, { from: false })).join("")}</div>` : `<p class="mut mj-none">${turn.some(isMine) ? "Nothing else open. What you sent is waiting on you above." : `Nothing open. Task someone from the <a href="#/org">org chart</a> or with <b>New tasking</b>.`}</p>`}</section>` : ""}
        ${done.length ? `<details class="panel mj-done"><summary><h2>Done <b class="mj-n quiet">${done.length}</b></h2></summary><div class="jb-list">${done.slice(0, 40).map((t) => taskRow(t, { turn: false })).join("")}</div></details>` : ""}
      </div>
      <aside class="mj-side">
        <div class="panel"><h2>Your positions</h2>
          ${mine.length ? mine.map((n) => `<div class="mj-p c-${n.cc}"><b>${esc(n.title)}</b><small>${chainUp(n).reverse().map((p) => esc(p.title)).join(" &rsaquo; ") || "Top of the chart"}</small></div>`).join("")
            + `<a class="small" href="#/org?find=${encodeURIComponent(meCid())}">Find yourself on the org chart &rarr;</a>`
            : `<p class="note" style="margin-bottom:8px">${meCid() ? "You're not on the org chart." : "Your account isn't linked to a cadet, so you aren't on the org chart."} Taskings sent to you still show up here.</p><a class="small" href="#/org">Org chart &rarr;</a>`}
        </div>
        <div class="panel mj-how"><h2>How a tasking moves</h2><ol>
          <li><b>Tasked.</b> You accept it, or decline with a reason.</li>
          <li><b>Done.</b> Add the link to your work and submit it.</li>
          <li><b>Greenlights.</b> It goes up the chain in order. Each person greenlights it or sends it back with notes.</li>
          <li><b>Approved.</b> The last greenlight closes it out.</li></ol>
          <p class="mut small" style="margin:0">RFFs work the same way: everyone named accepts their part first.</p></div>
      </aside>
    </div>`;

  const redraw = () => render(el, r);
  el.querySelector("#newTask")?.addEventListener("click", async () => { if (await taskDialog(det)) redraw(); });
  el.querySelectorAll("[data-do]").forEach((b) => (b.onclick = async () => {
    const t = all.find((x) => x.id === b.closest("[data-id]").dataset.id);
    b.disabled = true;
    if (await doAction(t, b.dataset.do)) redraw(); else b.disabled = false;
  }));
  // #/jobs?task=<cadet>: open "New tasking" addressed to them (from a cadet's profile).
  const to = r.query.get("task");
  if (to && staff) { history.replaceState(null, "", "#/jobs"); if (await taskDialog(det, null, { to: [to] })) redraw(); }
}

// One thing waiting on you, with its buttons right there.
// The line under a title: who did the work (greenlights), who it's from, when it's due and when it was sent.
function meta(t, tn) {
  const sent = logOf(t.id).filter((l) => l.action === "sent").sort(by((l) => l.at)).pop();
  const parts = tn === "approve" ? [t.kind === "task" && whoText(t) ? `Done by ${esc(whoText(t))}` : "", isMine(t) ? "you sent it" : `from ${esc(t.from_name || "")}`]
    : tn === "accept" ? [t.kind === "rff" ? `From ${esc(t.from_name || "")}${t.from_title ? ` (${esc(t.from_title)})` : ""}` : esc(t.from_title || "")]
    : [esc(t.from_title || "")];
  parts.push(dueText(t));
  const at = tn === "accept" && ((sent && sent.at) || t.created_at);
  if (at) parts.push(`sent ${esc(fmtDay(at.slice(0, 10)))}`);
  const out = parts.filter(Boolean).join(" · ");
  return out.charAt(0).toUpperCase() + out.slice(1);
}
function turnRow(t) {
  const tn = myTurn(t), cur = curStep(t);
  const what = tn === "approve" ? `Your greenlight${cur ? ` as ${esc(cur.label)}` : ""}`
    : tn === "accept" ? (t.kind === "rff" ? "You're on this RFF" : `${esc(t.from_name || "Someone")} tasked you`)
    : t.kind === "rff" ? "Your RFF was sent back" : "Sent back to you";
  const lines = tn === "accept" && t.kind === "rff" ? rffLinesFor(t, meCid()) : [];
  const back = tn === "fix" ? logOf(t.id).filter((l) => l.action === "returned" || l.action === "declined").sort(by((l) => l.at)).pop() : null;
  return `<div class="wt wt-${tn}" data-id="${t.id}">
    <div class="wt-m"><span class="wt-k">${what}</span>
      <a class="wt-t" href="#/tasking/${t.id}">${t.kind === "rff" ? `<span class="tag rff">RFF</span> ` : ""}${esc(t.title)}</a>
      <small>${meta(t, tn)}</small>
      ${lines.length ? `<ul class="wt-l">${lines.map((l) => `<li><b>${esc(l.event)}</b><span>${esc(l.task || "No task written")}${l.dur ? ` <i>${esc(l.dur)}</i>` : ""}</span></li>`).join("")}</ul>` : ""}
      ${tn === "accept" && t.kind === "task" && t.details ? `<p class="wt-d">${esc(t.details.length > 220 ? t.details.slice(0, 220) + "…" : t.details)}</p>` : ""}
      ${tn === "approve" && t.link ? `<a class="wt-doc" href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">Open their work &#8599;</a>` : ""}
      ${back && back.note ? `<p class="wt-n"><b>${esc(back.who || "")}${back.step_label ? ` (${esc(back.step_label)})` : ""}:</b> ${esc(back.note)}</p>` : ""}
    </div>
    <div class="wt-a">${tn === "approve" ? `<button class="btn small primary" data-do="approve">Greenlight</button><button class="btn small" data-do="return">Send back</button>`
      : tn === "accept" ? `<button class="btn small primary" data-do="accept">Accept</button><button class="btn small" data-do="decline">Decline</button>`
      : `<a class="btn small primary" href="${t.kind === "rff" ? `#/rff/edit/${t.id}` : `#/tasking/${t.id}`}">${t.kind === "rff" ? "Fix the RFF" : "Open it"}</a>`}</div>
  </div>`;
}
