// Jobs: the org chart, and taskings that move up the chain for approval (RFFs included).
// Shared by the Jobs pages and the pages that show what's waiting on you.
//
// People on the chart and on taskings carry their own labels ("C/Maj Sheridan"), because GMC accounts can't
// read the roster. Permissions use the ids; the labels are only for showing.
import { sb, S, T, need, stale, ok, isStaff, defaultDet, cadetsActive, settingsFor, chartUnits, flightRow } from "./data.js";
import { esc, by, today, fmtDay } from "./util.js";
import { COLORS, NAMED_COLORS, isOpenLabel } from "./orgtext.js";
import { icon } from "./icons.js";
export { isOpenLabel };

// ---------- the org chart ----------
export const orgOf = (det = defaultDet()) => T("org_positions").filter((p) => p.detachment_id === det);
export const orgTitle = (det = defaultDet()) => settingsFor(det).org_title || "";

// Boxes as a tree. Each node gets kids, depth, parent and a color: one per directorate (the first level where
// two or more boxes have boxes under them), navy for the command levels above it. A box's own color carries
// down to the boxes under it.
export function orgTree(list) {
  const nodes = new Map(list.map((p) => [p.id, { ...p, holders: p.holders || [], kids: [] }]));
  const roots = [];
  [...nodes.values()].sort((a, b) => a.sort - b.sort).forEach((n) => {
    const par = n.parent_id ? nodes.get(n.parent_id) : null;
    if (par && par !== n) { n.parent = par; par.kids.push(n); } else roots.push(n);
  });
  // Communication lines run both ways: linked = the boxes joined to this one.
  nodes.forEach((n) => (n.linked = []));
  nodes.forEach((n) => (n.links || []).forEach((id) => {
    const m = nodes.get(id);
    if (!m || m === n) return;
    if (!n.linked.includes(m)) n.linked.push(m);
    if (!m.linked.includes(n)) m.linked.push(n);
  }));
  const flat = [];
  const walk = (n, d) => { n.depth = d; flat.push(n); n.kids.forEach((k) => walk(k, d + 1)); };
  roots.forEach((r) => walk(r, 0));
  let lvl = 1;
  for (let d = 0; d < 10; d++) if (flat.filter((n) => n.depth === d && n.kids.length).length >= 2) { lvl = d; break; }
  let ci = 0;
  flat.forEach((n) => {
    if (NAMED_COLORS.includes(n.color)) n.cc = n.color;
    else if (n.depth < lvl) n.cc = "navy";
    else if (n.depth === lvl || !n.parent) n.cc = COLORS[ci++ % COLORS.length];
    else n.cc = n.parent.cc;
  });
  return { roots, nodes, flat, lvl };
}
// After the chart is saved (admins): the database decides who may change a rotation from each flight's commander,
// and who a post reaches from each cadet's directorate, so both are written from the chart here.
// Returns the flights whose commander has no staff account linked, so the admin can be told.
export async function syncFromChart(det) {
  await need("profiles", "cadets", "flights");
  const ch = chartUnits(det), noAcct = [], rows = [], seen = new Set();
  const acctOf = (cid) => T("profiles").find((p) => p.cadet_id === cid && p.active !== false && ["poc", "cadre", "admin"].includes(p.role));
  for (const b of ch.boxes.filter((x) => x.flight)) {
    const k = b.flight.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    const people = (b.holders || []).filter((h) => h.cadet_id), acct = people.map((h) => acctOf(h.cadet_id)).find(Boolean);
    if (people.length && !acct) noAcct.push(b.flight);
    const row = flightRow(det, b.flight), cmd = acct ? acct.id : null;
    if (!row || row.commander_id !== cmd) rows.push({ detachment_id: det, name: b.flight, commander_id: cmd });
  }
  // A flight taken off the chart (or renamed) keeps no commander, so its old one can't change its rotation.
  T("flights").forEach((f) => { if (f.detachment_id === det && f.commander_id && !seen.has(f.name.toLowerCase())) rows.push({ detachment_id: det, name: f.name, commander_id: null }); });
  if (rows.length && !S.missing.flights) ok(await sb.from("flights").upsert(rows, { onConflict: "detachment_id,name" }));
  const dir = new Map(), moves = {};
  ch.boxes.forEach((b) => (b.holders || []).forEach((h) => { if (h.cadet_id && !dir.get(h.cadet_id)) dir.set(h.cadet_id, ch.dirOf(b)); }));
  T("cadets").forEach((c) => {
    const want = dir.get(c.id) || null;
    if (c.detachment_id === det && c.status !== "dropped" && (c.directorate || null) !== want) (moves[want ?? ""] ||= []).push(c.id);
  });
  for (const [want, ids] of Object.entries(moves)) ok(await sb.from("cadets").update({ directorate: want || null }).in("id", ids));
  stale("flights", "cadets"); await need("flights", "cadets");
  return { noAcct };
}

