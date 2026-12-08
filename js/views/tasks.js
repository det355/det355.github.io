// Tasks: suspenses each person checks off, announcements, and the staff to-do list. Every post is aimed at
// groups (everyone, GMC, a squadron, a flight, a directorate, a class, or named people).
import { sb, S, need, stale, T, ok, isStaff, defaultDet, ROLE_LABEL, audLabel } from "../lib/data.js";
import { esc, toast, today, addDays, fmtDay, by, plural } from "../lib/util.js";
import { pageHead, editDialog, confirmDialog, exportRows, exportButtons } from "../lib/ui.js";
import { KIND, tasksFor, isDone, setDone, taskLine, wireTasks, dueTag, audTags, audiencePicker, wireAudience, readAud, reachOf, accountsWithTokens, portalSetup, linkify, safeUrl } from "../lib/portal.js";
import { aimedAt } from "../lib/data.js";

let tab = "mine", showOld = false, trFilter = "", todoAll = false;

export async function render(el) {
  await need("tasks", "task_done", "det_settings", "cadets", ...(isStaff() ? ["profiles"] : []));
  if (S.missing.portal) return portalSetup(el, "Tasks");
  const det = defaultDet();
  const tabs = isStaff() ? [["mine", "For me"], ["posts", "All posts"], ["tracker", "Suspense tracker"], ["todo", "Staff to-do"]] : [["mine", "For me"], ["posts", "My posts"]];
  if (!tabs.some(([k]) => k === tab)) tab = "mine";
  el.innerHTML = pageHead("Tasks", isStaff() ? "Suspenses, announcements and the staff to-do list. Aim each one at the groups it's for; cadets see only theirs." : "Suspenses and announcements for you. Check a suspense off when it's done. You can post your own to the wing, a class, your squadron or flight.",
    `<span class="seg" role="group">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span><button class="btn primary" id="new">New post</button>`) + `<div id="tb"></div>`;
  el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(el); }));
  el.querySelector("#new")?.addEventListener("click", async () => { if (await postDialog(det, null, tab === "todo" ? "todo" : "suspense")) render(el); });
  const tb = el.querySelector("#tb");
  ({ mine, posts, tracker, todo })[tab](tb, det, () => render(el));
}

// ---------- for me ----------
function mine(el, det, redraw) {
  const all = tasksFor(det);
  const work = all.filter((t) => t.kind !== "announcement");
  const open = work.filter((t) => !isDone(t)), done = work.filter((t) => isDone(t));
  const wk = addDays(today(), 7);
  const grp = [["Overdue", open.filter((t) => t.due && t.due < today())], ["Due in the next week", open.filter((t) => t.due && t.due >= today() && t.due <= wk)],
    ["Later", open.filter((t) => t.due && t.due > wk)], ["No due date", open.filter((t) => !t.due)]].filter(([, l]) => l.length);
  const anns = all.filter((t) => t.kind === "announcement").sort(by((t) => t.created_at)).reverse();
  el.innerHTML = `<div class="split">
    <div class="panel"><h2>To do · ${open.length}</h2>
      ${grp.length ? grp.map(([h, l]) => `<div class="tk-g"><span class="lbl">${h}</span><div class="tks">${l.sort((a, b) => (a.due || "").localeCompare(b.due || "")).map((t) => taskLine(t)).join("")}</div></div>`).join("") : `<p class="mut">All caught up.</p>`}
      ${done.length ? `<details class="tk-done"><summary>Done · ${done.length}</summary><div class="tks">${done.sort(by((t) => t.due || "")).reverse().map((t) => taskLine(t)).join("")}</div></details>` : ""}</div>
    <div class="panel"><h2>Announcements</h2>${anns.length ? `<div class="tks">${anns.slice(0, 20).map((t) => taskLine(t)).join("")}</div>` : `<p class="mut">None right now.</p>`}</div></div>`;
  wireTasks(el, redraw);
}

