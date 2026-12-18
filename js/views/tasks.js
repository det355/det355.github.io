// Posts & tracker: the suspenses, announcements and staff to-dos people post, who has checked each suspense off,
// and the staff to-do list. Every post is aimed at groups (everyone, GMC, a flight, a directorate,
// a class, or named people). Your own open suspenses are on My to-do.
import { sb, S, need, stale, T, ok, isStaff, defaultDet, ROLE_LABEL, audLabel, aimedAt } from "../lib/data.js";
import { esc, toast, today, addDays, fmtDay, by, plural } from "../lib/util.js";
import { pageHead, editDialog, confirmDialog, exportRows, exportButtons } from "../lib/ui.js";
import { KIND, isDone, setDone, dueTag, audTags, audiencePicker, wireAudience, readAud, reachOf, accountsWithTokens, portalSetup, linkify, safeUrl } from "../lib/portal.js";
import { icon } from "../lib/icons.js";

let tab = "posts", showOld = false, trFilter = "", trLeft = false, todoAll = false, postKind = "", postOld = false;

export async function render(el) {
  await need("tasks", "task_done", "det_settings", "cadets", ...(isStaff() ? ["profiles"] : []));
  if (S.missing.portal) return portalSetup(el, isStaff() ? "Posts & tracker" : "My posts");
  const det = defaultDet();
  const tabs = isStaff() ? [["posts", "All posts"], ["tracker", "Suspense tracker"], ["todo", "Staff to-do"]] : [["posts", "My posts"]];
  if (!tabs.some(([k]) => k === tab)) tab = "posts";
  // What each tab is for. Posts here are administration; your own work is on My to-do.
  const sub = !isStaff() ? "Suspenses and announcements you've posted. What's aimed at you is on My to-do."
    : { posts: "Every suspense, announcement and staff to-do posted for the detachment. What's aimed at you is on My to-do.",
      tracker: "Who has checked off each suspense. Click a box to check it off for someone, or to undo it.",
      todo: "Shared staff items, each owned by a directorate or a person. Anyone in it can check one off, once, for everyone." }[tab];
  el.innerHTML = pageHead(isStaff() ? "Posts & tracker" : "My posts", sub,
    `${tabs.length > 1 ? `<span class="seg" role="group" aria-label="Show">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span>` : ""}<button class="btn primary" id="new">New post</button>`) + `<div id="tb"></div>`;
  el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(el); }));
  el.querySelector("#new")?.addEventListener("click", async () => { if (await postDialog(det, null, tab === "todo" ? "todo" : "suspense")) render(el); });
  const tb = el.querySelector("#tb");
  ({ posts, tracker, todo })[tab](tb, det, () => render(el));
}

