// OPORDs: A3 types the week's order here. Publishing shows it on Today and This week, opens sign-ups and makes the
// attendance events. The document view prints (or saves as PDF) in the detachment's OPORD layout.
import { sb, S, need, stale, T, ok, isStaff, isCadre, defaultDet } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, parseDay, by, plural, listAnd, DOW } from "../lib/util.js";
import { pageHead, confirmDialog, menu, mi } from "../lib/ui.js";
import { opordsOf, opordFor, opordOf, eventsOf, kindOf, signupCounts, signupBox, wireSignups, linkify, safeUrl, portalSetup } from "../lib/portal.js";
import { icon } from "../lib/icons.js";

const LONG_MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const LONG_DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const longDay = (d) => { const x = parseDay(d); return `${x.getDate()} ${LONG_MON[x.getMonth()]} ${x.getFullYear()}`; };
const dayLine = (d) => { const x = parseDay(d); return `${LONG_DOW[x.getDay()]}, ${x.getDate()} ${LONG_MON[x.getMonth()]}`; };

export async function render(el, r) {
  await need("opords", "opord_events", ...(isStaff() ? ["schedule_items"] : []));
  if (S.missing.portal) return portalSetup(el, "OPORD");
  const [a, b] = r.args;
  if (a === "new" && isStaff()) return editor(el, null, r.query.get("week"));
  const o = a && T("opords").find((x) => x.id === a);
  if (a && !o) { el.innerHTML = `<div class="panel empty" style="margin-top:30px">That OPORD isn't there (or isn't published yet). <a href="#/opord">All OPORDs</a></div>`; return; }
  if (o && b === "edit" && isStaff()) return editor(el, o);
  if (o) return docView(el, o);
  return list(el);
}

// ---------- list ----------
function list(el) {
  const det = defaultDet();
  const os = opordsOf(det).sort(by((o) => o.week_start)).reverse();
  const now = weekStart(today());
  const next = [now, addDays(now, 7), addDays(now, 14)].find((w) => !opordFor(det, w));
  const nEv = {}; T("opord_events").forEach((e) => (nEv[e.opord_id] = (nEv[e.opord_id] || 0) + 1));
  el.innerHTML = pageHead("OPORDs", isStaff() ? "Write the week's OPORD, publish it, print it." : "The detachment's operations orders, newest first.",
    `<a class="btn" href="#/calendar">${icon("back")}Calendar</a>${isStaff() && next ? `<a class="btn primary" href="#/opord/new?week=${next}">Write the OPORD for ${esc(fmtDay(next))}</a>` : ""}`,
    isStaff() ? "<p>A draft is only visible to staff. Publishing puts it in everyone's Calendar as that week's brief, opens sign-ups, and adds its mandatory events to attendance (voluntary ones don't count). Print turns it into the OPORD document.</p>" : "") +
    (os.length ? `<div class="panel tablewrap"><table class="t"><thead><tr><th>OPORD</th><th>Week</th><th>Title</th><th class="num">Events</th><th></th></tr></thead><tbody>
      ${os.map((o) => { const n = nEv[o.id] || 0; return `<tr data-href="#/opord/${o.id}" tabindex="0"><td class="rk" style="text-align:left">${o.number}</td><td class="nowrap">${esc(fmtDay(o.week_start))} to ${esc(fmtDay(addDays(o.week_start, 6)))}${o.week_start === now ? ' <span class="tag good">this week</span>' : ""}</td><td>${esc(o.title || "")}</td><td class="num">${n}</td><td class="num">${o.published ? `<span class="tag good">Published</span>` : `<span class="tag warn">Draft</span>`}</td></tr>`; }).join("")}
      </tbody></table></div>`
      : `<div class="panel empty">${isStaff() ? `No OPORDs yet.${next ? ` <a href="#/opord/new?week=${next}">Write this week's</a>: it starts from the master schedule.` : ""}` : "No OPORDs published yet. This week's events are on the <a href=\"#/calendar\">Calendar</a>."}</div>`);
}

