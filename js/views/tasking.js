// One tasking: its routing slip, what's needed from you right now, the details (or the RFF itself), and the log.
import { sb, S, T, need, stale, ok, isCadre, defaultDet } from "../lib/data.js";
import { esc, by, fmtDay, fmtWhen, plural, toast } from "../lib/util.js";
import { menu, mi, confirmDialog } from "../lib/ui.js";
import { icon } from "../lib/icons.js";
import { linkify, safeUrl } from "../lib/portal.js";
import { logOf, curStep, myAssignment, isMine, isOpen, myTurn, statusPill, dueText, slip, act, KIND_LABEL, stepWho, pendingAccept, whoText, meCid, changed, submitPlan, jobsSetup } from "../lib/jobs.js";
import { taskDialog, doAction } from "../lib/taskform.js";
import { rffDoc, rffLinesFor } from "../lib/rff.js";

const VERB = { created: "created it", sent: "sent it out", accepted: "accepted", declined: "declined", submitted: "submitted it", approved: "greenlit it", returned: "sent it back", note: "added a note", edited: "edited it", cancelled: "cancelled it", reopened: "reopened it" };

export async function render(el, r) {
  await need("org_positions", "det_settings", "taskings", "tasking_log");
  if (S.missing.jobs) return jobsSetup(el, "Tasking");
  const t = T("taskings").find((x) => x.id === r.args[0]);
  if (!t) { el.innerHTML = `<div class="panel empty" style="margin-top:30px">That tasking isn't here, or it isn't shared with you. <a href="#/todo">Back to My to-do</a></div>`; return; }
  const redraw = () => render(el, r);
  const owner = isMine(t), cadre = isCadre(), boss = owner || cadre;
  const log = logOf(t.id).sort(by((l) => l.at));
  const rff = t.kind === "rff";
  const editable = boss && !["approved", "cancelled"].includes(t.status) && !(rff && t.status === "in_review");
  const more = boss ? [
    editable ? mi('data-x="edit"', rff ? "Edit the RFF" : "Edit") : "",
    isOpen(t) ? mi('data-x="cancel"', "Cancel it", { danger: true }) : "",
    ["approved", "cancelled", "declined"].includes(t.status) ? mi('data-x="reopen"', "Reopen") : "",
    ["draft", "cancelled"].includes(t.status) || cadre ? "<hr>" + mi('data-x="delete"', "Delete for good", { danger: true }) : "",
  ].join("") : "";

  el.innerHTML = `<div class="ph tg-ph"><div>
      <h1 class="tg-h1">${esc(t.title)}</h1>
      <p class="tg-sub">${statusPill(t)} ${dueText(t)}<span>${esc(KIND_LABEL[t.kind])} from <b>${esc(t.from_name || "")}</b>${t.from_title ? `, ${esc(t.from_title)}` : ""}${t.created_at ? ` · ${esc(fmtDay(t.created_at.slice(0, 10)))}` : ""}</span>${!rff && t.assignees.length ? `<span>To <b>${esc(whoText(t))}</b></span>` : ""}</p></div>
      <div class="toolbar no-print" style="margin:0"><a class="btn" href="${rff ? "#/rff" : "#/todo"}">${icon("back")}${rff ? "All RFFs" : "My to-do"}</a>${rff ? `<button class="btn" id="print">Print</button>` : ""}${menu("More", more)}</div></div>
    <div class="tg-top"><div class="panel tg-slip no-print">${slip(t)}</div>
    ${nowBox(t)}</div>
    <div class="tg">
      <div class="tg-main">
        ${rff ? rffDoc(t, { marks: true }) : `<div class="panel"><h2>The tasking</h2>
          ${t.details ? `<div class="tg-d">${linkify(t.details)}</div>` : `<p class="mut">No details written.</p>`}
          ${t.link ? `<p class="tg-link"><a class="btn" href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">Open the work${icon("ext")}</a><span class="mut small">${esc(t.link)}</span></p>` : ""}
          <dl class="tg-f">${t.due ? `<dt>Suspense</dt><dd>${esc(fmtDay(t.due))}</dd>` : ""}
            <dt>Assigned to</dt><dd><ul class="tg-ppl">${t.assignees.map((a) => `<li><b>${esc(a.label)}</b>${a.accepted_at ? `<span class="tag good">Accepted ${esc(fmtDay(a.accepted_at.slice(0, 10)))}</span>` : a.declined_at ? `<span class="tag bad">Declined</span>` : `<span class="tag warn">Not accepted yet</span>`}</li>`).join("")}</ul></dd>
            <dt>Greenlights</dt><dd>${t.route.length ? t.route.map((s) => esc(s.label)).join(icon("chev", "sep")) : "None: it's done when it's submitted."}</dd></dl></div>`}
      </div>
      <aside class="tg-side no-print">
        ${rff ? `<div class="panel"><h2>People on it · ${t.assignees.length}</h2>${t.assignees.length ? `<ul class="tg-ppl">${t.assignees.map((a) => `<li><b>${esc(a.label)}</b>${a.accepted_at ? `<span class="tag good">Accepted</span>` : a.declined_at ? `<span class="tag bad">Declined</span>` : `<span class="tag warn">${t.status === "draft" ? "Not sent yet" : "Not yet"}</span>`}</li>`).join("")}</ul>` : `<p class="mut">No one named on the roster yet.</p>`}</div>` : ""}
        <div class="panel"><h2>Activity</h2>
          <ol class="tg-log">${log.map((l) => `<li class="lg-${l.action}"><span><b>${esc(l.who || "Someone")}</b> ${VERB[l.action] || esc(l.action)}${l.step_label ? ` as ${esc(l.step_label)}` : ""}</span><small>${esc(fmtWhen(l.at))}</small>${l.note ? `<p>${linkify(l.note)}</p>` : ""}</li>`).join("") || `<li class="mut">Nothing yet.</li>`}</ol>
          <form class="tg-note"><textarea name="note" rows="2" maxlength="4000" placeholder="Add a note for everyone on it" aria-label="Add a note"></textarea><button class="btn small" type="submit">Add note</button></form></div>
      </aside>
    </div>`;

  el.querySelectorAll("[data-do]").forEach((b) => (b.onclick = async () => { b.disabled = true; if (await doAction(t, b.dataset.do)) redraw(); else b.disabled = false; }));
  el.querySelector("#print")?.addEventListener("click", () => window.print());
  el.querySelector(".tg-note").addEventListener("submit", async (e) => {
    e.preventDefault();
    const note = e.target.note.value.trim();
    if (!note) return;
    try { await act(t, "note", note); redraw(); } catch (x) { toast(x.message, "err"); }
  });
  el.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => {
    const x = b.dataset.x;
    if (x === "edit") { if (rff) location.hash = `#/rff/edit/${t.id}`; else if (await taskDialog(defaultDet(), t)) redraw(); return; }
    if (x === "cancel" || x === "reopen") { if (await doAction(t, x)) redraw(); return; }
    if (x === "delete" && (await confirmDialog("Delete this for good?", `“${esc(t.title)}” and its activity are deleted for everyone. This can't be undone. To keep a record, cancel it instead.`, "Delete for good"))) {
      try { ok(await sb.from("taskings").delete().eq("id", t.id)); stale("taskings", "tasking_log"); await need("taskings", "tasking_log"); changed(); toast("Deleted."); location.hash = rff ? "#/rff" : "#/todo"; } catch (y) { toast(y.message, "err"); }
    }
  }));
}