// ---------- all posts (staff), or my posts ----------
const KIND_IC = { suspense: "check", announcement: "megaphone", todo: "clip" };
const KIND_PL = { suspense: "Suspenses", announcement: "Announcements", todo: "Staff to-dos" };
function posts(el, det, redraw) {
  const staff = isStaff(), now = today();
  const mine = T("tasks").filter((t) => t.detachment_id === det && (staff || t.created_by === S.me.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Older posts (due more than three weeks ago, or an undated announcement that old) fold away unless asked for.
  const old = (t) => (t.due ? t.due < addDays(now, -21) : t.kind === "announcement" && t.created_at.slice(0, 10) < addDays(now, -21));
  const shown = mine.filter((t) => postOld || !old(t)), hidden = mine.length - shown.length;
  const kinds = Object.keys(KIND).filter((k) => shown.some((t) => t.kind === k));
  if (postKind && !kinds.includes(postKind)) postKind = "";
  const list = shown.filter((t) => !postKind || t.kind === postKind);
  // Every account's groups, worked out once for the whole list.
  const accs = staff ? accountsWithTokens(det) : [];
  const row = (t) => {
    const reach = staff && t.kind === "suspense" ? accs.filter((x) => aimedAt(t.audience, x.toks)) : [], n = reach.filter((x) => isDone(t, x.p.id)).length;
    const stat = t.kind === "suspense" && staff ? `<button type="button" class="linkbtn" data-trk title="Open the suspense tracker">${n} of ${reach.length} done</button>`
      : t.kind === "todo" ? (isDone(t) ? '<span class="tag good">Done</span>' : '<span class="mut">Open</span>') : "";
    return `<div class="tk pl-r${t.kind === "todo" && isDone(t) ? " done" : ""}"><span class="tk-i" aria-hidden="true">${icon(KIND_IC[t.kind])}</span>
      <div class="tk-b"><div class="tk-t"><b>${esc(t.title)}</b> ${t.due ? dueTag(t, t.kind === "todo" && isDone(t)) : ""}</div>
        <div class="tk-m"><span>${KIND[t.kind]}</span>${t.author_name ? `<span>${esc(t.author_name)} · ${esc(fmtDay(t.created_at))}</span>` : ""}<span class="pl-for">${t.kind === "todo" ? "Owner" : "For"} ${audTags(t.audience)}</span></div></div>
      <div class="pl-a">${stat ? `<span class="pl-s">${stat}</span>` : ""}<button class="btn small" data-ed="${t.id}">Edit</button><button class="btn small danger" data-del="${t.id}">Delete</button></div></div>`;
  };
  el.innerHTML = mine.length ? `<div class="toolbar">${kinds.length > 1 ? `<span class="seg" role="group" aria-label="Type"><button data-k="" aria-pressed="${!postKind}">All <span class="cnt">${shown.length}</span></button>${kinds.map((k) => `<button data-k="${k}" aria-pressed="${postKind === k}">${KIND_PL[k]} <span class="cnt">${shown.filter((t) => t.kind === k).length}</span></button>`).join("")}</span>` : ""}
      <span class="sp"></span>${hidden || postOld ? `<label class="check"><input type="checkbox" id="pold"${postOld ? " checked" : ""}> Include older posts${hidden ? ` (${hidden})` : ""}</label>` : ""}</div>
    ${list.length ? `<div class="panel"><div class="tks">${list.map(row).join("")}</div></div>` : `<div class="panel empty">No ${postKind ? KIND_PL[postKind].toLowerCase() : "posts"} from the last three weeks. Tick <b>Include older posts</b> to see the rest.</div>`}`
    : `<div class="panel empty">${staff ? "Nothing posted yet." : "You haven't posted anything."} Click <b>New post</b> to send a suspense or an announcement.</div>`;
  el.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { postKind = b.dataset.k; posts(el, det, redraw); }));
  el.querySelector("#pold")?.addEventListener("change", (e) => { postOld = e.target.checked; posts(el, det, redraw); });
  el.querySelectorAll("[data-trk]").forEach((b) => (b.onclick = () => el.closest("#view")?.querySelector("[data-tab=tracker]")?.click()));
  el.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = async () => { if (await postDialog(det, T("tasks").find((t) => t.id === b.dataset.ed))) redraw(); }));
  el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    const t = T("tasks").find((x) => x.id === b.dataset.del);
    if (!(await confirmDialog(`Delete "${t.title}"?`, "It disappears for everyone, along with who checked it off."))) return;
    try { ok(await sb.from("tasks").delete().eq("id", t.id)); stale("tasks", "task_done"); toast("Deleted."); redraw(); } catch (e) { toast(e.message, "err"); }
  }));
}