export const chainUp = (n) => { const out = []; for (let p = n && n.parent; p; p = p.parent) out.push(p); return out; };
// Greenlight steps to offer for work sent from a box: its chain of command, then the offices joined to it (or to
// anything above it) by a communication line.
export function routeMore(box) {
  const up = chainUp(box), out = [...up];
  [box, ...up].forEach((b) => b.linked.forEach((m) => { if (m !== box && !out.includes(m)) out.push(m); }));
  return out.map(stepFromBox).filter((s) => s.people.length);
}

export const meCid = () => (S.me && S.me.cadet_id) || null;
export const holdsCadet = (p, cid) => !!cid && (p.holders || []).some((h) => h.cadet_id === cid);
export const positionsOf = (cid, det = defaultDet()) => orgOf(det).filter((p) => holdsCadet(p, cid));
export const myPositions = (det = defaultDet()) => positionsOf(meCid(), det);
export const hasJob = () => !S.missing.jobs && myPositions().length > 0;
// The Jobs pages that show everyone's work (POAMs, RFFs): staff, and cadets with a job on the chart.
export const jobsAccess = () => !S.missing.jobs && (isStaff() || hasJob());
// How a cadet is shown: their label on the chart ("C/Maj Sheridan"), or C/Lastname.
export function personLabel(cid, det = defaultDet()) {
  for (const p of orgOf(det)) { const h = (p.holders || []).find((x) => x.cadet_id === cid); if (h) return h.label; }
  const c = T("cadets").find((x) => x.id === cid);
  return c ? "C/" + c.last_name : "";
}
export const myLabel = () => (meCid() && personLabel(meCid())) || (S.me ? S.me.display_name : "");

// Everyone who can be picked: people on the chart (anyone can see those), every cadet on the roster (staff),
// and cadre accounts (for greenlights). key: c:<cadet id> or p:<account id>.
export function peopleOptions(det = defaultDet(), { cadre = false, roster = true } = {}) {
  const out = new Map();
  orgTree(orgOf(det)).flat.forEach((n) => n.holders.forEach((h) => {
    if (!h.cadet_id) return;
    const k = "c:" + h.cadet_id, o = out.get(k) || { key: k, cadet_id: h.cadet_id, label: h.label, subs: [] };
    o.subs.push(n.title); out.set(k, o);
  }));
  if (roster && isStaff()) cadetsActive().filter((c) => c.detachment_id === det).forEach((c) => {
    const k = "c:" + c.id;
    if (!out.has(k)) out.set(k, { key: k, cadet_id: c.id, label: "C/" + c.last_name, subs: [c.first_name, c.as_level, c.flight && c.flight + " Flight"].filter(Boolean) });
  });
  if (cadre && isStaff()) cadreAccounts(det).forEach((p) => out.set("p:" + p.id, { key: "p:" + p.id, profile_id: p.id, label: p.display_name, subs: ["Cadre"] }));
  return [...out.values()].map((o) => ({ ...o, sub: o.subs.join(" · ") }));
}
export const cadreAccounts = (det) => T("profiles").filter((p) => (p.role === "cadre" || p.role === "admin") && p.active !== false && !p.cadet_id && (p.all_detachments || p.detachment_id === det));