// ---------- all posts (staff) ----------
function posts(el, det, redraw) {
  const staff = isStaff();
  const list = T("tasks").filter((t) => t.detachment_id === det && (staff || t.created_by === S.me.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  el.innerHTML = list.length ? `<div class="panel tablewrap"><table class="t"><thead><tr><th>Type</th><th>Title</th><th>Due</th><th>For</th>${staff ? `<th class="num">Done</th>` : ""}<th></th></tr></thead><tbody>
    ${list.map((t) => {
      const reach = staff ? reachOf(t.audience, det) : [], n = T("task_done").filter((d) => d.task_id === t.id && reach.some((p) => p.id === d.profile_id)).length;
      return `<tr><td><span class="tag${t.kind === "announcement" ? " away" : t.kind === "todo" ? " poc" : ""}">${KIND[t.kind]}</span></td><td><b>${esc(t.title)}</b>${t.author_name ? `<div class="mut small">${esc(t.author_name)} · ${esc(fmtDay(t.created_at.slice(0, 10)))}</div>` : ""}</td>
        <td class="nowrap">${t.due ? dueTag(t, false) : ""}</td><td>${audTags(t.audience)}</td>
        ${staff ? `<td class="num nowrap">${t.kind === "suspense" ? `${n} / ${reach.length}` : t.kind === "todo" ? (isDone(t) ? '<span class="tag good">Done</span>' : "") : ""}</td>` : ""}
        <td class="num nowrap"><button class="btn small" data-ed="${t.id}">Edit</button> <button class="btn small danger" data-del="${t.id}">Delete</button></td></tr>`;
    }).join("")}</tbody></table></div>` : `<div class="panel empty">${staff ? "Nothing posted yet." : "You haven't posted anything."} Click <b>New post</b> to send a suspense or an announcement.</div>`;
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
  const order = ["gmc", "poc", "cadre", "admin"];
  people.sort((a, b) => order.indexOf(a.p.role) - order.indexOf(b.p.role) || (a.c ? a.c.last_name : a.p.display_name).localeCompare(b.c ? b.c.last_name : b.p.display_name));
  const groups = [...new Set(accountsWithTokens(det).flatMap((x) => x.toks).filter((t) => /^(gmc|poc|cadre|as:|sq:|flt:|dir:)/.test(t)))].sort();
  const doneSet = new Set(T("task_done").map((d) => d.task_id + "|" + d.profile_id));
  const label = (x) => (x.c ? `C/${x.c.last_name}` : x.p.display_name);
  el.innerHTML = `<div class="toolbar"><select id="trf" aria-label="Show"><option value="">Everyone</option>${groups.map((g) => `<option value="${esc(g)}"${g === trFilter ? " selected" : ""}>${esc(audLabel(g))}</option>`).join("")}</select>
      <label class="check"><input type="checkbox" id="old"${showOld ? " checked" : ""}> Include suspenses due more than 3 weeks ago</label><span class="sp"></span>${cols.length ? exportButtons("tr") : ""}</div>
    ${cols.length && people.length ? `<p class="legend"><span><span class="chip a-p">&check;</span> Done</span><span><span class="chip a-u">&nbsp;</span> Past due</span><span><span class="chip a-none">&middot;</span> Not theirs</span><span class="mut">Click a box to check it off for someone (or undo it).</span></p>
    <div class="panel tablewrap"><table class="matrix tr-m"><thead><tr><th></th>${cols.map((t) => `<th class="ev" title="${esc(t.title)}">${esc(t.title.slice(0, 34))}${t.due ? ` · ${esc(fmtDay(t.due))}` : ""}</th>`).join("")}<th class="num">Done</th></tr></thead><tbody>
      ${people.map((x) => {
        let n = 0, of = 0;
        const cells = cols.map((t) => {
          if (!aimedAt(t.audience, x.toks)) return `<td><span class="chip a-none">&middot;</span></td>`;
          of++;
          const d = doneSet.has(t.id + "|" + x.p.id); if (d) n++;
          return `<td><button type="button" class="chip ${d ? "a-p" : t.due && t.due < today() ? "a-u" : "tr-open"}" data-t="${t.id}" data-p="${x.p.id}" data-on="${d ? 0 : 1}" title="${esc(label(x))}: ${esc(t.title)}">${d ? "&check;" : "&nbsp;"}</button></td>`;
        }).join("");
        return `<tr><td class="nm">${x.c ? `<a href="#/cadet/${x.c.id}">${esc(label(x))}</a>` : esc(label(x))} <span class="tag">${esc(x.c ? x.c.as_level || x.c.tier : ROLE_LABEL[x.p.role])}</span></td>${cells}<td class="num ${n < of ? "neg" : ""}"><b>${n}/${of}</b></td></tr>`;
      }).join("")}</tbody></table></div>`
    : `<div class="panel empty">${cols.length ? "No accounts in that group." : "No suspenses to track. Post one with New post."}</div>`}
    <p class="note" style="margin-top:12px">Rows are accounts. A cadet shows up here once an admin makes their account and links it to their roster row (Admin &rsaquo; Units).</p>`;
  el.querySelector("#trf").onchange = (e) => { trFilter = e.target.value; tracker(el, det, redraw); };
  el.querySelector("#old").onchange = (e) => { showOld = e.target.checked; tracker(el, det, redraw); };
  el.querySelectorAll("button[data-t]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await setDone(T("tasks").find((t) => t.id === b.dataset.t), b.dataset.on === "1", b.dataset.p); tracker(el, det, redraw); } catch (e) { toast(e.message, "err"); b.disabled = false; }
  }));
  el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows("Suspense tracker", [["Name", ...cols.map((t) => t.title + (t.due ? ` (${t.due})` : ""))],
    ...people.map((x) => [label(x), ...cols.map((t) => (!aimedAt(t.audience, x.toks) ? "" : doneSet.has(t.id + "|" + x.p.id) ? "Done" : "Not done"))])], b.dataset.fmt, "Suspenses")));
}