// ---------- tracker (staff): suspenses across, people down ----------
function tracker(el, det, redraw) {
  const cols = T("tasks").filter((t) => t.detachment_id === det && t.kind === "suspense" && (showOld || !t.due || t.due >= addDays(today(), -21))).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const people = accountsWithTokens(det).filter((x) => cols.some((t) => aimedAt(t.audience, x.toks)))
    .filter((x) => !trFilter || x.toks.includes(trFilter));
  const doneSet = new Set(T("task_done").map((d) => d.task_id + "|" + d.profile_id));
  const left = (x) => cols.some((t) => aimedAt(t.audience, x.toks) && !doneSet.has(t.id + "|" + x.p.id));
  const rows = trLeft ? people.filter(left) : people;
  const order = ["gmc", "poc", "cadre", "admin"];
  people.sort((a, b) => order.indexOf(a.p.role) - order.indexOf(b.p.role) || (a.c ? a.c.last_name : a.p.display_name).localeCompare(b.c ? b.c.last_name : b.p.display_name));
  const groups = [...new Set(accountsWithTokens(det).flatMap((x) => x.toks).filter((t) => /^(gmc|poc|cadre|as:|flt:|dir:)/.test(t)))].sort();
  const label = (x) => (x.c ? `C/${x.c.last_name}` : x.p.display_name);
  el.innerHTML = `<div class="toolbar"><select id="trf" aria-label="Show"><option value="">Everyone</option>${groups.map((g) => `<option value="${esc(g)}"${g === trFilter ? " selected" : ""}>${esc(audLabel(g))}</option>`).join("")}</select>
      <label class="check"><input type="checkbox" id="left"${trLeft ? " checked" : ""}> Only people with something left</label>
      <label class="check"><input type="checkbox" id="old"${showOld ? " checked" : ""}> Include suspenses due more than 3 weeks ago</label><span class="sp"></span>${cols.length ? exportButtons("tr") : ""}</div>
    ${cols.length && rows.length ? `<p class="legend tr-leg"><span><span class="chip a-p">${icon("check")}</span> Done</span><span><span class="chip a-u">&nbsp;</span> Past due</span><span><span class="chip a-none">&middot;</span> Not theirs</span><span class="mut">Click a box to check it off for someone (or undo it).</span></p>
    <div class="panel tablewrap"><table class="matrix tr-m"><thead><tr><th></th>${cols.map((t) => { const r = people.filter((x) => aimedAt(t.audience, x.toks)), n = r.filter((x) => doneSet.has(t.id + "|" + x.p.id)).length;
        return `<th class="tr-h" title="${esc(t.title)}"><span>${esc(t.title)}</span><small>${t.due ? `${esc(fmtDay(t.due))} · ` : ""}${n} of ${r.length}</small></th>`; }).join("")}<th class="num">Done</th></tr></thead><tbody>
      ${rows.map((x) => {
        let n = 0, of = 0;
        const cells = cols.map((t) => {
          if (!aimedAt(t.audience, x.toks)) return `<td><span class="chip a-none">&middot;</span></td>`;
          of++;
          const d = doneSet.has(t.id + "|" + x.p.id); if (d) n++;
          return `<td><button type="button" class="chip ${d ? "a-p" : t.due && t.due < today() ? "a-u" : "tr-open"}" data-t="${t.id}" data-p="${x.p.id}" data-on="${d ? 0 : 1}" aria-pressed="${d}" aria-label="${esc(label(x))}: ${esc(t.title)}, ${d ? "done" : "not done"}" title="${esc(label(x))}: ${esc(t.title)}">${d ? icon("check") : "&nbsp;"}</button></td>`;
        }).join("");
        return `<tr><td class="nm">${x.c ? `<a href="#/cadet/${x.c.id}">${esc(label(x))}</a>` : esc(label(x))} <span class="tag">${esc(x.c ? x.c.as_level || x.c.tier : ROLE_LABEL[x.p.role])}</span></td>${cells}<td class="num ${n < of ? "neg" : ""}"><b>${n}/${of}</b></td></tr>`;
      }).join("")}</tbody></table></div>`
    : `<div class="panel empty">${!cols.length ? "No suspenses to track. Post one with New post." : people.length ? "Everyone shown has checked off everything." : "No accounts in that group."}</div>`}
    <p class="note" style="margin-top:12px">Rows are accounts. A cadet shows up here once an admin makes their account and links it to their roster row (Admin &rsaquo; Accounts).</p>`;
  el.querySelector("#trf").onchange = (e) => { trFilter = e.target.value; tracker(el, det, redraw); };
  el.querySelector("#old").onchange = (e) => { showOld = e.target.checked; tracker(el, det, redraw); };
  el.querySelector("#left").onchange = (e) => { trLeft = e.target.checked; tracker(el, det, redraw); };
  el.querySelectorAll("button[data-t]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await setDone(T("tasks").find((t) => t.id === b.dataset.t), b.dataset.on === "1", b.dataset.p); tracker(el, det, redraw); } catch (e) { toast(e.message, "err"); b.disabled = false; }
  }));
  el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows("Suspense tracker", [["Name", ...cols.map((t) => t.title + (t.due ? ` (${t.due})` : ""))],
    ...rows.map((x) => [label(x), ...cols.map((t) => (!aimedAt(t.audience, x.toks) ? "" : doneSet.has(t.id + "|" + x.p.id) ? "Done" : "Not done"))])], b.dataset.fmt, "Suspenses")));
}