// What this tasking needs from the person looking at it, with the buttons to do it.
function nowBox(t) {
  const tn = myTurn(t), cur = curStep(t), a = myAssignment(t), owner = isMine(t), rff = t.kind === "rff";
  const back = logOf(t.id).filter((l) => l.action === "returned" || l.action === "declined").sort(by((l) => l.at)).pop();
  const quote = back && back.note ? `<blockquote><b>${esc(back.who || "")}${back.step_label ? ` (${esc(back.step_label)})` : ""}:</b> ${esc(back.note)}</blockquote>` : "";
  const box = (cls, text, btns = "") => `<div class="tg-now ${cls} no-print"><div>${text}</div>${btns ? `<div class="tg-now-b">${btns}</div>` : ""}</div>`;
  const B = (act, label, primary) => `<button class="btn${primary ? " primary" : ""}" data-do="${act}">${label}</button>`;
  if (tn === "approve") return box("go", `<b>Your greenlight${cur ? ` as ${esc(cur.label)}` : ""}.</b> ${t.link ? `Review <a href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">their work</a>, then` : "Look it over, then"} greenlight it or send it back with notes.`, B("approve", "Greenlight", true) + B("return", "Send back"));
  if (tn === "accept") {
    if (rff) {
      const lines = rffLinesFor(t, meCid());
      return box("go", `<b>${esc(t.from_name || "Someone")} put you on this RFF.</b> Your part:<ul class="wt-l">${lines.map((l) => `<li><b>${esc(l.event)}</b><span>${esc(l.task || "No task written")}${l.dur ? ` <i>${esc(l.dur)}</i>` : ""}</span></li>`).join("")}</ul>`, B("accept", "Accept", true) + B("decline", "Decline"));
    }
    return box("go", `<b>${esc(t.from_name || "Someone")} tasked you with this.</b> Accept it to start, or decline with a reason.`, B("accept", "Accept", true) + B("decline", "Decline"));
  }
  if (tn === "fix" && !rff) return box("back", `<b>It was sent back.</b> Make the changes, then submit it again. It picks up where it left off.${quote}`, B("submit", "Submit again", true));
  if (tn === "fix" && rff) return box("back", `<b>Your RFF was sent back.</b> Make the changes, then send it again.${quote}`, `<a class="btn primary" href="#/rff/edit/${t.id}">Fix the RFF</a>` + B("send", "Send again as is"));
  if (!rff && a && ["assigned", "in_progress"].includes(t.status)) {
    const { mine, next } = submitPlan(t), own = mine.map((s) => esc(s.label)).join(", ");
    const what = !t.route.length ? "add the link to your work and mark it done."
      : !mine.length ? `add the link to your work and submit it for ${esc(next.label)}'s greenlight.`
      : next ? `add the link to your work and submit it. That counts as your greenlight as ${own}, so it goes straight to ${esc(next.label)}.`
      : `add the link to your work and submit it. Yours is the only greenlight (${own}), so that approves it.`;
    return box("go", `<b>When it's done,</b> ${what}`, B("submit", !t.route.length ? "Mark done" : next ? "Submit for greenlight" : "Submit and approve", true));
  }
  if (rff && owner && t.status === "draft") return box("go", `<b>It's a draft.</b> When it's ready, send it: everyone named is asked to accept their part, then it goes to ${t.route.length ? esc(t.route[0].label) : "the approvers"}.`, `<a class="btn" href="#/rff/edit/${t.id}">Edit</a>` + B("send", "Send for acceptance", true));
  if (t.status === "in_review" && cur && isCadre()) return box("", `With <b>${esc(cur.label)}</b>${stepWho(cur) !== cur.label ? ` (${esc(stepWho(cur))})` : ""} for a greenlight. As cadre you can greenlight it or send it back for them.`, B("approve", "Greenlight") + B("return", "Send back"));
  if (t.status === "in_review" && cur) return box("", `With <b>${esc(cur.label)}</b>${stepWho(cur) !== cur.label ? ` (${esc(stepWho(cur))})` : ""} for a greenlight${cur.due ? `, due ${esc(fmtDay(cur.due))}` : ""}.`);
  if (t.status === "assigned") { const p = pendingAccept(t); return box("", rff ? `Waiting on ${plural(p.length, "person", "people")} to accept: ${esc(p.map((x) => x.label).join(", "))}. Then it goes to ${t.route.length ? esc(t.route[0].label) : "approval"}.` : `Waiting on ${esc(p.map((x) => x.label).join(", "))} to accept it.`); }
  if (t.status === "in_progress") return box("", `${esc(whoText(t))} ${t.assignees.length > 1 ? "are" : "is"} working on it.`);
  if (t.status === "returned") return box("back", `Sent back to ${rff ? esc(t.from_name || "the author") : esc(whoText(t))}.${quote}`);
  if (t.status === "approved") return box("done", `<b>Approved</b>${t.closed_at ? ` ${esc(fmtDay(t.closed_at.slice(0, 10)))}` : ""}. ${t.route.length ? `Greenlit by ${esc(t.route.map((s) => s.label).join(", "))}.` : ""}`);
  if (t.status === "declined") return box("back", `<b>Declined.</b>${quote}`, owner || isCadre() ? B("reopen", "Reopen") : "");
  if (t.status === "cancelled") return box("", "<b>Cancelled.</b>", owner || isCadre() ? B("reopen", "Reopen") : "");
  if (t.status === "draft") return box("", "It's a draft and hasn't been sent.");
  return "";
}