// Who can greenlight: any box with people in it, or a cadre account.
export const stepFromBox = (n) => ({ label: n.title, people: n.holders.filter((h) => h.cadet_id).map(({ cadet_id, label }) => ({ cadet_id, label })) });
export const stepFromAccount = (p) => ({ label: "Cadre", name: p.display_name, profile_id: p.id, people: [] });
export function stepOptions(det = defaultDet()) {
  const boxes = orgTree(orgOf(det)).flat.filter((n) => n.holders.some((h) => h.cadet_id))
    .map((n) => ({ key: "o:" + n.id, label: n.title, sub: n.holders.filter((h) => h.cadet_id).map((h) => h.label).join(", "), step: stepFromBox(n) }));
  const cadre = isStaff() ? cadreAccounts(det).map((p) => ({ key: "p:" + p.id, label: p.display_name, sub: "Cadre", step: stepFromAccount(p) })) : [];
  return [...boxes, ...cadre];
}
export const stepWho = (s) => (s.people && s.people.length ? s.people.map((p) => p.label).join(", ") : s.name || "");
export const sameStep = (a, b) => a.label === b.label && stepWho(a) === stepWho(b);

// Where a new tasking starts: greenlit by whoever sends it, with their chain of command offered as extra steps.
export function defaultRoute(det = defaultDet()) {
  const tree = orgTree(orgOf(det));
  const box = tree.flat.find((n) => holdsCadet(n, meCid()));
  if (box) return { route: [stepFromBox(box)], more: routeMore(box) };
  return { route: S.me ? [{ label: isStaff() && S.me.role !== "poc" ? "Cadre" : "Tasker", name: S.me.display_name, profile_id: S.me.id, people: [] }] : [], more: tree.roots.slice(0, 1).map(stepFromBox).filter((s) => s.people.length) };
}
// RFFs go to the top of the chart (the wing commander) unless the author changes it.
export function rffRoute(det = defaultDet()) {
  const tree = orgTree(orgOf(det));
  const top = tree.roots.find((r) => r.holders.some((h) => h.cadet_id));
  return { route: top ? [stepFromBox(top)] : [], more: top ? top.kids.filter((k) => k.holders.some((h) => h.cadet_id)).slice(0, 4).map(stepFromBox) : [] };
}

// ---------- taskings ----------
export const taskingsOf = (det = defaultDet()) => T("taskings").filter((t) => t.detachment_id === det);
export const logOf = (id) => T("tasking_log").filter((l) => l.tasking_id === id);
export const curStep = (t) => (t.status === "in_review" && t.route[t.step]) || null;
// When it's due next: the greenlight it's waiting on, if that has its own date, else the suspense.
export const dueOf = (t) => (curStep(t) && curStep(t).due) || t.due || null;
// The latest send-back or decline, and its note as one line.
export const lastBack = (t) => logOf(t.id).filter((l) => l.action === "returned" || l.action === "declined").sort(by((l) => l.at)).pop() || null;
export const backNote = (l) => (l && l.note ? `<b>${esc(l.who || "")}${l.step_label ? ` (${esc(l.step_label)})` : ""}:</b> ${esc(l.note)}` : "");
export const onStep = (s) => !!s && !!S.me && (s.profile_id === S.me.id || (!!meCid() && (s.people || []).some((p) => p.cadet_id === meCid())));
export const myAssignment = (t) => (meCid() ? t.assignees.find((a) => a.cadet_id === meCid()) : null) || null;
export const isMine = (t) => !!S.me && t.from_profile === S.me.id;
export const OPEN = new Set(["draft", "assigned", "in_progress", "in_review", "returned"]);
export const isOpen = (t) => OPEN.has(t.status);
export const pendingAccept = (t) => t.assignees.filter((a) => !a.accepted_at);
// On my plate: open and assigned to me. A draft RFF reaches the people on it only once it's sent.
export const imDoing = (t) => isOpen(t) && !!myAssignment(t) && (t.status !== "draft" || isMine(t));

