// Shared pieces for the pages every cadet sees: OPORDs, sign-ups, tasks and who a post is aimed at.
import { sb, S, T, ok, stale, need, isAdmin, isStaff, unitsFor, tokensOf, aimedAt, audLabel, myTokens } from "./data.js";
import { esc, toast, today, addDays, fmtDay, parseDay, by, AS_LEVELS, plural, DOW } from "./util.js";
import { pageHead } from "./ui.js";
import { CONFIG } from "../config.js";
import { icon } from "./icons.js";


// ---------- OPORDs ----------
// The OPORD number most of a week's master schedule lines carry.
export const opordOf = (list) => { const f = {}; list.forEach((x) => x.opord != null && (f[x.opord] = (f[x.opord] || 0) + 1)); const e = Object.entries(f).sort((a, b) => b[1] - a[1]); return e.length ? +e[0][0] : null; };
export const opordsOf = (det) => T("opords").filter((o) => o.detachment_id === det);
export const opordFor = (det, ws) => opordsOf(det).find((o) => o.week_start === ws) || null;
// "0550 - 0650", "1500-1600", "6:30 PM": when it starts, in minutes after midnight. No time sorts last.
export const startMin = (t) => {
  const s = String(t || ""), m = s.match(/(\d{1,2})(?::?(\d{2}))?\s*([ap])?/i);
  if (!m) return 1e4;
  let h = +m[1] % 24, ap = m[3];
  // "6:30-8 PM": AM or PM typed once, at the end, goes for the start too, unless that has it start after it ends ("11-1 PM").
  const end = !ap && s.match(/(\d{1,2})(?::?\d{2})?\s*([ap])\.?m?\.?\s*$/i);
  if (end) ap = h % 12 <= +end[1] % 12 ? end[2] : /p/i.test(end[2]) ? "a" : "p";
  if (ap) h = (h % 12) + (/p/i.test(ap) ? 12 : 0);
  return h * 60 + +(m[2] || 0);
};
// An OPORD's events always run in date order, then by start time.
export const byWhen = (a, b) => (a.event_date || "9999").localeCompare(b.event_date || "9999") || startMin(a.time_text) - startMin(b.time_text);
export const eventsOf = (o) => T("opord_events").filter((e) => e.opord_id === o.id).sort((a, b) => byWhen(a, b) || a.sort - b.sort);
// Attendance events are PT, LLAB or Other; an OPORD event can also be Extra Drill.
export const kindOf = (name) => (/^\s*pt\b|\bpt\s*\d/i.test(name) ? "PT" : /llab|lab\b/i.test(name) ? "LLAB" : "Other");
export const TYPES = ["PT", "LLAB", "Extra Drill", "Other"];
// Extra Drill typed before it was its own type is an "Other" event by that name.
export const typeOf = (e) => (e.kind === "Other" && /extra\s*drill/i.test(e.name || "") ? "Extra Drill" : e.kind);
// Events on a published OPORD: the attendance events its events became. Form 2s, LLAB evaluations and inspections
// are only for these. opordEventOf finds the OPORD event behind one (its SOBs, its Form 2 setup).
const oeIdx = new WeakMap();
const oeIndex = () => { const all = T("opord_events"); let m = oeIdx.get(all); if (!m) oeIdx.set(all, (m = new Map(all.filter((e) => e.event_id).map((e) => [e.event_id, e])))); return m; };
export const opordEventOf = (eventId) => oeIndex().get(eventId) || null;
// From six weeks back to a week ahead, newest first and the LLAB first on a day; keep adds one more (an older event a link names).
export function opordEvents(det, now = today(), keep = null) {
  const lo = addDays(now, -42), hi = addDays(now, 7);
  return T("events").filter((e) => e.detachment_id === det && oeIndex().has(e.id) && ((e.event_date >= lo && e.event_date <= hi) || e.id === keep))
    .sort((a, b) => b.event_date.localeCompare(a.event_date) || (a.kind === "LLAB" ? -1 : b.kind === "LLAB" ? 1 : a.name.localeCompare(b.name)));
}
// The event a page starts on: today's (an LLAB first), else the latest of the past week, else the next one coming.
export function pickEvent(evs, now = today()) {
  const first = (l) => (l.find((e) => e.kind === "LLAB") || l[0] || null);
  const e = first(evs.filter((x) => x.event_date === now)) || first(evs.filter((x) => x.event_date < now && x.event_date >= addDays(now, -7)))
    || first(evs.filter((x) => x.event_date > now).reverse());
  return e ? e.id : "";
}
export const PMT = { m: "Mandatory PMT", v: "Voluntary PMT", n: "Non-PMT" };
export const pmtOf = (e) => (e.mandatory ? "m" : (e.details || {}).nonpmt ? "n" : "v");