// ---------- the document ----------
function docHTML(o, evs) {
  const d = S.dets.find((x) => x.id === o.detachment_id);
  const refs = (o.refs || []).filter((x) => x && (x.title || x.url));
  const sec = (e, i) => {
    const x = e.details || {};
    return `<section class="d-ev"><h3><span>${i + 1}</span>${esc(e.name || "Untitled event")}</h3>
      <ol class="d-p">
        <li><b>Mission.</b> ${esc(e.name || "")}
          <ol type="a">
            <li><b>Background:</b> ${e.mandatory ? "Mandatory PMT" : "Voluntary PMT"}.${x.background ? " " + linkify(x.background) : ""}</li>
            <li><b>Date/Time:</b> ${e.event_date ? esc(dayLine(e.event_date)) : "TBD"}${e.time_text ? `, ${esc(e.time_text)}` : ""}</li>
            <li><b>UOD:</b> ${esc(e.uod || "TBD")}</li>
            <li><b>Location:</b> ${esc(e.location || "TBD")}${e.address ? `, ${esc(e.address)}` : ""}</li>
            ${x.refs ? `<li><b>References/CONOP:</b> ${linkify(x.refs)}</li>` : ""}
            ${x.sob ? `<li><b>SOB:</b> ${linkify(x.sob)}</li>` : ""}
            ${e.signup ? `<li><b>Sign-ups:</b> on Tiger HQ${e.signup_cap ? `, ${plural(e.signup_cap, "spot")}` : ""}.</li>` : ""}
          </ol></li>
        <li><b>Admin.</b> ${x.admin ? linkify(x.admin) : "N/A"}</li>
        <li><b>Point of Contact.</b> ${x.contact ? linkify(x.contact) : "N/A"}</li>
      </ol></section>`;
  };
  return `<article class="doc">
    <header class="d-h"><div class="d-u">Air Force ROTC Detachment ${esc(d ? d.code : "")}</div>
      <h1>Operations Order ${o.number} <span>(OPORD)</span></h1>
      <div class="d-w">${esc(longDay(o.week_start))} &ndash; ${esc(longDay(addDays(o.week_start, 6)))}</div>
      ${o.title ? `<div class="d-t">${esc(o.title)}</div>` : ""}</header>
    <section><h2 class="d-s">Operations Overview</h2>
      <table class="d-tb"><thead><tr><th>Date</th><th>Time</th><th>Event</th><th>Location</th><th>UOD</th></tr></thead><tbody>
      ${evs.map((e) => `<tr><td class="nowrap">${e.event_date ? `${DOW[parseDay(e.event_date).getDay()]} ${esc(fmtDay(e.event_date))}` : "TBD"}</td><td>${esc(e.time_text || "")}</td><td><b>${esc(e.name)}</b><small>${e.mandatory ? "Mandatory PMT" : "Voluntary PMT"}</small></td><td>${esc(e.location || "")}</td><td>${esc(e.uod || "")}</td></tr>`).join("") || `<tr><td colspan="5">No events.</td></tr>`}
      </tbody></table></section>
    ${refs.length ? `<section><h2 class="d-s">References</h2><ol class="d-refs">${refs.map((x) => `<li>${x.url ? `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a>` : esc(x.title)}</li>`).join("")}</ol></section>` : ""}
    ${o.quote ? `<blockquote class="d-q">&ldquo;${esc(o.quote)}&rdquo;${o.quote_by ? `<cite>${esc(o.quote_by)}</cite>` : ""}</blockquote>` : ""}
    ${o.notes ? `<section><h2 class="d-s">Notes</h2><p>${linkify(o.notes)}</p></section>` : ""}
    ${evs.map(sec).join("")}
    <section class="d-ap"><h2 class="d-s">Cadre only</h2><table class="d-tb"><thead><tr><th></th><th>Approve</th><th>Disapprove</th><th>Initials</th><th>Date</th></tr></thead>
      <tbody><tr><td><b>CW/CC</b></td><td></td><td></td><td></td><td></td></tr><tr><td><b>OFC</b></td><td></td><td></td><td></td><td></td></tr></tbody></table></section>
  </article>`;
}