// What a tasking needs from the signed-in person right now, if anything.
export function myTurn(t) {
  if (!S.me) return null;
  if (onStep(curStep(t))) return "approve";
  const a = myAssignment(t);
  if (a && !a.accepted_at && (t.status === "assigned" || t.status === "in_progress")) return "accept";
  if (t.status === "returned" && ((t.kind === "task" && a) || (t.kind === "rff" && isMine(t)))) return "fix";
  return null;
}
// What submitting does: it counts as the submitter's greenlight on every next step they're on (tasking_act does
// the same), then waits on the step after those. mine: those steps; next: where it goes (null: it's approved).
export function submitPlan(t) {
  const rest = t.route.filter((s) => s.state !== "approved");
  let j = 0;
  while (j < rest.length && onStep(rest[j])) j++;
  return { mine: rest.slice(0, j), next: rest[j] || null };
}
export const TURN_LABEL = { approve: "Greenlight or send back", accept: "Accept or decline", fix: "Sent back to you" };
export const waitingOnMe = (det = defaultDet()) => (S.missing.jobs ? [] : taskingsOf(det).filter((t) => myTurn(t)));

export function statusOf(t) {
  const cur = curStep(t);
  switch (t.status) {
    case "draft": return { label: "Draft", cls: "" };
    case "assigned": {
      const n = pendingAccept(t).length;
      return t.kind === "rff" ? { label: n ? `${n} to accept` : "Ready to send", cls: "warn" } : { label: "Not accepted yet", cls: "warn" };
    }
    case "in_progress": return { label: "In progress", cls: "blue" };
    case "in_review": return { label: `With ${cur ? cur.label : "approver"}`, cls: "rev" };
    case "returned": return { label: "Sent back", cls: "bad" };
    case "approved": return { label: "Approved", cls: "good" };
    case "declined": return { label: "Declined", cls: "bad" };
    case "cancelled": return { label: "Cancelled", cls: "" };
    default: return { label: t.status, cls: "" };
  }
}
export const statusPill = (t) => { const s = statusOf(t); return `<span class="tag ${s.cls}">${esc(s.label)}</span>`; };
// Late: past the suspense while it's still with the people doing it, or past a step's own due date.
export function lateBy(t) {
  const now = today(), cur = curStep(t);
  if (cur && cur.due && cur.due < now) return cur.due;
  if (["assigned", "in_progress", "returned", "draft"].includes(t.status) && t.due && t.due < now) return t.due;
  return null;
}
export const dueText = (t) => {
  const d = dueOf(t);
  if (!d || !isOpen(t)) return "";
  const late = lateBy(t);
  return `<span class="jb-due${late ? " late" : ""}" title="${late ? "Past due" : "Due"}">${late ? "Late · " : ""}${esc(fmtDay(d))}</span>`;
};
export const whoText = (t) => t.assignees.map((a) => a.label).join(", ");
// Who has to move next: the people yet to accept, the people doing it, or the step it's waiting on.
export function waitingOn(t) {
  switch (t.status) {
    case "draft": return t.from_name || "";
    case "assigned": return pendingAccept(t).map((a) => a.label).join(", ") || (t.kind === "rff" ? t.from_name || "" : "");
    case "in_progress": return whoText(t);
    case "in_review": { const c = curStep(t); return c ? c.label + (stepWho(c) && stepWho(c) !== c.label ? ` (${stepWho(c)})` : "") : ""; }
    case "returned": return t.kind === "rff" ? t.from_name || "" : whoText(t);
    default: return "";
  }
}
// The pages showing taskings redraw the Jobs badge when one changes.
export const changed = () => document.dispatchEvent(new Event("jobs-changed"));
export const finalDue = (t) => { const last = t.route[t.route.length - 1]; return (last && last.due) || null; };

export async function act(t, action, note = null, link = null) {
  const r = await sb.rpc("tasking_act", { p_id: t.id, p_action: action, p_note: note || null, p_link: link || null });
  ok(r);
  stale("taskings", "tasking_log");
  await need("taskings", "tasking_log");
  return r.data;
}
export const KIND_LABEL = { task: "Tasking", rff: "RFF" };

