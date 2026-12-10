// Shared pieces for the pages every cadet sees: OPORDs, sign-ups, tasks and who a post is aimed at.
import { sb, S, T, ok, stale, need, isAdmin, isStaff, unitsFor, tokensOf, aimedAt, audLabel, myTokens } from "./data.js";
import { esc, toast, today, fmtDay, parseDay, by, AS_LEVELS, plural } from "./util.js";
import { pageHead } from "./ui.js";
import { CONFIG } from "../config.js";
import { icon } from "./icons.js";

export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------- OPORDs ----------
// The OPORD number most of a week's master schedule lines carry.
export const opordOf = (list) => { const f = {}; list.forEach((x) => x.opord != null && (f[x.opord] = (f[x.opord] || 0) + 1)); const e = Object.entries(f).sort((a, b) => b[1] - a[1]); return e.length ? +e[0][0] : null; };
export const opordsOf = (det) => T("opords").filter((o) => o.detachment_id === det);
export const opordFor = (det, ws) => opordsOf(det).find((o) => o.week_start === ws) || null;
export const eventsOf = (o) => T("opord_events").filter((e) => e.opord_id === o.id)
  .sort((a, b) => (a.event_date || "9999").localeCompare(b.event_date || "9999") || a.sort - b.sort);
export const kindOf = (name) => (/^\s*pt\b|\bpt\s*\d/i.test(name) ? "PT" : /llab|lab\b/i.test(name) ? "LLAB" : "Other");