// ---------- staff to-do ----------
function todo(el, det, redraw) {
  const PR = { high: 0, normal: 1, low: 2 };
  const all = T("tasks").filter((t) => t.detachment_id === det && t.kind === "todo");
  const list = all.filter((t) => todoAll || !isDone(t)).sort((a, b) => isDone(a) - isDone(b) || (PR[a.priority || "normal"] - PR[b.priority || "normal"]) || (a.due || "9999").localeCompare(b.due || "9999"));
  el.innerHTML = `<div class="toolbar"><label class="check"><input type="checkbox" id="all"${todoAll ? " checked" : ""}> Show finished ones too</label><span class="sp"></span><span class="mut small">${plural(all.filter((t) => !isDone(t)).length, "open item")}</span></div>
    ${list.length ? `<div class="panel tablewrap"><table class="t todo"><thead><tr><th style="width:34px">Done</th><th>Task</th><th>Priority</th><th>Owner</th><th>Due</th><th>Notes</th><th></th></tr></thead><tbody>
      ${list.map((t) => `<tr class="${isDone(t) ? "done" : ""}"><td><input type="checkbox" data-done="${t.id}"${isDone(t) ? " checked" : ""} aria-label="Done"></td><td><b>${esc(t.title)}</b>${t.link ? ` <a class="small" href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">link</a>` : ""}</td>
        <td><span class="tag ${t.priority === "high" ? "bad" : t.priority === "low" ? "" : "warn"}">${esc(t.priority || "normal")}</span></td><td>${audTags(t.audience)}</td><td class="nowrap">${t.due ? dueTag(t, isDone(t)) : ""}</td><td class="small">${t.body ? linkify(t.body) : ""}</td>
        <td class="num"><button class="btn small" data-ed="${t.id}">Edit</button></td></tr>`).join("")}</tbody></table></div>`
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
    toast(t ? "Saved." : isStaff() ? `Posted to ${plural(reachOf(row.audience, det).length, "account")}.` : "Posted.");
  }, { wide: true, okText: t ? "Save" : "Post", onOpen: (d) => {
    wireAudience(d, det);
    const help = { suspense: isStaff() ? "Everyone it's for gets a checkbox. Track who's done on the Suspense tracker tab." : "Everyone it's for gets a checkbox on their Tasks page and This week.", announcement: "Shows on This week and Tasks. If you give it a due date it comes down after that day; otherwise after two weeks on This week.", todo: "One shared item for the staff. Pick the owner below (a directorate or a person); anyone in it can check it off." };
    const sel = d.querySelector("[name=kind]");
    const upd = () => { d.querySelector("[data-pri]").hidden = sel.value !== "todo"; d.querySelector(".kind-help").textContent = help[sel.value]; };
    sel.onchange = upd; upd();
  } });
}