// A short fingerprint of someone's part of an RFF. If it changes, they're asked to accept again.
export function sig(obj) {
  const s = JSON.stringify(obj);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ---------- picker: chips for what's picked, a box that suggests matches as you type ----------
// opts: [{key, label, sub}]. allowText: Enter on text that matches nothing adds it as a plain label (key t:...).
export function picker(root, opts, picked = [], { multiple = true, allowText = false, placeholder = "Type a name or an office", onChange = () => {} } = {}) {
  let sel = picked.filter(Boolean), q = "", hi = 0, open = false, caret = null;
  // Names that start with what's typed first, then names that contain it, then matches on the line under the name.
  const matches = () => {
    const s = q.trim().toLowerCase(), have = new Set(sel.map((o) => o.key));
    const rank = (o) => { const l = o.label.toLowerCase(); return l.startsWith(s) ? 0 : l.includes(s) ? 1 : 2; };
    return opts.filter((o) => !have.has(o.key) && (!s || (o.label + " " + (o.sub || "")).toLowerCase().includes(s))).sort((a, b) => rank(a) - rank(b)).slice(0, 8);
  };
  const draw = (focus) => {
    const m = open ? matches() : [];
    const add = allowText && q.trim() && !m.some((o) => o.label.toLowerCase() === q.trim().toLowerCase());
    root.innerHTML = `<div class="ppk">${sel.map((o, i) => `<span class="ppk-c${o.key.startsWith("t:") ? " txt" : ""}" title="${esc(o.sub || "")}">${esc(o.label)}<button type="button" data-x="${i}" aria-label="Remove ${esc(o.label)}">${icon("x")}</button></span>`).join("")}
      <input type="text" class="ppk-in" value="${esc(q)}" placeholder="${esc(sel.length && multiple ? "Add another" : placeholder)}" aria-label="${esc(placeholder)}" autocomplete="off"${!multiple && sel.length ? " hidden" : ""}>
      ${open && (m.length || add) ? `<div class="ppk-l" role="listbox">${m.map((o, i) => `<button type="button" role="option" data-k="${esc(o.key)}" class="${i === hi ? "on" : ""}"><b>${esc(o.label)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ""}</button>`).join("")}${add ? `<button type="button" role="option" data-t="1" class="${m.length === hi ? "on" : ""}"><b>${esc(q.trim())}</b><span>Add as written</span></button>` : ""}</div>` : ""}</div>`;
    const inp = root.querySelector(".ppk-in");
    // The box is rebuilt as you type, so the caret goes back where it was.
    if (focus && inp && !inp.hidden) { const p = caret ?? q.length; inp.focus(); inp.setSelectionRange(p, p); }
    caret = null;
  };
  const pick = (o) => { sel = multiple ? [...sel, o] : [o]; q = ""; hi = 0; open = multiple; draw(true); onChange(sel); };
  root.addEventListener("mousedown", (e) => { if (e.target.closest(".ppk-l button")) e.preventDefault(); });
  root.addEventListener("click", (e) => {
    const x = e.target.closest("[data-x]");
    if (x) { sel.splice(+x.dataset.x, 1); draw(true); onChange(sel); return; }
    const k = e.target.closest("[data-k]");
    if (k) return pick(opts.find((o) => o.key === k.dataset.k));
    if (e.target.closest("[data-t]")) return pick({ key: "t:" + q.trim(), label: q.trim() });
    if (e.target.closest(".ppk")) root.querySelector(".ppk-in")?.focus();
  });
  root.addEventListener("input", (e) => { if (e.target.matches(".ppk-in")) { q = e.target.value; caret = e.target.selectionStart; hi = 0; open = true; draw(true); } });
  root.addEventListener("focusin", (e) => { if (e.target.matches(".ppk-in") && !open) { open = true; draw(true); } });
  root.addEventListener("focusout", () => setTimeout(() => { if (!root.contains(document.activeElement) && open) { open = false; draw(false); } }, 120));
  root.addEventListener("keydown", (e) => {
    if (!e.target.matches(".ppk-in")) return;
    const m = matches(), add = allowText && q.trim() && !m.some((o) => o.label.toLowerCase() === q.trim().toLowerCase()), n = m.length + (add ? 1 : 0);
    if (e.key === "ArrowDown") { e.preventDefault(); hi = Math.min(n - 1, hi + 1); open = true; draw(true); }
    else if (e.key === "ArrowUp") { e.preventDefault(); hi = Math.max(0, hi - 1); draw(true); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (hi < m.length && m[hi]) pick(m[hi]); else if (add) pick({ key: "t:" + q.trim(), label: q.trim() });
    } else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); open = false; draw(true); }
    else if (e.key === "Backspace" && !q && sel.length) { sel.pop(); draw(true); onChange(sel); }
  });
  draw(false);
  return { get: () => sel, set: (v) => { sel = v.filter(Boolean); draw(false); } };
}