async function docView(el, o) {
  const evs = eventsOf(o);
  const counts = await signupCounts(o.id);
  const sus = evs.filter((e) => e.signup);
  const signed = isStaff() && sus.length ? ok(await sb.from("signups").select("*").in("opord_event_id", sus.map((e) => e.id))).sort(by((s) => s.created_at)) : [];
  const names = (e) => signed.filter((s) => s.opord_event_id === e.id);
  el.innerHTML = `<div class="toolbar no-print" style="padding-top:22px"><a class="btn" href="#/opord">${icon("back")}All OPORDs</a><span class="sp"></span>
      ${isStaff() ? `${o.published ? `<span class="tag good">Published${o.published_at ? " " + esc(fmtDay(o.published_at)) : ""}</span>` : `<span class="tag warn">Draft: only staff see it</span>`}
        ${menu("More", (o.published ? mi('id="unpub"', "Unpublish (back to a draft)") : "") + mi('id="del"', "Delete this OPORD", { danger: true }))}
        <a class="btn" href="#/opord/${o.id}/edit">Edit</a>${o.published ? "" : `<button class="btn primary" id="pub">Publish</button>`}` : ""}
      <button class="btn${!isStaff() || o.published ? " primary" : ""}" id="print">Print or save as PDF</button></div>
    ${sus.length ? `<div class="panel no-print su-panel"><h2>Sign-ups</h2>${sus.map((e) => `<div class="su-ev"><div><b>${esc(e.name)}</b> <span class="mut small">${e.event_date ? esc(dayLine(e.event_date)) : ""}${e.time_text ? " · " + esc(e.time_text) : ""}</span></div>${o.published ? signupBox(e, counts) : `<span class="mut small">Opens when the OPORD is published.</span>`}
      ${isStaff() && names(e).length ? `<p class="small su-names">${names(e).map((s) => esc(s.name)).join(", ")}</p>` : ""}</div>`).join("")}</div>` : ""}
    ${docHTML(o, evs)}`;
  wireSignups(el, () => docView(el, o));
  el.querySelector("#print").onclick = () => window.print();
  el.querySelector("#pub")?.addEventListener("click", async (ev) => {
    ev.target.disabled = true;
    try { const r = await publish(o); toast(`OPORD ${o.number} published. ${r.made ? `${plural(r.made, "attendance event")} added.` : "Attendance events are up to date."}`); await need("opords", "opord_events", "events"); docView(el, T("opords").find((x) => x.id === o.id)); }
    catch (e) { toast(e.message, "err"); ev.target.disabled = false; }
  });
  el.querySelector("#unpub")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Unpublish OPORD ${o.number}?`, "Cadets stop seeing it and its sign-ups. Attendance events it made stay, with any marks.", "Unpublish"))) return;
    try { ok(await sb.from("opords").update({ published: false }).eq("id", o.id)); stale("opords"); await need("opords"); docView(el, T("opords").find((x) => x.id === o.id)); } catch (e) { toast(e.message, "err"); }
  });
  el.querySelector("#del")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Delete OPORD ${o.number}?`, "The OPORD and its sign-ups are deleted. Attendance events it made stay."))) return;
    try { ok(await sb.from("opords").delete().eq("id", o.id)); stale("opords", "opord_events"); toast("Deleted."); location.hash = "#/opord"; } catch (e) { toast(e.message, "err"); }
  });
}

// Publishing: every dated event becomes an attendance event (or is matched to one already there). Mandatory
// events count toward attendance percentages; voluntary ones (Extra Drill) are recorded but left out.
export async function publish(o) {
  stale("events"); await need("events", "opord_events");
  let made = 0;
  const taken = new Set(T("opord_events").filter((y) => y.event_id).map((y) => y.event_id));
  for (const e of eventsOf(o)) {
    if (!e.event_date || !e.name.trim()) continue;
    const name = e.name.trim().slice(0, 80);
    let ev = e.event_id && T("events").find((x) => x.id === e.event_id);
    if (ev) {
      const row = { name, kind: e.kind, event_date: e.event_date, counts: e.mandatory };
      if (Object.entries(row).some(([k, v]) => ev[k] !== v)) ok(await sb.from("events").update(row).eq("id", ev.id));
    } else {
      // An event already on the attendance page that day ("Add a week of events" made PT 9.1, LLAB 9, ...).
      ev = T("events").find((x) => x.detachment_id === o.detachment_id && x.event_date === e.event_date && !taken.has(x.id) && x.name.trim().toLowerCase() === name.toLowerCase())
        || (e.kind !== "Other" && T("events").find((x) => x.detachment_id === o.detachment_id && x.event_date === e.event_date && !taken.has(x.id) && x.kind === e.kind));
      if (ev) { if (ev.counts !== e.mandatory) ok(await sb.from("events").update({ counts: e.mandatory }).eq("id", ev.id)); }
      else { ev = ok(await sb.from("events").insert({ detachment_id: o.detachment_id, name, kind: e.kind, event_date: e.event_date, counts: e.mandatory }).select().single()); T("events").push(ev); made++; }
      ok(await sb.from("opord_events").update({ event_id: ev.id }).eq("id", e.id));
      taken.add(ev.id); e.event_id = ev.id;
    }
  }
  ok(await sb.from("opords").update({ published: true, published_at: new Date().toISOString() }).eq("id", o.id));
  stale("events", "opords", "opord_events");
  return { made };
}

