// The "New tasking" form: who it's for, what, when, and who greenlights it, in order.
import { sb, need, stale, ok, isCadre } from "./data.js";
import { esc, toast, plural } from "./util.js";
import { editDialog, confirmDialog } from "./ui.js";
import { safeUrl } from "./portal.js";
import { orgOf, orgTree, holdsCadet, meCid, myLabel, peopleOptions, picker, routeEditor, defaultRoute, chainUp, routeMore, stepFromBox, act, curStep, onStep, whoText, changed, submitPlan } from "./jobs.js";

// Resolves to the tasking's id once saved, or null if cancelled.
export async function taskDialog(det, t = null, { to = [] } = {}) {
  await need("profiles", "cadets");
  const editing = !!t;
  const tree = orgTree(orgOf(det));
  const mine = tree.flat.filter((n) => holdsCadet(n, meCid()));
  // Of my positions, the closest one above the people being tasked; otherwise my first.
  const bestBox = (cids) => {
    let best = null;
    for (const cid of cids) for (const b of tree.flat.filter((n) => holdsCadet(n, cid)))
      for (let p = b.parent; p; p = p.parent) if (mine.includes(p)) { if (!best || p.depth > best.depth) best = p; break; }
    // Nobody above them is me: across the chart, send it from my box with a communication line to their office.
    if (!best) for (const cid of cids) for (const b of tree.flat.filter((n) => holdsCadet(n, cid)))
      best = best || mine.find((m) => m.linked.some((x) => x === b || chainUp(b).includes(x))) || null;
    return best || mine[0] || null;
  };
  const people = peopleOptions(det);
  const startTo = editing ? t.assignees.map((a) => ({ key: "c:" + a.cadet_id, cadet_id: a.cadet_id, label: a.label }))
    : to.map((cid) => people.find((o) => o.key === "c:" + cid)).filter(Boolean);
  const def = defaultRoute(det);
  let toPick, rt, id = editing ? t.id : null;
  const okd = await editDialog(editing ? "Edit tasking" : "New tasking", `
    <div class="form">
      <div class="f wide"><span class="flab">To</span><div data-to></div></div>
      <label class="f wide">What needs doing<input type="text" name="title" required maxlength="160" value="${esc(t ? t.title : "")}" placeholder="Write the FTX CONOP"${!editing && startTo.length ? " data-focus" : ""}></label>
      <label class="f wide">Details <span class="mut">(optional)</span><textarea name="details" maxlength="6000" rows="3" placeholder="What done looks like, references, who to coordinate with">${esc(t ? t.details || "" : "")}</textarea></label>
      <label class="f">Suspense<input type="date" name="due" value="${esc(t ? t.due || "" : "")}"></label>
      <label class="f">Link <span class="mut">(optional)</span><input type="text" name="link" maxlength="1000" value="${esc(t ? t.link || "" : "")}" placeholder="https://docs.google.com/..."></label>
      ${!editing && mine.length > 1 ? `<label class="f">Sending as<select name="as">${mine.map((n) => `<option value="${n.id}">${esc(n.title)}</option>`).join("")}</select></label>` : ""}
    </div>
    <div class="jb-rt"><span class="flab">Greenlights, in order</span>
      <p class="note">Once it's submitted, it goes to each of these in turn. Each one greenlights it or sends it back with notes.</p>
      <div data-route></div></div>`,
  async (f) => {
    const sel = toPick.get();
    if (!sel.length) throw new Error("Pick who it's for.");
    const link = (f.link || "").trim();
    if (link && !/^https?:\/\//i.test(link)) throw new Error("Links start with https://");
    const asBox = (f.as && tree.nodes.get(f.as)) || mine[0];
    const assignees = sel.map((o) => (editing && t.assignees.find((a) => a.cadet_id === o.cadet_id)) || { cadet_id: o.cadet_id, label: o.label });
    const row = { title: f.title.trim(), details: (f.details || "").trim() || null, link: link || null, due: f.due || null, assignees, route: rt.get() };
    // In review it's waiting on one greenlight; taking that one away would leave it waiting on nobody.
    if (editing && t.status === "in_review" && row.route.length <= t.step) throw new Error(`It's waiting on greenlight ${t.step + 1}, so keep at least ${t.step + 1}. To start the greenlights over, cancel it, then reopen it.`);
    // id is set once the tasking exists, so trying again after a failure further on updates it, never sends a second.
    if (id) ok(await sb.from("taskings").update(row).eq("id", id));
    else id = ok(await sb.from("taskings").insert({ ...row, detachment_id: det, kind: "task", status: "assigned", from_cadet: meCid(), from_name: myLabel(), from_title: asBox ? asBox.title : isCadre() ? "Cadre" : "" }).select("id").single()).id;
    stale("taskings", "tasking_log");
    await need("taskings", "tasking_log");
    toast(editing ? "Saved." : `Sent to ${plural(assignees.length, "person", "people")}.`);
    changed();
  }, {
    wide: true, okText: editing ? "Save" : "Send tasking",
    onOpen: (d) => {
      const asSel = d.querySelector("[name=as]");
      let cur = null, asTouched = false, rtTouched = false;
      const mount = (box) => {
        cur = box;
        const steps = editing ? t.route : box ? [stepFromBox(box)] : def.route;
        const more = box ? routeMore(box) : def.more;
        rt = routeEditor(d.querySelector("[data-route]"), steps, det, more, { onChange: () => (rtTouched = true) });
      };
      // Holding more than one position: send it as the one the people being tasked report to,
      // until "Sending as" or the greenlights are changed by hand.
      const follow = (sel) => {
        if (!asSel || asTouched || rtTouched) return;
        const b = bestBox(sel.map((o) => o.cadet_id));
        if (b && b !== cur) { asSel.value = b.id; mount(b); }
      };
      toPick = picker(d.querySelector("[data-to]"), people.filter((o) => o.cadet_id !== meCid() || isCadre()), startTo, { placeholder: "Type a name or an office", onChange: follow });
      mount(null);
      follow(startTo);
      asSel?.addEventListener("change", (e) => { asTouched = true; mount(tree.nodes.get(e.target.value)); });
    },
  });
  return okd ? id : null;
}

// Ask for a note (sending back, declining) or offer an optional one (greenlighting, submitting).
// intro: HTML shown above the note (what's being greenlit, a link to review). link: show a link field with this value.
export function noteDialog(title, { required = false, okText = "Send", placeholder = "", link = null, danger = false, intro = "" } = {}) {
  let out = null;
  return editDialog(title, `${intro ? `<div class="nd-i">${intro}</div>` : ""}${link !== null ? `<label class="f">Link to the finished work <span class="mut">(optional)</span><input type="text" name="link" maxlength="1000" value="${esc(link || "")}" placeholder="https://docs.google.com/..."></label>` : ""}
    <label class="f" style="margin-top:${link !== null ? "12px" : "0"}">Note${required ? "" : ` <span class="mut">(optional)</span>`}<textarea name="note" rows="4" maxlength="4000"${required ? " required" : ""} placeholder="${esc(placeholder)}"></textarea></label>`,
  async (f) => {
    if (required && !f.note.trim()) throw new Error("Write a note first.");
    if (f.link && f.link.trim() && !/^https?:\/\//i.test(f.link.trim())) throw new Error("Links start with https://");
    out = { note: f.note.trim(), link: (f.link || "").trim() };
  }, { okText, danger }).then((saved) => (saved ? out : null));
}


// ---------- the workflow buttons (To-do, Today and the tasking page) ----------
// a: accept | decline | approve | return | submit | send | cancel | reopen. Resolves true when something changed.
export async function doAction(t, a) {
  const doc = t.link ? `<p class="nd-l">Review it first: <a href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">${esc(t.link)}</a></p>` : "";
  const cur = curStep(t), next = t.route.slice(t.step + 1).find((s) => !onStep(s));
  try {
    let n = null;
    if (a === "accept") {
      await act(t, "accept");
      toast(t.kind === "rff" ? "Accepted. Thanks." : "Accepted. It's on your list.");
    } else if (a === "decline") {
      if (!(n = await noteDialog(`Decline: ${t.title}`, { required: true, okText: "Decline", danger: true, placeholder: "Why you can't take this on", intro: `<p>${esc(t.from_name || "Whoever sent it")} sees your note.</p>` }))) return false;
      await act(t, "decline", n.note);
      toast("Declined.");
    } else if (a === "approve") {
      if (!(n = await noteDialog(`Greenlight: ${t.title}`, { okText: "Greenlight", placeholder: "Anything they should know", intro: `${doc}<p>${next ? `It moves on to <b>${esc(next.label)}</b>.` : "Yours is the last greenlight: it's approved."}</p>` }))) return false;
      await act(t, "approve", n.note);
      toast(next ? `Greenlit. On to ${next.label}.` : "Approved.");
    } else if (a === "return") {
      if (!(n = await noteDialog(`Send back: ${t.title}`, { required: true, okText: "Send back", danger: true, placeholder: "What needs to change", intro: `${doc}<p>It goes back to ${t.kind === "rff" ? esc(t.from_name || "the author") : esc(whoText(t))} with your note${cur ? `, then comes back to ${esc(cur.label)}` : ""}.</p>` }))) return false;
      await act(t, "return", n.note);
      toast("Sent back.");
    } else if (a === "submit") {
      const { mine, next } = submitPlan(t), first = mine[0] || next, own = mine.map((s) => esc(s.label)).join(", ");
      const intro = !first ? "" : mine.length ? `<p>That counts as your greenlight as <b>${own}</b>${next ? `, so it goes straight to <b>${esc(next.label)}</b>` : ", so it's approved"}.</p>`
        : `<p>It goes to <b>${esc(next.label)}</b>${t.route.length > 1 ? `, then on up the chain (${esc(t.route.map((s) => s.label).join(", then "))})` : ""}.</p>`;
      if (!(n = await noteDialog(first ? `Submit: ${t.title}` : `Mark done: ${t.title}`, { okText: !first ? "Mark done" : next ? "Submit for greenlight" : "Submit and approve", link: t.link || "", placeholder: "Anything the approvers should know", intro }))) return false;
      await act(t, "submit", n.note, n.link);
      toast(next ? `Submitted. It's with ${next.label}.` : first ? "Submitted and approved." : "Done.");
    } else if (a === "send") {
      await act(t, "submit");
      toast(t.assignees.length ? `Sent. ${t.assignees.length === 1 ? "They're" : "Everyone named is"} asked to accept.` : "Sent for approval.");
    } else if (a === "cancel") {
      if (!(n = await noteDialog(`Cancel: ${t.title}`, { okText: "Cancel it", danger: true, placeholder: "Why (optional)", intro: "<p>Everyone on it sees that it's cancelled. You can reopen it later.</p>" }))) return false;
      await act(t, "cancel", n.note);
      toast("Cancelled.");
    } else if (a === "reopen") {
      if (!(await confirmDialog(`Reopen: ${t.title}`, "Its greenlights are cleared, so it goes up the chain again when it's resubmitted.", "Reopen"))) return false;
      await act(t, "reopen");
      toast("Reopened.");
    }
    changed();
    return true;
  } catch (x) { toast(x.message, "err"); return false; }
}