// Spots taken per event (everyone), and whether I'm in. Names are staff-only and come from the signups table.
export async function signupCounts(opordId) {
  const r = await sb.rpc("signup_counts", { p_opord: opordId });
  return r.error ? {} : Object.fromEntries(r.data.map((x) => [x.opord_event_id, x]));
}
export async function toggleSignup(evId, on) {
  if (on) ok(await sb.from("signups").insert({ opord_event_id: evId }));
  else ok(await sb.from("signups").delete().eq("opord_event_id", evId).eq("profile_id", S.me.id));
  stale("signups");
}
// The sign-up control on an event card. counts: from signupCounts().
export function signupBox(e, counts) {
  if (!e.signup) return "";
  const c = counts[e.id] || { n: 0, mine: false };
  const full = e.signup_cap && c.n >= e.signup_cap && !c.mine;
  const left = e.signup_cap ? Math.max(0, e.signup_cap - c.n) : null;
  return `<div class="su${c.mine ? " in" : ""}"><span class="su-n"><b>${c.n}</b>${e.signup_cap ? ` / ${e.signup_cap}` : ""} signed up${left != null && !c.mine ? ` · ${left ? plural(left, "spot") + " left" : "full"}` : ""}</span>
    ${c.mine ? `<span class="su-me">You're signed up</span>` : ""}
    <button type="button" class="btn small${c.mine ? "" : " primary"}" data-su="${e.id}" data-on="${c.mine ? 0 : 1}"${full ? " disabled" : ""}>${c.mine ? "Cancel" : full ? "Full" : "Sign up"}</button></div>`;
}
export function wireSignups(root, redraw) {
  root.querySelectorAll("[data-su]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await toggleSignup(b.dataset.su, b.dataset.on === "1"); toast(b.dataset.on === "1" ? "You're signed up." : "Sign-up cancelled."); await redraw(); }
    catch (e) { toast(e.message, "err"); b.disabled = false; }
  }));
}

// ---------- tasks ----------
export const KIND = { suspense: "Suspense", announcement: "Announcement", todo: "Staff to-do" };
export const tasksFor = (det, toks = myTokens()) => T("tasks").filter((t) => t.detachment_id === det && aimedAt(t.audience, toks));
// A suspense is done per person; a staff to-do is done once, by anyone.
export const isDone = (t, pid = S.me.id) => T("task_done").some((d) => d.task_id === t.id && (t.kind === "todo" || d.profile_id === pid));
export async function setDone(t, on, pid = S.me.id) {
  if (on) {
    ok(await sb.from("task_done").upsert({ task_id: t.id, profile_id: pid }, { onConflict: "task_id,profile_id", ignoreDuplicates: true }));
    if (!T("task_done").some((d) => d.task_id === t.id && d.profile_id === pid)) S.t.task_done.push({ task_id: t.id, profile_id: pid, done_at: new Date().toISOString() });
  } else {
    let q = sb.from("task_done").delete().eq("task_id", t.id);
    if (t.kind !== "todo") q = q.eq("profile_id", pid);
    ok(await q);
    S.t.task_done = T("task_done").filter((d) => !(d.task_id === t.id && (t.kind === "todo" || d.profile_id === pid)));
  }
}
export const daysTo = (d) => Math.round((parseDay(d) - parseDay(today())) / 864e5);
export function dueTag(t, done) {
  if (!t.due) return "";
  const d = daysTo(t.due);
  if (done) return `<span class="tag">Due ${esc(fmtDay(t.due))}</span>`;
  const txt = d === 0 ? "Due today" : d === 1 ? "Due tomorrow" : d < 0 ? `${plural(-d, "day")} late` : d < 7 ? `Due ${DOW[parseDay(t.due).getDay()]} ${fmtDay(t.due)}` : `Due ${fmtDay(t.due)}`;
  return `<span class="tag ${d < 0 ? "bad" : d <= 2 ? "warn" : ""}">${esc(txt)}</span>`;
}
// One checkable line. data-done toggles it.
export function taskLine(t, { tags = false, staff = false } = {}) {
  const done = isDone(t);
  const ann = t.kind === "announcement";
  return `<div class="tk${done ? " done" : ""}${ann ? " ann" : ""}" data-task="${t.id}">
    ${ann ? `<span class="tk-i" aria-hidden="true">${icon("megaphone")}</span>` : `<label class="tk-c"><input type="checkbox" data-done="${t.id}"${done ? " checked" : ""} aria-label="Done: ${esc(t.title)}"><span></span></label>`}
    <div class="tk-b"><div class="tk-t"><b>${esc(t.title)}</b> ${dueTag(t, done)}${t.kind === "todo" && t.priority === "high" ? ` <span class="tag bad">High</span>` : ""}</div>
      ${t.body ? `<div class="tk-d">${linkify(t.body)}</div>` : ""}
      <div class="tk-m">${t.link ? `<a href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener">Open link</a>` : ""}${t.author_name ? `<span>${esc(t.author_name)}</span>` : ""}${tags ? audTags(t.audience) : ""}</div></div>
    ${staff ? `<div class="tk-a"><button class="btn small" data-edit="${t.id}">Edit</button></div>` : ""}</div>`;
}
export function wireTasks(root, redraw) {
  root.querySelectorAll("[data-done]").forEach((c) => (c.onchange = async () => {
    const t = T("tasks").find((x) => x.id === c.dataset.done);
    c.disabled = true;
    try { await setDone(t, c.checked); c.closest(".tk").classList.toggle("done", c.checked); document.dispatchEvent(new Event("jobs-changed")); if (redraw) redraw(); }
    catch (e) { c.checked = !c.checked; toast(e.message, "err"); }
    finally { c.disabled = false; }
  }));
}
export const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "#");
// Plain text with line breaks, and bare web links made clickable.
export const linkify = (t) => esc(t).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`).replace(/\n/g, "<br>");

// ---------- who a post is aimed at ----------
export const audTags = (aud) => (aud && aud.length ? aud : ["all"]).map((t) => `<span class="tag aud-t">${esc(audLabel(t))}</span>`).join(" ");
const accounts = (det) => T("profiles").filter((p) => p.active && p.role !== "pending" && (p.all_detachments || p.detachment_id === det || p.detachment_id == null));
const cadetOf = (p) => (p.cadet_id ? T("cadets").find((c) => c.id === p.cadet_id) : null);
export const reachOf = (aud, det) => accounts(det).filter((p) => aimedAt(aud, tokensOf(p, cadetOf(p))));
export const accountsWithTokens = (det) => accounts(det).map((p) => ({ p, c: cadetOf(p), toks: tokensOf(p, cadetOf(p)) }));