// ---------- the route (who greenlights, in order) ----------
// steps: route objects. Steps already greenlit or sent back are locked in place. suggest: extra steps offered
// as one-click chips (the sender's chain of command).
export function routeEditor(root, steps, det, suggest = [], { onChange = () => {} } = {}) {
  let list = steps.map((s) => ({ ...s }));
  const opts = stepOptions(det);
  root.classList.add("rt");
  const locked = (s) => s.state && s.state !== "pending";
  const draw = () => {
    const sug = suggest.filter((s) => !list.some((x) => sameStep(x, s)));
    root.innerHTML = `<ol class="rt-l">${list.map((s, i) => `<li class="${locked(s) ? "lock" : ""}">
        <span class="rt-n">${i + 1}</span><span class="rt-w"><b>${esc(s.label)}</b>${stepWho(s) && stepWho(s) !== s.label ? `<small>${esc(stepWho(s))}</small>` : ""}</span>
        ${locked(s) ? `<span class="tag ${s.state === "approved" ? "good" : "bad"}">${s.state === "approved" ? "Greenlit" : "Sent back"}</span>` : `<label class="rt-d" title="Due to this step (optional)"><span>Due</span><input type="date" data-due="${i}" value="${esc(s.due || "")}"></label>
        <span class="rt-b"><button type="button" class="btn small" data-up="${i}" aria-label="Move up"${i === 0 || locked(list[i - 1]) ? " disabled" : ""}>${icon("chevu")}</button><button type="button" class="btn small" data-dn="${i}" aria-label="Move down"${i === list.length - 1 ? " disabled" : ""}>${icon("chevd")}</button><button type="button" class="btn small danger" data-rm="${i}" aria-label="Remove">${icon("x")}</button></span>`}</li>`).join("")}</ol>
      ${list.length ? "" : `<p class="mut small rt-none">Nobody: it's done as soon as it's submitted.</p>`}
      <div class="rt-add">${sug.length ? `<span class="rt-sg">${sug.map((s, i) => `<button type="button" class="chip-add" data-sg="${i}">${icon("plus")}${esc(s.label)}</button>`).join("")}</span>` : ""}<div class="rt-pk"></div></div>`;
    picker(root.querySelector(".rt-pk"), opts.filter((o) => !list.some((x) => sameStep(x, o.step))), [], { multiple: false, placeholder: "Add a step: an office or cadre", onChange: (v) => { if (v[0]) { list.push({ ...v[0].step }); draw(); onChange(list); } } });
    root.querySelectorAll("[data-sg]").forEach((b) => (b.onclick = () => { list.push({ ...sug[+b.dataset.sg] }); draw(); onChange(list); }));
  };
  // Handlers are set, not added, so mounting the editor again on the same element replaces them.
  root.onclick = (e) => {
    const b = e.target.closest("[data-up],[data-dn],[data-rm]");
    if (!b) return;
    if (b.dataset.rm != null) list.splice(+b.dataset.rm, 1);
    else { const i = +(b.dataset.up ?? b.dataset.dn), j = b.dataset.up != null ? i - 1 : i + 1; [list[i], list[j]] = [list[j], list[i]]; }
    draw(); onChange(list);
  };
  root.onchange = (e) => { const d = e.target.closest("[data-due]"); if (d) { list[+d.dataset.due].due = d.value || undefined; onChange(list); } };
  draw();
  return { get: () => list.map((s) => { const o = { ...s }; if (!o.due) delete o.due; return o; }) };
}