// References typed one per line: "title | link", "title https://...", or just a title.
export const parseRef = (l) => {
  const i = l.lastIndexOf("|"), m = l.match(/https?:\/\/\S+$/);
  return i >= 0 ? { title: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } : m ? { title: l.slice(0, m.index).trim(), url: m[0] } : { title: l, url: "" };
};
export const refsOf = (t) => String(t || "").split(/\n/).map((l) => l.trim()).filter(Boolean).map(parseRef);
export const refLink = (x) => (/^https?:\/\//i.test(x.url || "") ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a>` : esc(x.title || x.url));
// Weather as typed, with the unit added to a bare number: 68 -> 68°, 0.05 -> 0.05 in, 11-15 -> 11-15 mph.
const UNIT = { hi: "°", lo: "°", precip: " in", wind: " mph" };
export const wxVal = (k, v) => { const s = String(v || "").trim(); return s && UNIT[k] && /^[\d.\s\-–]+$/.test(s) ? s + UNIT[k] : s; };
const wxLine = (d) => [d.wx, d.hi && `High ${wxVal("hi", d.hi)}`, d.lo && `Low ${wxVal("lo", d.lo)}`, d.precip && `Precip ${wxVal("precip", d.precip)}`,
  d.wind && `Winds ${wxVal("wind", d.wind)}`, d.sunrise && `Sunrise ${d.sunrise}`, d.sunset && `Sunset ${d.sunset}`].filter(Boolean).join(" · ");
// An event's details as [label, html] for the cards on the Calendar and in the staff meeting.
export function opExtras(e) {
  const d = e.details || {};
  const sob = d.sob || [d.sob_gmc && `GMC ${d.sob_gmc}`, d.sob_poc && `POC ${d.sob_poc}`].filter(Boolean).join("; ");
  return [["Background", d.background && linkify(d.background)],
    ["Address", e.address && `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.address)}" target="_blank" rel="noopener">${esc(e.address)}</a>`],
    ["References / CONOP", refsOf(d.refs).map(refLink).join("<br>")], ["SOB", esc(sob)], ["Conducted", esc(d.conducted || "")], ["Weather", esc(wxLine(d))],
    ["Impact plan", d.impact && linkify(d.impact)], ["Admin", d.admin && linkify(d.admin)], ["Point of contact", d.contact && linkify(d.contact)]].filter(([, v]) => v);
}

// Spots taken per event (everyone), and whether I'm in. Names are staff-only and come from the signups table.
// A failed load comes back empty but marked with SU_FAILED, so a sign-up box says so instead of showing 0.
export const SU_FAILED = Symbol("sign-up counts failed");
export async function signupCounts(opordId) {
  const r = await sb.rpc("signup_counts", { p_opord: opordId });
  if (!r.error) return Object.fromEntries(r.data.map((x) => [x.opord_event_id, x]));
  if (r.error.code === "PGRST202" || r.error.code === "42883") return {};
  console.warn("signup_counts", r.error);
  toast("Couldn't load sign-up counts.", "err");
  return { [SU_FAILED]: true };
}
// The sign-up line when the counts didn't load: who's in (me included) is unknown, so offer a retry instead.
export const suFailed = (counts, e) => !!counts[SU_FAILED] && !counts[e.id];
const SU_RETRY = `<button type="button" class="btn small" data-su-retry>Try again</button>`;
export async function toggleSignup(evId, on) {
  if (on) ok(await sb.from("signups").insert({ opord_event_id: evId }));
  else ok(await sb.from("signups").delete().eq("opord_event_id", evId).eq("profile_id", S.me.id));
  stale("signups");
}
// The sign-up control on an event card. counts: from signupCounts().
export function signupBox(e, counts) {
  if (!e.signup) return "";
  if (suFailed(counts, e)) return `<div class="su"><span class="su-n">Sign-ups didn't load</span>${SU_RETRY}</div>`;
  const c = counts[e.id] || { n: 0, mine: false };
  const full = e.signup_cap && c.n >= e.signup_cap && !c.mine;
  const left = e.signup_cap ? Math.max(0, e.signup_cap - c.n) : null;
  return `<div class="su${c.mine ? " in" : ""}"><span class="su-n"><b>${c.n}</b>${e.signup_cap ? ` / ${e.signup_cap}` : ""} signed up${left != null && !c.mine ? ` · ${left ? plural(left, "spot") + " left" : "full"}` : ""}</span>
    ${c.mine ? `<span class="su-me">You're signed up</span>` : ""}
    <button type="button" class="btn small${c.mine ? "" : " primary"}" data-su="${e.id}" data-on="${c.mine ? 0 : 1}"${full ? " disabled" : ""}>${c.mine ? "Cancel" : full ? "Full" : "Sign up"}</button></div>`;
}
export function wireSignups(root, redraw) {
  root.querySelectorAll("[data-su-retry]").forEach((b) => (b.onclick = () => { b.disabled = true; redraw(); }));
  root.querySelectorAll("[data-su]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await toggleSignup(b.dataset.su, b.dataset.on === "1"); toast(b.dataset.on === "1" ? "You're signed up." : "Sign-up cancelled."); await redraw(); }
    catch (e) { toast(e.message, "err"); b.disabled = false; }
  }));
}

// ---------- tasks ----------
export const KIND = { suspense: "Suspense", announcement: "Announcement", todo: "Staff to-do" };
// A staff to-do is for staff only, whatever groups it's aimed at ("Everyone" takes in cadets too).
export const tasksFor = (det, toks = myTokens()) => T("tasks").filter((t) => t.detachment_id === det && (t.kind !== "todo" || isStaff()) && aimedAt(t.audience, toks));
// A suspense is done per person; a staff to-do is done once, by anyone. (Looked up in sets, kept until the list changes.)
const doneMemo = new WeakMap();
const doneSets = () => {
  const a = T("task_done");
  let m = doneMemo.get(a);
  if (!m || m.n !== a.length) doneMemo.set(a, (m = { n: a.length, any: new Set(a.map((d) => d.task_id)), by: new Set(a.map((d) => d.task_id + "|" + d.profile_id)) }));
  return m;
};
export const isDone = (t, pid = S.me.id) => (t.kind === "todo" ? doneSets().any.has(t.id) : doneSets().by.has(t.id + "|" + pid));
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
// Plain text with line breaks, and bare web links made clickable. Links are found in the text as typed, then
// escaped, so a quote or & next to one stays out of it.
export const linkify = (t) => {
  const s = String(t ?? "");
  let out = "", i = 0;
  for (const m of s.matchAll(/https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g)) {
    out += esc(s.slice(i, m.index)) + `<a href="${esc(m[0])}" target="_blank" rel="noopener">${esc(m[0])}</a>`;
    i = m.index + m[0].length;
  }
  return (out + esc(s.slice(i))).replace(/\n/g, "<br>");
};

// ---------- who a post is aimed at ----------
export const audTags = (aud) => (aud && aud.length ? aud : ["all"]).map((t) => `<span class="tag aud-t">${esc(audLabel(t))}</span>`).join(" ");
const accounts = (det) => T("profiles").filter((p) => p.active && p.role !== "pending" && (p.all_detachments || p.detachment_id === det || p.detachment_id == null));
const cadetOf = (p) => (p.cadet_id ? T("cadets").find((c) => c.id === p.cadet_id) : null);
const STAFF_ROLES = new Set(["poc", "cadre", "admin"]);
export const reachOf = (aud, det, kind) => accounts(det).filter((p) => (kind !== "todo" || STAFF_ROLES.has(p.role)) && aimedAt(aud, tokensOf(p, cadetOf(p))));
export const accountsWithTokens = (det) => accounts(det).map((p) => { const c = cadetOf(p); return { p, c, toks: tokensOf(p, c) }; });

export function audiencePicker(det, cur = ["all"]) {
  const u = unitsFor(det);
  const box = (tok, label) => `<label class="aud"><input type="checkbox" name="aud" value="${esc(tok)}"${cur.includes(tok) ? " checked" : ""}><span>${esc(label)}</span></label>`;
  const row = (title, list) => (list.length ? `<div class="aud-row"><span class="lbl">${title}</span><div>${list.join("")}</div></div>` : "");
  // Cadets can't read the roster or account list, so they get the standard classes and no "specific people".
  const levels = isStaff() ? AS_LEVELS.filter((a) => T("cadets").some((c) => c.detachment_id === det && c.as_level === a && c.status === "active")) : ["AS100", "AS200", "AS300", "AS400"];
  const people = isStaff() ? accounts(det).sort(by((p) => p.display_name)) : [];
  // Groups the post is already aimed at that aren't offered any more (a flight renamed on the org chart) stay
  // ticked, so saving an edit doesn't drop them without anyone seeing.
  const shown = new Set(["all", "gmc", "poc", "cadre", ...levels.map((a) => "as:" + a), ...u.flights.map((x) => "flt:" + x), ...u.directorates.map((x) => "dir:" + x), ...people.map((p) => "user:" + p.id)]);
  const extra = cur.filter((t) => !shown.has(t));
  return `<div class="audp"><span class="lbl">Who it's for</span>
    ${row("Everyone", [box("all", "Everyone"), box("gmc", "GMC"), box("poc", "POC"), box("cadre", "Cadre")])}
    ${row("Class", levels.map((a) => box("as:" + a, a)))}
    ${row("Flight", u.flights.map((x) => box("flt:" + x, x)))}
    ${row("Directorate", u.directorates.map((x) => box("dir:" + x, x)))}
    ${people.length ? `<details${cur.some((t) => t.startsWith("user:")) ? " open" : ""}><summary>Specific people</summary><div class="aud-people">${people.map((p) => box("user:" + p.id, p.display_name)).join("")}</div></details>` : ""}
    ${row("Also", extra.map((t) => box(t, audLabel(t))))}
    ${!u.flights.length && !u.directorates.length && isAdmin() ? `<p class="note" style="margin:6px 0 0">Flights and directorates come from the <a href="#/org">org chart</a>.</p>` : ""}
    <p class="reach mut small" data-reach></p></div>`;
}
// Keeps the "reaches N accounts" line under the picker current. Call from editDialog's onOpen; call the function
// it returns when something else changes the count (a post's type: a staff to-do reaches staff only).
export function wireAudience(d, det, kind = () => "") {
  const upd = () => {
    const aud = [...d.querySelectorAll("input[name=aud]:checked")].map((x) => x.value);
    const all = d.querySelector('input[name=aud][value="all"]');
    d.querySelectorAll("input[name=aud]").forEach((x) => { if (x !== all) x.closest("label").classList.toggle("dim", all.checked); });
    const n = isStaff() ? reachOf(aud.includes("all") ? ["all"] : aud, det, kind()).length : null;
    d.querySelector("[data-reach]").textContent = !aud.length ? "Pick at least one group." : n == null ? "" : `Reaches ${plural(n, "account")} right now.`;
  };
  d.querySelectorAll("input[name=aud]").forEach((x) => x.addEventListener("change", upd));
  upd();
  return upd;
}
export const readAud = (f) => {
  const a = [].concat(f.aud || []).filter(Boolean);
  if (!a.length) throw new Error("Pick who it's for.");
  return a.includes("all") ? ["all"] : a;
};

// ---------- before a one-time SQL update runs ----------
// Admins get the SQL and a link to the editor; everyone else, a note that an admin needs to open the page.
const PORTAL = { file: "20261208010000_portal.sql", heading: "Turn on cadet accounts, OPORDs, tasks and sign-ups", what: "", tables: ["opords", "opord_events", "tasks", "task_done", "resources", "flight_roles", "signups", "flights"] };
export async function portalSetup(el, title, { file, heading, what, tables } = PORTAL) {
  const ref = new URL(CONFIG.SUPABASE_URL).hostname.split(".")[0];
  let sql = "";
  if (isAdmin()) try { sql = await (await fetch(`./supabase/migrations/${file}`, { cache: "no-store" })).text(); } catch { sql = ""; }
  el.innerHTML = pageHead(title, "One-time setup needed.") + (isAdmin()
    ? `<div class="panel"><h2>${esc(heading)}</h2><ol class="steps">
        <li>Open the <a href="https://supabase.com/dashboard/project/${esc(ref)}/sql/new" target="_blank" rel="noopener">Supabase SQL Editor</a> (signed in to the Det 355 project).</li>
        <li><button class="btn small" id="copy">Copy the SQL</button>, paste it into the editor and click <b>Run</b>.${esc(what)} It's safe to run twice.</li>
        <li><button class="btn small primary" id="again">Check again</button></li></ol>
        <pre class="sql">${esc(sql || `Couldn't load the SQL file. It's in the repository at supabase/migrations/${file}.`)}</pre></div>`
    : `<div class="panel empty">This page isn't set up yet. An admin needs to open it once to finish.</div>`);
  el.querySelector("#copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(sql); toast("SQL copied."); } catch { toast("Copy didn't work. Select the SQL below and copy it.", "err"); } });
  el.querySelector("#again")?.addEventListener("click", async () => { stale(...tables); await need(tables[0]); window.dispatchEvent(new HashChangeEvent("hashchange")); });
}