export function audiencePicker(det, cur = ["all"]) {
  const u = unitsFor(det);
  const box = (tok, label) => `<label class="aud"><input type="checkbox" name="aud" value="${esc(tok)}"${cur.includes(tok) ? " checked" : ""}><span>${esc(label)}</span></label>`;
  const row = (title, list) => (list.length ? `<div class="aud-row"><span class="lbl">${title}</span><div>${list.join("")}</div></div>` : "");
  // Cadets can't read the roster or account list, so they get the standard classes and no "specific people".
  const levels = isStaff() ? AS_LEVELS.filter((a) => T("cadets").some((c) => c.detachment_id === det && c.as_level === a && c.status === "active")) : ["AS100", "AS200", "AS300", "AS400"];
  const people = isStaff() ? accounts(det).sort(by((p) => p.display_name)) : [];
  return `<div class="audp"><span class="lbl">Who it's for</span>
    ${row("Everyone", [box("all", "Everyone"), box("gmc", "GMC"), box("poc", "POC"), box("cadre", "Cadre")])}
    ${row("Class", levels.map((a) => box("as:" + a, a)))}
    ${row("Squadron", u.squadrons.map((x) => box("sq:" + x, x)))}
    ${row("Flight", u.flights.map((x) => box("flt:" + x, x)))}
    ${row("Directorate", u.directorates.map((x) => box("dir:" + x, x)))}
    ${people.length ? `<details${cur.some((t) => t.startsWith("user:")) ? " open" : ""}><summary>Specific people</summary><div class="aud-people">${people.map((p) => box("user:" + p.id, p.display_name)).join("")}</div></details>` : ""}
    ${!u.squadrons.length && !u.directorates.length && isAdmin() ? `<p class="note" style="margin:6px 0 0">Squadrons, flights and directorates come from Admin &rsaquo; Units.</p>` : ""}
    <p class="reach mut small" data-reach></p></div>`;
}
// Keeps the "reaches N accounts" line under the picker current. Call from editDialog's onOpen.
export function wireAudience(d, det) {
  const upd = () => {
    const aud = [...d.querySelectorAll("input[name=aud]:checked")].map((x) => x.value);
    const all = d.querySelector('input[name=aud][value="all"]');
    d.querySelectorAll("input[name=aud]").forEach((x) => { if (x !== all) x.closest("label").classList.toggle("dim", all.checked); });
    const n = isStaff() ? reachOf(aud.includes("all") ? ["all"] : aud, det).length : null;
    d.querySelector("[data-reach]").textContent = !aud.length ? "Pick at least one group." : n == null ? "" : `Reaches ${plural(n, "account")} right now.`;
  };
  d.querySelectorAll("input[name=aud]").forEach((x) => x.addEventListener("change", upd));
  upd();
}
export const readAud = (f) => {
  const a = [].concat(f.aud || []).filter(Boolean);
  if (!a.length) throw new Error("Pick who it's for.");
  return a.includes("all") ? ["all"] : a;
};

// ---------- before the SQL update runs ----------
export async function portalSetup(el, title) {
  const ref = new URL(CONFIG.SUPABASE_URL).hostname.split(".")[0];
  let sql = "";
  if (isAdmin()) try { sql = await (await fetch("./supabase/migrations/20261208010000_portal.sql", { cache: "no-store" })).text(); } catch { sql = ""; }
  el.innerHTML = pageHead(title, "One-time setup needed.") + (isAdmin()
    ? `<div class="panel"><h2>Turn on cadet accounts, OPORDs, tasks and sign-ups</h2><ol class="steps">
        <li>Open the <a href="https://supabase.com/dashboard/project/${esc(ref)}/sql/new" target="_blank" rel="noopener">Supabase SQL Editor</a> (signed in to the Det 355 project).</li>
        <li><button class="btn small" id="copy">Copy the SQL</button>, paste it into the editor and click <b>Run</b>. It's safe to run twice.</li>
        <li><button class="btn small primary" id="again">Check again</button></li></ol>
        <pre class="sql">${esc(sql || "Couldn't load the SQL file. It's in the repository at supabase/migrations/20261208010000_portal.sql.")}</pre></div>`
    : `<div class="panel empty">This page isn't set up yet. An admin needs to open it once to finish.</div>`);
  el.querySelector("#copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(sql); toast("SQL copied."); } catch { toast("Copy didn't work. Select the SQL below and copy it.", "err"); } });
  el.querySelector("#again")?.addEventListener("click", async () => { stale("opords", "opord_events", "tasks", "task_done", "resources", "flight_roles", "signups", "flights"); await need("opords"); window.dispatchEvent(new HashChangeEvent("hashchange")); });
}