// ---------- the routing slip: who it's from, who's doing it, each greenlight ----------
export function slip(t) {
  const people = t.assignees;
  const boxes = [];
  boxes.push({ cls: "done", k: "From", who: t.from_name || "", sub: t.from_title || "", when: t.created_at && fmtDay(t.created_at) });
  if (t.kind === "rff") {
    const wait = pendingAccept(t), n = people.length, acc = n - wait.length;
    boxes.push({ cls: t.status === "draft" ? "" : acc === n ? "done" : "now", k: n ? "Accept" : "Staff", who: n ? `${acc} of ${n} accepted` : "No named people", sub: wait.slice(0, 3).map((a) => a.label).join(", ") + (wait.length > 3 ? "…" : "") });
  } else {
    const acc = people.some((a) => a.accepted_at), sent = ["in_review", "approved"].includes(t.status);
    boxes.push({ cls: sent ? "done" : ["assigned", "in_progress", "returned"].includes(t.status) ? "now" : "", k: t.status === "returned" ? "Fix" : sent ? "Done by" : acc ? "Working" : "Assigned", who: whoText(t), sub: t.status === "returned" ? "Sent back" : sent ? "Submitted" : acc ? "Accepted" : "Not accepted yet" });
  }
  t.route.forEach((s, i) => boxes.push({
    cls: s.state === "approved" ? "done" : s.state === "returned" ? "back" : t.status === "in_review" && i === t.step ? "now" : "",
    k: s.state === "approved" ? "Greenlit" : s.state === "returned" ? "Sent back" : t.status === "in_review" && i === t.step ? "Waiting" : "Then",
    who: s.label, sub: stepWho(s) !== s.label ? stepWho(s) : "", when: s.at ? fmtDay(s.at) : s.due ? "Due " + fmtDay(s.due) : "",
  }));
  boxes.push({ cls: t.status === "approved" ? "fin" : "", k: t.status === "approved" ? "Approved" : t.status === "cancelled" ? "Cancelled" : t.status === "declined" ? "Declined" : "Final", who: t.status === "approved" ? "Done" : "", sub: t.closed_at ? fmtDay(t.closed_at) : "" });
  return `<ol class="rs">${boxes.map((b) => `<li class="${b.cls}"><span class="rs-k">${esc(b.k)}</span><b>${esc(b.who || "")}</b>${b.sub ? `<small>${esc(b.sub)}</small>` : ""}${b.when ? `<small class="rs-t">${esc(b.when)}</small>` : ""}</li>`).join("")}</ol>`;
}

// One line in a list of taskings.
export function taskRow(t, { turn = true, from = true } = {}) {
  const tn = turn && myTurn(t);
  return `<a class="jb-row${tn ? " turn" : ""}" href="#/tasking/${t.id}">
    <span class="jb-k">${t.kind === "rff" ? `<span class="tag rff">RFF</span>` : ""}</span>
    <span class="jb-t"><b>${esc(t.title)}</b><small>${from ? `From ${esc(t.from_name || "")}${t.from_title ? ` (${esc(t.from_title)})` : ""}` : ""}${t.kind === "task" && whoText(t) ? `${from ? " · " : ""}To ${esc(whoText(t))}` : ""}</small></span>
    <span class="jb-m">${tn ? `<span class="jb-turn">${esc(TURN_LABEL[tn])}</span>` : ""}${statusPill(t)}${dueText(t)}</span></a>`;
}

export const jobsSetup = (el, title) => {
  el.innerHTML = `<div class="ph"><div><h1>${esc(title)}</h1></div></div><div class="panel"><h2>One-time setup</h2><p class="note">The org chart and taskings need a database update. An admin runs <b>supabase/migrations/20261211000000_jobs.sql</b> in the Supabase SQL Editor once; then this page works.</p></div>`;
};