// ---------- editor ----------
// "PT 9.1" and "PT 8.1" share a stem, so last week's time, place and contacts carry over.
const stem = (n) => String(n || "").toLowerCase().replace(/\d+(\.\d+)?/g, (m) => (m.includes(".") ? "#" + m.slice(m.indexOf(".")) : "#")).replace(/\s+/g, " ").trim();
function fromSchedule(det, ws, x) {
  const kind = kindOf(x.name);
  const before = opordsOf(det).filter((o) => o.week_start < ws).sort(by((o) => o.week_start)).reverse();
  let t = null;
  for (const o of before) {
    const evs = eventsOf(o);
    t = evs.find((e) => stem(e.name) === stem(x.name)) || (kind !== "Other" && x.event_date && evs.find((e) => e.kind === kind && e.event_date && parseDay(e.event_date).getDay() === parseDay(x.event_date).getDay()));
    if (t) break;
  }
  const vol = /extra drill|voluntary|optional|\bplt\b/i.test(x.name);
  return { name: x.name.slice(0, 80), kind, event_date: x.event_date, time_text: t ? t.time_text || "" : "", location: t ? t.location || "" : "", address: t ? t.address || "" : "", uod: t ? t.uod || "" : "",
    mandatory: t ? t.mandatory : !vol, signup: t ? t.signup : vol, signup_cap: t ? t.signup_cap : null, details: t ? { ...t.details } : {} };
}