// ---------- staff to-do ----------
function todo(el, det, redraw) {
  const PR = { high: 0, normal: 1, low: 2 };
  const all = T("tasks").filter((t) => t.detachment_id === det && t.kind === "todo");
  const list = all.filter((t) => todoAll || !isDone(t)).sort((a, b) => isDone(a) - isDone(b) || (PR[a.priority || "normal"] - PR[b.priority || "normal"]) || (a.due || "9999").localeCompare(b.due || "9999"));
  const PRI = { high: '<span class="tag bad">High priority</span>', low: '<span class="tag">Low priority</span>', normal: "" };
  const item = (t) => `<div class="tk${isDone(t) ? " done" : ""}"><label class="tk-c"><input type="checkbox" data-done="${t.id}"${isDone(t) ? " checked" : ""} aria-label="Done: ${esc(t.title)}"><span></span></label>
      <div class="tk-b"><div class="tk-t"><b>${esc(t.title)}</b> ${t.due ? dueTag(t, isDone(t)) : ""} ${PRI[t.priority || "normal"]}</div>
        ${t.body ? `<div class="tk-d">${linkify(t.body)}</div>` : ""}
        <div class="tk-m"><span class="pl-for">Owner ${audTags(t.audience)}</span>${t.link ? `<a href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">Open link</a>` : ""}${t.author_name ? `<span>${esc(t.author_name)}</span>` : ""}</div></div>
      <div class="pl-a"><button class="btn small" data-ed="${t.id}">Edit</button></div></div>`;
  const open = list.filter((t) => !isDone(t)), fin = list.filter((t) => isDone(t));
  el.innerHTML = `<div class="toolbar"><label class="check"><input type="checkbox" id="all"${todoAll ? " checked" : ""}> Show finished ones too</label><span class="sp"></span><span class="mut small">${plural(all.filter((t) => !isDone(t)).length, "open item")}</span></div>
    ${list.length ? `<div class="panel">${open.length ? `<div class="tks">${open.map(item).join("")}</div>` : `<p class="mut" style="margin:0">Nothing open.</p>`}
      ${fin.length ? `<h3 class="grp-l">Finished</h3><div class="tks">${fin.map(item).join("")}</div>` : ""}</div>`
      : `<div class="panel empty">No open staff to-dos. <button class="btn small" id="nt">New to-do</button></div>`}`;
  el.querySelector("#all").onchange = (e) => { todoAll = e.target.checked; todo(el, det, redraw); };
  el.querySelector("#nt")?.addEventListener("click", async () => { if (await postDialog(det, null, "todo")) redraw(); });
  el.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = async () => { if (await postDialog(det, T("tasks").find((t) => t.id === b.dataset.ed))) redraw(); }));
  el.querySelectorAll("[data-done]").forEach((c) => (c.onchange = async () => {
    try { await setDone(T("tasks").find((t) => t.id === c.dataset.done), c.checked); todo(el, det, redraw); } catch (e) { c.checked = !c.checked; toast(e.message, "err"); }
  }));
}

// ---------- new / edit ----------
export async function postDialog(det, t, kind = "suspense") {
  const k = t ? t.kind : kind;
  return editDialog(t ? `Edit ${KIND[k].toLowerCase()}` : "New post", `<div class="form">
      <label class="f">Type<select name="kind">${Object.entries(KIND).filter(([v]) => isStaff() || v !== "todo").map(([v, l]) => `<option value="${v}"${v === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="f">Due<input type="date" name="due" value="${t ? t.due || "" : ""}"></label>
      <label class="f" data-pri${k === "todo" ? "" : " hidden"}>Priority<select name="priority">${["high", "normal", "low"].map((p) => `<option${(t ? t.priority || "normal" : "normal") === p ? " selected" : ""}>${p}</option>`).join("")}</select></label>
      <label class="f wide">Title<input type="text" name="title" required maxlength="140" value="${esc(t ? t.title : "")}" placeholder="Turn in the Form 48 by Friday"></label>
      <label class="f wide">Details<textarea name="body" maxlength="4000" placeholder="What to do, where to turn it in">${esc(t ? t.body || "" : "")}</textarea></label>
      <label class="f wide">Link <span class="mut">(optional)</span><input type="text" name="link" maxlength="1000" value="${esc(t ? t.link || "" : "")}" placeholder="https://docs.google.com/..."></label>
    </div>${audiencePicker(det, t ? t.audience : k === "todo" ? [] : ["all"])}
    <p class="note kind-help" style="margin-top:10px"></p>`, async (f) => {
    const link = f.link.trim();
    if (link && !/^https?:\/\//i.test(link)) throw new Error("Links start with https://");
    const row = { detachment_id: det, kind: f.kind, title: f.title.trim(), body: f.body.trim() || null, link: link || null, due: f.due || null, priority: f.kind === "todo" ? f.priority : null, audience: readAud(f) };
    if (t) ok(await sb.from("tasks").update(row).eq("id", t.id));
    else ok(await sb.from("tasks").insert({ ...row, author_name: S.me.display_name }));
    stale("tasks"); await need("tasks");
    toast(t ? "Saved." : isStaff() ? `Posted to ${plural(reachOf(row.audience, det, row.kind).length, "account")}.` : "Posted.");
  }, { wide: true, okText: t ? "Save" : "Post", onOpen: (d) => {
    const reach = wireAudience(d, det, () => d.querySelector("[name=kind]").value);
    const help = { suspense: isStaff() ? "Everyone it's for gets a checkbox. Track who's done on the Suspense tracker tab." : "Everyone it's for gets a checkbox on their To-do and on Today.", announcement: "Shows on Today and To-do. If you give it a due date it comes down after that day; otherwise after three weeks on Today.", todo: "One shared item for the staff. Pick the owner below (a directorate or a person); anyone in it can check it off." };
    const sel = d.querySelector("[name=kind]");
    const upd = () => { d.querySelector("[data-pri]").hidden = sel.value !== "todo"; d.querySelector(".kind-help").textContent = help[sel.value]; reach(); };
    sel.onchange = upd; upd();
  } });
}