function editor(el, o, weekArg) {
  const det = o ? o.detachment_id : defaultDet();
  const sched = (ws) => T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= addDays(ws, 6)).sort(by((x) => x.event_date + x.name));
  let st;
  if (o) st = { o: { ...o, refs: [...(o.refs || [])] }, evs: eventsOf(o).map((e) => ({ ...e, details: { ...e.details } })) };
  else {
    const ws = weekStart(weekArg || today());
    const had = opordFor(det, ws);
    if (had) { location.hash = `#/opord/${had.id}/edit`; return; }
    const prev = opordsOf(det).filter((x) => x.week_start < ws).sort(by((x) => x.week_start)).pop();
    const s = sched(ws);
    st = { o: { detachment_id: det, number: opordOf(s) ?? (prev ? prev.number + 1 : 1), week_start: ws, title: "", notes: "", quote: "", quote_by: "", refs: prev ? [...(prev.refs || [])] : [] }, evs: s.map((x) => fromSchedule(det, ws, x)) };
  }
  let dirty = false;
  const refsText = () => st.o.refs.map((x) => (x.url ? `${x.title || ""} | ${x.url}` : x.title || "")).join("\n");
  const blank = () => ({ name: "", kind: "Other", event_date: st.o.week_start, time_text: "", location: "", address: "", uod: "", mandatory: true, signup: false, signup_cap: null, details: {} });
  const ta = (i, k, label, ph) => `<label class="f">${label}<textarea data-d="${k}" placeholder="${esc(ph)}">${esc(st.evs[i].details[k] || "")}</textarea></label>`;
  const evHTML = (e, i) => `<div class="ee${e.mandatory ? "" : " vol"}" data-i="${i}">
      <div class="ee-h"><span class="ee-no">${i + 1}</span><input type="text" data-k="name" class="ee-n" value="${esc(e.name)}" placeholder="Event name: PT 9.1, LLAB 9, Extra Drill" maxlength="80" aria-label="Event name">
        <select data-k="kind" aria-label="Type">${["PT", "LLAB", "Other"].map((k) => `<option value="${k}"${e.kind === k ? " selected" : ""}>${k}</option>`).join("")}</select>
        <select data-k="mandatory" aria-label="Mandatory or voluntary"><option value="1"${e.mandatory ? " selected" : ""}>Mandatory PMT</option><option value="0"${e.mandatory ? "" : " selected"}>Voluntary PMT</option></select>
        <span class="ee-a"><button type="button" data-mv="-1" title="Move up" aria-label="Move up"${i ? "" : " disabled"}>${icon("chevu")}</button><button type="button" data-mv="1" title="Move down" aria-label="Move down"${i < st.evs.length - 1 ? "" : " disabled"}>${icon("chevd")}</button><button type="button" data-rm title="Remove" aria-label="Remove">${icon("x")}</button></span></div>
      <div class="form ee-f">
        <label class="f">Date<input type="date" data-k="event_date" value="${e.event_date || ""}"></label>
        <label class="f">Time<input type="text" data-k="time_text" value="${esc(e.time_text || "")}" placeholder="0630-0730" maxlength="40"></label>
        <label class="f">UOD<input type="text" data-k="uod" value="${esc(e.uod || "")}" placeholder="PT gear" maxlength="80"></label>
        <label class="f">Location<input type="text" data-k="location" value="${esc(e.location || "")}" placeholder="Cabot Cage" maxlength="120"></label>
        <label class="f">Address<input type="text" data-k="address" value="${esc(e.address || "")}" placeholder="Street, city" maxlength="160"></label>
        <label class="f">Sign-ups<span class="ee-su"><label class="check"><input type="checkbox" data-k="signup"${e.signup ? " checked" : ""}> Cadets sign up</label><input type="number" data-k="signup_cap" min="1" value="${e.signup_cap || ""}" placeholder="No limit" aria-label="Spots"${e.signup ? "" : " disabled"}></span></label>
      </div>
      <div class="ee-t">${ta(i, "background", "Background", "What it is and why")}${ta(i, "refs", "References / CONOP", "Links or document names")}${e.kind === "LLAB" || st.evs[i].details.sob ? ta(i, "sob", "SOB", "GMC 11.1; POC 11.2, 11.7") : ""}${ta(i, "admin", "Admin", "Weather call, impact plan, Alt PT")}${ta(i, "contact", "Point of contact", "PFO: C/Name, email")}</div>
    </div>`;

  const draw = () => {
    const s = sched(st.o.week_start);
    const missing = s.filter((x) => !st.evs.some((e) => e.name.trim().toLowerCase() === x.name.trim().toLowerCase() && e.event_date === x.event_date));
    el.innerHTML = pageHead(`${o ? "Edit" : "Write"} OPORD ${st.o.number ?? ""}`, `Type it once: cadets read it on Today and in the Calendar and sign up there, and Print makes the OPORD document. ${o ? "" : "It starts from the master schedule, with times and places from the last OPORD."}`,
      `<a class="btn" href="${o ? `#/opord/${o.id}` : "#/opord"}">Cancel</a>`) + `
    <form id="of" autocomplete="off">
      <div class="panel section"><h2>The order</h2><div class="form">
        <label class="f">OPORD number<input type="number" name="number" min="0" max="99" required value="${st.o.number ?? ""}"></label>
        <label class="f">Week of (Monday)<input type="date" name="week_start" required value="${st.o.week_start}"></label>
        <label class="f">Title <span class="mut">(optional)</span><input type="text" name="title" maxlength="120" value="${esc(st.o.title || "")}" placeholder="Veterans Day week"></label>
        <label class="f wide">Notes for the week <span class="mut">(top of This week and the OPORD)</span><textarea name="notes" maxlength="4000" placeholder="Announcements, uniform changes, the commander's intent...">${esc(st.o.notes || "")}</textarea></label>
        <label class="f wide">References <span class="mut">one per line: title | link</span><textarea name="refs" placeholder="Cadet Guide | https://...">${esc(refsText())}</textarea></label>
        <label class="f wide">Quote<input type="text" name="quote" maxlength="300" value="${esc(st.o.quote || "")}"></label>
        <label class="f">Quote by<input type="text" name="quote_by" maxlength="80" value="${esc(st.o.quote_by || "")}"></label>
      </div></div>
      <div class="panel section"><h2>Events · ${st.evs.length}</h2>
        <div class="ees">${st.evs.map(evHTML).join("") || `<p class="mut">No events yet.</p>`}</div>
        <div class="toolbar" style="margin:14px 0 0"><button type="button" class="btn" id="addEv">${icon("plus")}Add event</button>${missing.length ? `<button type="button" class="btn" id="fill">${icon("plus")}Add ${plural(missing.length, "event")} from the master schedule</button>` : ""}</div></div>
      <div class="savebar"><span class="st" id="st">${o ? (o.published ? "Published. Saving updates what cadets see." : "Draft. Only staff can see it.") : "Not saved yet."}</span><span class="sp" style="flex:1"></span>
        <button type="submit" class="btn" data-pub="0">Save${o && o.published ? "" : " draft"}</button>${o && o.published ? "" : `<button type="submit" class="btn primary" data-pub="1">Save and publish</button>`}</div>
    </form>`;
    wire();
  };
  const readTop = () => {
    const f = el.querySelector("#of");
    st.o.number = f.number.value === "" ? null : parseInt(f.number.value, 10);
    st.o.week_start = f.week_start.value ? weekStart(f.week_start.value) : st.o.week_start;
    st.o.title = f.title.value.trim(); st.o.notes = f.notes.value.trim(); st.o.quote = f.quote.value.trim(); st.o.quote_by = f.quote_by.value.trim();
    st.o.refs = f.refs.value.split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.lastIndexOf("|"); const m = l.match(/https?:\/\/\S+$/); return i >= 0 ? { title: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } : m ? { title: l.slice(0, m.index).trim(), url: m[0] } : { title: l, url: "" }; });
  };
  const wire = () => {
    const f = el.querySelector("#of");
    f.addEventListener("input", () => (dirty = true));
    // A new week moves the events with it, each to the same weekday.
    f.week_start.onchange = () => {
      const was = st.o.week_start;
      readTop();
      const shift = Math.round((parseDay(st.o.week_start) - parseDay(was)) / 864e5);
      if (shift) st.evs.forEach((e) => { if (e.event_date && e.event_date >= was && e.event_date <= addDays(was, 6)) e.event_date = addDays(e.event_date, shift); });
      f.week_start.value = st.o.week_start; draw();
    };
    el.querySelectorAll(".ee").forEach((box) => {
      const i = +box.dataset.i, e = st.evs[i];
      box.querySelectorAll("[data-k]").forEach((inp) => inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.k;
        e[k] = inp.type === "checkbox" ? inp.checked : k === "mandatory" ? inp.value === "1" : k === "signup_cap" ? (inp.value ? Math.max(1, parseInt(inp.value, 10)) : null) : inp.value;
        if (k === "signup") box.querySelector('[data-k="signup_cap"]').disabled = !inp.checked;
        if (k === "mandatory") box.classList.toggle("vol", !e.mandatory);
        if (k === "kind" && e.kind === "LLAB" && !box.querySelector('[data-d="sob"]')) { readTop(); draw(); }
      }));
      box.querySelectorAll("[data-d]").forEach((inp) => inp.addEventListener("input", () => { e.details[inp.dataset.d] = inp.value; }));
      box.querySelector("[data-rm]").onclick = async () => {
        if (e.name && !(await confirmDialog(`Remove ${e.name}?`, "It comes off this OPORD when you save.", "Remove"))) return;
        readTop(); st.evs.splice(i, 1); dirty = true; draw();
      };
      box.querySelectorAll("[data-mv]").forEach((b) => (b.onclick = () => { readTop(); const j = i + +b.dataset.mv; [st.evs[i], st.evs[j]] = [st.evs[j], st.evs[i]]; dirty = true; draw(); }));
    });
    el.querySelector("#addEv").onclick = () => { readTop(); st.evs.push(blank()); dirty = true; draw(); el.querySelector(`.ee[data-i="${st.evs.length - 1}"] .ee-n`)?.focus(); };
    el.querySelector("#fill")?.addEventListener("click", () => {
      readTop();
      for (const x of sched(st.o.week_start)) if (!st.evs.some((e) => e.name.trim().toLowerCase() === x.name.trim().toLowerCase() && e.event_date === x.event_date)) st.evs.push(fromSchedule(det, st.o.week_start, x));
      st.evs.sort((a, b) => (a.event_date || "9999").localeCompare(b.event_date || "9999"));
      dirty = true; draw();
    });
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const pub = ev.submitter && ev.submitter.dataset.pub === "1";
      readTop();
      const stEl = el.querySelector("#st");
      try {
        if (st.o.number == null || Number.isNaN(st.o.number)) throw new Error("Give the OPORD a number.");
        const bad = st.evs.find((e) => !e.name.trim());
        if (bad) throw new Error(`Event ${st.evs.indexOf(bad) + 1} needs a name.`);
        const clash = opordFor(det, st.o.week_start);
        if (clash && clash.id !== st.o.id) throw new Error(`OPORD ${clash.number} is already the OPORD for the week of ${fmtDay(st.o.week_start)}.`);
        f.querySelectorAll("button[type=submit]").forEach((b) => (b.disabled = true));
        stEl.textContent = "Saving...";
        const row = { detachment_id: det, number: st.o.number, week_start: st.o.week_start, title: st.o.title || null, notes: st.o.notes || null, quote: st.o.quote || null, quote_by: st.o.quote_by || null, refs: st.o.refs };
        let id = st.o.id;
        if (id) {
          // updated_at changes on every save, so no row back means someone saved this OPORD after it was opened here.
          const got = ok(await sb.from("opords").update(row).eq("id", id).eq("updated_at", st.o.updated_at).select());
          if (!got.length) throw new Error("Someone else saved this OPORD after you opened it. Copy what you typed, then reload the page to see their version.");
          st.o.updated_at = got[0].updated_at;
        } else { const made = ok(await sb.from("opords").insert(row).select().single()); id = made.id; st.o.updated_at = made.updated_at; }
        st.o.id = id;
        const keep = new Set(st.evs.filter((e) => e.id).map((e) => e.id));
        const gone = T("opord_events").filter((e) => e.opord_id === id && !keep.has(e.id));
        if (gone.length) ok(await sb.from("opord_events").delete().in("id", gone.map((e) => e.id)));
        // A removed event's attendance event goes too, unless it has marks or another OPORD event uses it.
        const left = [];
        for (const e of gone.filter((x) => x.event_id && !T("opord_events").some((y) => y.event_id === x.event_id && y.opord_id !== id))) {
          const n = isCadre() ? await sb.from("attendance").select("event_id", { count: "exact", head: true }).eq("event_id", e.event_id) : null;
          if (n && !n.error && n.count === 0 && !(await sb.from("events").delete().eq("id", e.event_id)).error) stale("events");
          else left.push(e.name);
        }
        const rows = st.evs.map((e, i) => {
          const details = Object.fromEntries(Object.entries(e.details || {}).map(([k, v]) => [k, String(v || "").trim()]).filter(([, v]) => v));
          return { ...(e.id ? { id: e.id } : {}), opord_id: id, sort: i, name: e.name.trim(), kind: e.kind, event_date: e.event_date || null, time_text: (e.time_text || "").trim() || null, location: (e.location || "").trim() || null,
            address: (e.address || "").trim() || null, uod: (e.uod || "").trim() || null, mandatory: !!e.mandatory, signup: !!e.signup, signup_cap: e.signup && e.signup_cap ? e.signup_cap : null, details };
        });
        const upd = rows.filter((x) => x.id), ins = rows.filter((x) => !x.id);
        if (upd.length) ok(await sb.from("opord_events").upsert(upd));
        if (ins.length) ok(await sb.from("opord_events").insert(ins));
        stale("opords", "opord_events"); await need("opords", "opord_events");
        const saved = T("opords").find((x) => x.id === id);
        let msg = "Saved.";
        if (pub || saved.published) { const r = await publish(saved); msg = `${pub ? "Published" : "Saved"}. ${r.made ? `${plural(r.made, "attendance event")} added.` : ""}`; }
        if (left.length) msg += ` ${listAnd(left)} ${left.length > 1 ? "stay" : "stays"} on the Attendance page${isCadre() ? " because it has marks" : " until cadre delete it"}.`;
        dirty = false;
        toast(msg);
        location.hash = `#/opord/${id}`;
      } catch (e) {
        toast(/opords_detachment_id_week_start_key/.test(e.message) ? "There's already an OPORD for that week." : e.message, "err");
        stEl.textContent = "Not saved.";
        f.querySelectorAll("button[type=submit]").forEach((b) => (b.disabled = false));
      }
    };
  };
  const leave = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  window.addEventListener("beforeunload", leave);
  window.addEventListener("hashchange", () => window.removeEventListener("beforeunload", leave), { once: true });
  draw();
}
