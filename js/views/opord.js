// OPORDs: A3 types the week's order here, one event at a time. Publishing shows it on Today and the Calendar, opens
// sign-ups and makes the attendance events. The CW/CC and the OFC sign it here, and their signatures fill its
// approval block. The document is laid out like the detachment's OPORD: a cover with the operations overview and
// references, then each event's mission, admin and point of contact in date order, then the cadre approval block.
// It prints, or saves as a PDF, the same way.
import { sb, S, need, stale, T, ok, isStaff, isCadre, isAdmin, defaultDet, settingsFor } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, parseDay, by, plural, listAnd, localDay } from "../lib/util.js";
import { pageHead, confirmDialog, menu, mi } from "../lib/ui.js";
import { opordsOf, opordFor, opordOf, eventsOf, kindOf, byWhen, TYPES, typeOf, PMT, pmtOf, refsOf, refLink, wxVal,
  signupCounts, signupBox, wireSignups, linkify, portalSetup } from "../lib/portal.js";
import { icon } from "../lib/icons.js";
import { sunTimes } from "../lib/sun.js";
import { getForecast, dayWeather, forecastDays } from "../lib/weather.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dmy = (d) => { const x = parseDay(d); return `${x.getDate()} ${MON[x.getMonth()]} ${String(x.getFullYear()).slice(2)}`; }; // 3 Nov 26
const dayLine = (d) => { const x = parseDay(d); return `${LONG_DOW[x.getDay()]}, ${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}`; }; // Tuesday, 3 Nov 2026
const tcls = (e) => "t-" + typeOf(e).replace(/\W/g, ""); // the event's color: PT, LLAB, Extra Drill, Other
const BG = { m: "Mandatory PMT (mPMT)", v: "Voluntary PMT (vPMT)", n: "Non-PMT" };
const CONDUCTED = "In-Person With Necessary Mitigation Measures In Place";
const WX = ["wx", "hi", "lo", "precip", "wind", "sunrise", "sunset"]; // the forecast, new every week
const FC = WX.slice(0, 5); // the part that comes from the National Weather Service
// The CW/CC box on the org chart. The database checks the same way before it takes a CW/CC signature.
const isCwccBox = (p) => /(^|[^a-z])cw\s*\/\s*cc([^a-z]|$)/i.test(p.title) || /^\s*(cadet\s+)?wing\s+commander\s*$/i.test(p.title);
const sigsOf = (o) => Object.fromEntries(T("opord_signatures").filter((s) => s.opord_id === o.id).map((s) => [s.slot, s]));
// Signed 2026.10.30 16:50:14 -04'00', the way a signed PDF shows it.
const stamp = (ts) => {
  const x = new Date(ts), p = (n) => String(n).padStart(2, "0"), off = -x.getTimezoneOffset();
  return `${x.getFullYear()}.${p(x.getMonth() + 1)}.${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}:${p(x.getSeconds())} ${off < 0 ? "-" : "+"}${p(Math.floor(Math.abs(off) / 60))}'${p(Math.abs(off) % 60)}'`;
};

// On a phone the document shrinks to the screen's width, the way a PDF opens; pinch to zoom in.
const fit = () => {
  const box = document.querySelector(".doc-x"), doc = box && box.firstElementChild;
  if (!doc) return;
  doc.style.zoom = "";
  const z = box.clientWidth / doc.offsetWidth;
  if (z < 0.98) doc.style.zoom = z.toFixed(3);
};
addEventListener("resize", fit);

export async function render(el, r) {
  await need("opords", "opord_events", "opord_signatures", ...(isStaff() ? ["schedule_items", "org_positions", "det_settings"] : []));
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
  const sigTags = (o) => { const s = sigsOf(o); return (s.cwcc ? `<span class="tag">CW/CC signed</span> ` : "") + (s.ofc ? `<span class="tag ${s.ofc.approved ? "good" : "bad"}">OFC ${s.ofc.approved ? "approved" : "disapproved"}</span> ` : ""); };
  el.innerHTML = pageHead("OPORDs", isStaff() ? "Write the week's OPORD, get it signed, publish it, print it." : "The detachment's operations orders, newest first.",
    `<a class="btn" href="#/calendar">${icon("back")}Calendar</a>${isStaff() && next ? `<a class="btn primary" href="#/opord/new?week=${next}">Write the OPORD for ${esc(fmtDay(next))}</a>` : ""}`,
    isStaff() ? "<p>A draft is only visible to staff. The CW/CC and the OFC sign it from its page. Publishing puts it in everyone's Calendar as that week's brief, opens sign-ups, and adds its mandatory events to attendance (voluntary and non-PMT ones don't count). Print turns it into the OPORD document.</p>" : "") +
    (os.length ? `<div class="panel tablewrap"><table class="t"><thead><tr><th>OPORD</th><th>Week</th><th>Title</th><th class="num">Events</th><th></th></tr></thead><tbody>
      ${os.map((o) => { const n = nEv[o.id] || 0; return `<tr data-href="#/opord/${o.id}" tabindex="0"><td class="rk" style="text-align:left">${o.number}</td><td class="nowrap">${esc(fmtDay(o.week_start))} to ${esc(fmtDay(addDays(o.week_start, 6)))}${o.week_start === now ? ' <span class="tag good">this week</span>' : ""}</td><td>${esc(o.title || "")}</td><td class="num">${n}</td><td class="num">${sigTags(o)}${o.published ? `<span class="tag good">Published</span>` : `<span class="tag warn">Draft</span>`}</td></tr>`; }).join("")}
      </tbody></table></div>`
      : `<div class="panel empty">${isStaff() ? `No OPORDs yet.${next ? ` <a href="#/opord/new?week=${next}">Write this week's</a>: it starts from the master schedule.` : ""}` : "No OPORDs published yet. This week's events are on the <a href=\"#/calendar\">Calendar</a>."}</div>`);
}

// ---------- the document ----------
const COLS = (w) => `<colgroup>${w.map((x) => `<col${x ? ` style="width:${x}%"` : ""}>`).join("")}</colgroup>`;
const HEAD = ["DATE", "TIME", "EVENT", "LOCATION", "UOD"].map((h) => `<th class="od-h">${h}</th>`).join("");

// One event: 1. Mission (a. to f.), 2. Admin (the weather call), 3. Point of Contact.
function section(e) {
  const x = e.details || {}, t = tcls(e);
  const sob = x.sob && !x.sob_gmc && !x.sob_poc ? [["", x.sob]] : x.sob_gmc || x.sob_poc || typeOf(e) === "LLAB" ? [["GMC", x.sob_gmc], ["POC", x.sob_poc]] : [];
  const refs = [...refsOf(x.refs).map(refLink), ...(e.signup ? [`Sign-ups on Tiger HQ${e.signup_cap ? `, ${plural(e.signup_cap, "spot")}` : ""}`] : [])];
  const sobRows = sob.map(([g, v], i) => `<tr>${i ? "" : `<th colspan="2" rowspan="${sob.length}" class="od-k">e. SOB</th>`}${g ? `<td class="c b">${g}</td><td colspan="2" class="c od-sm">${esc(v || "")}</td>` : `<td colspan="3" class="c">${esc(v)}</td>`}</tr>`).join("");
  // An event typed before the weather fields existed keeps its admin note as written.
  const legacy = x.admin && ![...WX, "conducted", "impact"].some((k) => x[k]);
  const cell = (v) => `<td class="c">${esc(v || "")}</td>`;
  return `<section class="od-sec">
    <table class="od-t od-ev ${t}">${COLS([12, 6.3, 26.1, 14.5, 0])}
      <tr><th colspan="5" class="od-evh">${esc(e.name || "Untitled event")}</th></tr>
      <tr><th class="od-k1">1. Mission</th><td colspan="4">${esc(e.name || "")}</td></tr>
      <tr><th colspan="2" class="od-k">a. Background</th><td class="c">${BG[pmtOf(e)]}${x.background ? `<div class="od-sm">${linkify(x.background)}</div>` : ""}</td><th class="od-k c">b. Date / Time</th><td class="c">${esc([e.time_text, e.event_date && dayLine(e.event_date)].filter(Boolean).join(" ") || "TBD")}</td></tr>
      <tr><th colspan="2" class="od-k">c. UOD</th><td class="c b">${esc(x.uod_for || "ALL")}</td><td colspan="2" class="c">${esc(e.uod || "")}</td></tr>
      <tr><th colspan="2" class="od-k">d. Location</th><td class="c b">${esc(e.location || "")}</td><td colspan="2" class="c">${esc(e.address || "")}</td></tr>
      ${sobRows}
      <tr><th colspan="2" class="od-k">${sob.length ? "f" : "e"}. References</th><td colspan="3" class="c od-rl">${refs.join("<br>")}</td></tr>
    </table>
    <table class="od-t od-adm ${t}">${COLS([10.5, 17.2, 9.8, 6.7, 5.6, 6.7, 5.6, 8.3, 6.5, 6.9, 7.4, 0])}
      ${legacy ? `<tr><th class="od-k1">2. Admin</th><td colspan="11">${linkify(x.admin)}</td></tr>` : `
      <tr><th rowspan="4" class="od-k1">2. Admin</th><th colspan="11" class="od-wh">Weather</th></tr>
      <tr><td class="c">Event Will Be Conducted:</td><td colspan="10" class="c">${esc(x.conducted || "")}</td></tr>
      <tr><td class="c">Projected Weather Forecast${e.event_date ? ` (CAO ${dmy(e.event_date)})` : ""}:</td>${cell(x.wx)}<td class="c">High:</td>${cell(wxVal("hi", x.hi))}<td class="c">Low:</td>${cell(wxVal("lo", x.lo))}<td class="c">Precip:</td>${cell(wxVal("precip", x.precip))}<td class="c">Winds/ Gusts:</td>${cell(wxVal("wind", x.wind))}
        <td class="od-sun"><span>Sunrise:</span><span>${esc(x.sunrise || "")}</span><span>Sunset:</span><span>${esc(x.sunset || "")}</span></td></tr>
      <tr><td class="c">Impact Plan:</td><td colspan="10" class="c">${x.impact ? linkify(x.impact) : "N/A"}</td></tr>`}
    </table>
    <table class="od-t od-poc ${t}">${COLS([14, 0])}<tr><th class="od-k1">3. Point of Contact</th><td class="c">${x.contact ? linkify(x.contact) : "N/A"}</td></tr></table>
  </section>`;
}

// can: what the person looking may do with the approval block ({ cwcc, who, missing }).
function docHTML(o, evs, sig, can) {
  const d = S.dets.find((x) => x.id === o.detachment_id);
  const refs = (o.refs || []).filter((x) => x && (x.title || x.url));
  // The overview: Mandatory PMT, then Voluntary PMT, then Non-PMT, each in date order, the group's name down the side.
  const rows = [];
  ["m", "v", "n"].map((k) => [k, evs.filter((e) => pmtOf(e) === k)]).filter(([, l]) => l.length).forEach(([k, l], gi) => {
    const lab = `<th class="od-grp" rowspan="${l.length + (gi ? 0 : 1)}">${PMT[k]}</th>`;
    if (!gi) rows.push(`<tr>${lab}${HEAD}</tr>`);
    l.forEach((e, i) => rows.push(`<tr class="${tcls(e)}">${gi && !i ? lab : ""}<td>${e.event_date ? dmy(e.event_date) : "TBD"}</td><td>${esc(e.time_text || "")}</td><td>${esc(e.name)}</td><td>${esc(e.location || "")}</td><td>${esc(e.uod || "")}</td></tr>`));
  });
  if (!rows.length) rows.push(`<tr><th class="od-grp" rowspan="2"></th>${HEAD}</tr><tr><td colspan="5">No events yet.</td></tr>`);
  const sigCell = (slot) => {
    const s = sig[slot];
    if (s) return `<div class="od-sg"><span class="od-sgn">${esc(s.name)}</span><span class="od-sgd">Digitally signed by ${esc(s.name)}<br>Date: ${stamp(s.signed_at)}</span></div>${s.profile_id === S.me.id || isCadre() ? `<button type="button" class="linkbtn od-un no-print" data-unsign="${slot}">Remove signature</button>` : ""}`;
    if (!isStaff()) return "";
    if (can.missing) return slot === "cwcc" ? `<span class="od-wait no-print">Signing here needs a database update: an admin runs supabase/migrations/20261214000000_opord_signatures.sql once.</span>` : "";
    if (slot === "cwcc") return can.cwcc ? `<span class="od-act no-print"><button type="button" class="btn primary small" data-sign="cwcc">Sign as CW/CC</button></span>`
      : `<span class="od-wait no-print">Waiting on the CW/CC${can.who ? `, ${esc(can.who)}` : ". Whoever holds the CW/CC box on the org chart signs here"}.</span>`;
    return isCadre() ? `<span class="od-act no-print"><button type="button" class="btn primary small" data-sign="ofc" data-ok="1">Approve</button><button type="button" class="btn small" data-sign="ofc" data-ok="0">Disapprove</button></span>`
      : `<span class="od-wait no-print">Waiting on the OFC. Cadre approve or disapprove here.</span>`;
  };
  const ofc = sig.ofc;
  return `<article class="doc od">
    <section class="od-p1">
      <table class="od-t od-cov">${COLS([17, 16, 15.5, 17, 16.5, 0])}
        <tr><th colspan="6" class="od-unit">AIR FORCE ROTC DETACHMENT ${esc(d ? d.code : "")}</th></tr>
        <tr><td class="od-logo"><img src="img/afrotc-crest.png" alt="Air Force ROTC crest"></td>
          <td colspan="4" class="od-title"><h1>Operations Order ${o.number} (OPORD)</h1><b>${dmy(o.week_start)} - ${dmy(addDays(o.week_start, 6))}</b>${o.title ? `<i>${esc(o.title)}</i>` : ""}</td>
          <td class="od-logo"><img src="img/unit-patch.png" alt="Detachment patch"></td></tr>
        <tr><th colspan="6" class="od-band">Operations Overview</th></tr>
        ${rows.join("")}
        <tr><td colspan="6" class="od-refs"><b>References:</b>${refs.length ? `<ol type="a">${refs.map((x) => `<li>${refLink(x)}</li>`).join("")}</ol>` : " None."}</td></tr>
        ${o.notes ? `<tr><td colspan="6" class="od-refs"><b>Notes:</b><div>${linkify(o.notes)}</div></td></tr>` : ""}
      </table>
      ${o.quote ? `<blockquote class="od-q"><p>&ldquo;${esc(o.quote)}&rdquo;</p>${o.quote_by ? `<cite>&ndash; ${esc(o.quote_by)}</cite>` : ""}</blockquote>` : ""}
    </section>
    ${evs.map(section).join("")}
    <table class="od-t od-ap">${COLS([20.9, 5.6, 20.9, 4.8, 15.9, 7.6, 0])}
      <tr><th colspan="7" class="od-aph">CADRE ONLY: Approval</th></tr>
      <tr><th class="od-k">a. CW/CC Approval/Signature</th><td colspan="6" class="od-sig">${sigCell("cwcc")}</td></tr>
      <tr><th class="od-k" rowspan="2">b. OFC Approval/ Signature</th><td class="c od-x">${ofc && ofc.approved ? "X" : ""}</td><th class="od-k c">APPROVE</th><td class="c od-x">${ofc && !ofc.approved ? "X" : ""}</td><th class="od-k c">DISAPPROVE</th><th class="od-k c">DATE</th><td class="c">${ofc ? dmy(localDay(ofc.signed_at)) : ""}</td></tr>
      <tr><td colspan="6" class="od-sig">${sigCell("ofc")}</td></tr>
    </table>
  </article>`;
}

async function docView(el, o) {
  const evs = eventsOf(o);
  const counts = await signupCounts(o.id);
  const sus = evs.filter((e) => e.signup);
  const signed = isStaff() && sus.length ? ok(await sb.from("signups").select("*").in("opord_event_id", sus.map((e) => e.id))).sort(by((s) => s.created_at)) : [];
  const names = (e) => signed.filter((s) => s.opord_event_id === e.id);
  const boxes = isStaff() ? T("org_positions").filter((p) => p.detachment_id === o.detachment_id && isCwccBox(p)) : [];
  const holders = boxes.flatMap((p) => p.holders || []);
  const can = { missing: !!S.missing.opordsig, cwcc: !!S.me.cadet_id && holders.some((h) => h.cadet_id === S.me.cadet_id), who: listAnd(holders.map((h) => h.label).filter(Boolean)) };
  el.innerHTML = `<div class="toolbar no-print" style="padding-top:22px"><a class="btn" href="#/opord">${icon("back")}All OPORDs</a><span class="sp"></span>
      ${isStaff() ? `${o.published ? `<span class="tag good">Published${o.published_at ? " " + esc(fmtDay(o.published_at)) : ""}</span>` : `<span class="tag warn">Draft: only staff see it</span>`}
        ${menu("More", (o.published ? mi('id="unpub"', "Unpublish (back to a draft)") : "") + mi('id="del"', "Delete this OPORD", { danger: true }))}
        <a class="btn" href="#/opord/${o.id}/edit">Edit</a>${o.published ? "" : `<button class="btn primary" id="pub">Publish</button>`}` : ""}
      <button class="btn${!isStaff() || o.published ? " primary" : ""}" id="print">Print or save as PDF</button></div>
    ${sus.length ? `<div class="panel no-print su-panel"><h2>Sign-ups</h2>${sus.map((e) => `<div class="su-ev"><div><b>${esc(e.name)}</b> <span class="mut small">${e.event_date ? esc(dayLine(e.event_date)) : ""}${e.time_text ? " · " + esc(e.time_text) : ""}</span></div>${o.published ? signupBox(e, counts) : `<span class="mut small">Opens when the OPORD is published.</span>`}
      ${isStaff() && names(e).length ? `<p class="small su-names">${names(e).map((s) => esc(s.name)).join(", ")}</p>` : ""}</div>`).join("")}</div>` : ""}
    <div class="doc-x">${docHTML(o, evs, sigsOf(o), can)}</div>`;
  fit();
  wireSignups(el, () => docView(el, o));
  el.querySelector("#print").onclick = () => window.print();
  const resign = async (call, args, msg) => {
    ok(await sb.rpc(call, { p_opord: o.id, ...args }));
    stale("opord_signatures"); await need("opord_signatures");
    toast(msg); docView(el, o);
  };
  el.querySelectorAll("[data-sign]").forEach((b) => (b.onclick = async () => {
    const slot = b.dataset.sign, yes = b.dataset.ok !== "0";
    b.disabled = true;
    try { await resign("opord_sign", { p_slot: slot, p_approved: yes }, slot === "cwcc" ? "Signed as CW/CC." : `${yes ? "Approved" : "Disapproved"} as OFC.`); }
    catch (e) { toast(e.message, "err"); b.disabled = false; }
  }));
  el.querySelectorAll("[data-unsign]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog("Remove this signature?", "That line of the approval block is blank again until it's signed.", "Remove"))) return;
    try { await resign("opord_unsign", { p_slot: b.dataset.unsign }, "Signature removed."); } catch (e) { toast(e.message, "err"); }
  }));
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
// events count toward attendance percentages; voluntary and non-PMT ones (Extra Drill) are recorded but left out.
export async function publish(o) {
  stale("events"); await need("events", "opord_events");
  let made = 0;
  const taken = new Set(T("opord_events").filter((y) => y.event_id).map((y) => y.event_id));
  for (const e of eventsOf(o)) {
    if (!e.event_date || !e.name.trim()) continue;
    const name = e.name.trim().slice(0, 80), kind = e.kind === "Extra Drill" ? "Other" : e.kind;
    let ev = e.event_id && T("events").find((x) => x.id === e.event_id);
    if (ev) {
      const row = { name, kind, event_date: e.event_date, counts: e.mandatory };
      if (Object.entries(row).some(([k, v]) => ev[k] !== v)) ok(await sb.from("events").update(row).eq("id", ev.id));
    } else {
      // An event already on the attendance page that day ("Add a week of events" made PT 9.1, LLAB 9, ...).
      ev = T("events").find((x) => x.detachment_id === o.detachment_id && x.event_date === e.event_date && !taken.has(x.id) && x.name.trim().toLowerCase() === name.toLowerCase())
        || (kind !== "Other" && T("events").find((x) => x.detachment_id === o.detachment_id && x.event_date === e.event_date && !taken.has(x.id) && x.kind === kind));
      if (ev) { if (ev.counts !== e.mandatory) ok(await sb.from("events").update({ counts: e.mandatory }).eq("id", ev.id)); }
      else { ev = ok(await sb.from("events").insert({ detachment_id: o.detachment_id, name, kind, event_date: e.event_date, counts: e.mandatory }).select().single()); T("events").push(ev); made++; }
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
// What an event takes from an earlier one: everything but the forecast.
const carry = (t) => ({ time_text: t.time_text || "", location: t.location || "", address: t.address || "", uod: t.uod || "", mandatory: t.mandatory, signup: t.signup, signup_cap: t.signup_cap,
  details: Object.fromEntries(Object.entries(t.details || {}).filter(([k]) => !WX.includes(k))) });
const before = (det, ws) => opordsOf(det).filter((o) => o.week_start < ws).sort(by((o) => o.week_start)).reverse();
const sameDay = (ws, d) => addDays(ws, (parseDay(d).getDay() + 6) % 7); // that weekday in the week starting Monday ws
const typeOfName = (n) => (/extra\s*drill/i.test(n) ? "Extra Drill" : kindOf(n));

function fromSchedule(det, ws, x) {
  const kind = typeOfName(x.name);
  let t = null;
  for (const o of before(det, ws)) {
    const evs = eventsOf(o);
    t = evs.find((e) => stem(e.name) === stem(x.name)) || (kind !== "Other" && x.event_date && evs.find((e) => typeOf(e) === kind && e.event_date && parseDay(e.event_date).getDay() === parseDay(x.event_date).getDay()));
    if (t) break;
  }
  const vol = kind === "Extra Drill" || /voluntary|optional|\bplt\b/i.test(x.name);
  return { name: x.name.slice(0, 80), kind, event_date: x.event_date,
    ...(t ? carry(t) : { time_text: "", location: "", address: "", uod: "", mandatory: !vol, signup: vol, signup_cap: null, details: { conducted: CONDUCTED } }) };
}
// An event saved before the PDF layout: Extra Drill was "Other", the admin note was free text, the SOB one line.
function norm(e) {
  const d = { ...e.details };
  if (d.admin && !d.impact) d.impact = d.admin;
  delete d.admin;
  if (d.sob && !d.sob_gmc && !d.sob_poc) {
    const part = (w) => (d.sob.match(new RegExp(`\\b${w}\\b\\s*:?\\s*(.*?)(?=[;\\n]|\\b(?:GMC|POC)\\b|$)`, "i")) || [])[1];
    const g = part("GMC"), p = part("POC");
    if (g != null || p != null) { d.sob_gmc = (g || "").replace(/[,\s]+$/, ""); d.sob_poc = (p || "").replace(/[,\s]+$/, ""); } else d.sob_gmc = d.sob;
  }
  delete d.sob;
  return { ...e, kind: typeOf(e), details: d };
}

function editor(el, o, weekArg) {
  const det = o ? o.detachment_id : defaultDet();
  const sched = (ws) => T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= addDays(ws, 6)).sort(by((x) => x.event_date + x.name));
  let st;
  if (o) st = { o: { ...o, refs: [...(o.refs || [])] }, evs: eventsOf(o).map(norm) };
  else {
    const ws = weekStart(weekArg || today());
    const had = opordFor(det, ws);
    if (had) { location.hash = `#/opord/${had.id}/edit`; return; }
    const prev = before(det, ws)[0];
    const s = sched(ws);
    st = { o: { detachment_id: det, number: opordOf(s) ?? (prev ? prev.number + 1 : 1), week_start: ws, title: "", notes: "", quote: "", quote_by: "", refs: prev ? [...(prev.refs || [])] : [] }, evs: s.map((x) => fromSchedule(det, ws, x)) };
  }
  st.evs.sort(byWhen);
  const signedBy = o ? Object.keys(sigsOf(o)).map((k) => (k === "cwcc" ? "the CW/CC" : "the OFC")) : [];
  let dirty = false;
  const refsText = () => st.o.refs.map((x) => (x.url ? `${x.title || ""} | ${x.url}` : x.title || "")).join("\n");
  const blank = (type) => ({ name: "", kind: type, event_date: st.o.week_start, time_text: "", location: "", address: "", uod: "", mandatory: type !== "Extra Drill", signup: type === "Extra Drill", signup_cap: null, details: { conducted: CONDUCTED } });
  // A new event of a type: the matching one from the last OPORD that had that type (PT 8.2 for this week's second PT)
  // gives its weekday, time, place, UOD and contacts. The title is a suggestion.
  const newOf = (type) => {
    const ws = st.o.week_start, n = st.o.number, have = st.evs.filter((e) => e.kind === type);
    // "Other" events have nothing in common, so a new one starts blank.
    const prev = type === "Other" ? [] : before(det, ws).map((x) => eventsOf(x).filter((e) => typeOf(e) === type)).find((l) => l.length) || [];
    const t = type === "Other" ? null : prev[Math.min(have.length, prev.length - 1)] || have[have.length - 1];
    const num = n == null || Number.isNaN(n) ? "" : ` ${n}`;
    const name = type === "PT" ? `PT${num}${num ? `.${have.length + 1}` : ""}` : type === "LLAB" ? `LLAB${num}` : type === "Extra Drill" ? type : "";
    return { ...blank(type), ...(t ? carry(t) : {}), name, kind: type, event_date: t && t.event_date ? sameDay(ws, t.event_date) : ws };
  };
  const dIn = (e, k, label, ph, wide) => `<label class="f${wide ? " wide" : ""}">${label}<input type="text" data-d="${k}" value="${esc(e.details[k] || "")}" placeholder="${esc(ph)}" maxlength="300"></label>`;
  const dTa = (e, k, label, ph, wide) => `<label class="f${wide ? " wide" : ""}">${label}<textarea data-d="${k}" placeholder="${esc(ph)}">${esc(e.details[k] || "")}</textarea></label>`;
  const evHTML = (e, i) => `<div class="ee ${tcls(e)}${e.mandatory ? "" : " vol"}" data-i="${i}">
      <div class="ee-h"><span class="ee-no">${i + 1}</span><input type="text" data-k="name" class="ee-n" value="${esc(e.name)}" placeholder="Title: PT 9.1, Career Day LLAB 9, Extra Drill" maxlength="80" aria-label="Title">
        <select data-k="kind" aria-label="Type">${TYPES.map((k) => `<option${e.kind === k ? " selected" : ""}>${k}</option>`).join("")}</select>
        <select data-k="pmt" aria-label="Mandatory PMT, voluntary PMT or non-PMT">${Object.entries(PMT).map(([k, l]) => `<option value="${k}"${pmtOf(e) === k ? " selected" : ""}>${l}</option>`).join("")}</select>
        <span class="ee-a"><button type="button" data-rm title="Remove" aria-label="Remove">${icon("x")}</button></span></div>
      <div class="form ee-f">
        <label class="f">Date<input type="date" data-k="event_date" value="${e.event_date || ""}"></label>
        <label class="f">Time<input type="text" data-k="time_text" value="${esc(e.time_text || "")}" placeholder="0550 - 0650" maxlength="40"></label>
        ${dIn(e, "uod_for", "UOD for", "ALL")}
        <label class="f">UOD<input type="text" data-k="uod" value="${esc(e.uod || "")}" placeholder="PTGs/Comp PTGs" maxlength="80"></label>
        <label class="f">Location<input type="text" data-k="location" value="${esc(e.location || "")}" placeholder="Track & Tennis Center" maxlength="120"></label>
        <label class="f">Address<input type="text" data-k="address" value="${esc(e.address || "")}" placeholder="Street, city, state ZIP" maxlength="160"></label>
        <label class="f">Sign-ups<span class="ee-su"><label class="check"><input type="checkbox" data-k="signup"${e.signup ? " checked" : ""}> Cadets sign up</label><input type="number" data-k="signup_cap" min="1" value="${e.signup_cap || ""}" placeholder="No limit" aria-label="Spots"${e.signup ? "" : " disabled"}></span></label>
        ${e.kind === "LLAB" || e.details.sob_gmc || e.details.sob_poc ? dIn(e, "sob_gmc", "SOB: GMC", "11.1") + dIn(e, "sob_poc", "SOB: POC", "11.2, 11.7") : ""}
      </div>
      <div class="ee-t">${dTa(e, "refs", 'References <span class="mut">one per line: title | link</span>', "CONOP | https://...")}${dTa(e, "contact", "Point of contact", "PFO: Cadet Lastname; email\nDPFO: Cadet Lastname; email")}${dTa(e, "background", 'Background note <span class="mut">(optional)</span>', "Shows under the PMT line")}</div>
      <fieldset class="ee-w"><legend>Admin</legend><div class="form">
        ${dIn(e, "conducted", "Event will be conducted", CONDUCTED, true)}
        ${dIn(e, "wx", "Forecast", "Mostly Cloudy")}${dIn(e, "hi", "High", "68")}${dIn(e, "lo", "Low", "49")}${dIn(e, "precip", "Precip (in)", "0.05")}${dIn(e, "wind", "Winds/gusts", "11-15")}${dIn(e, "sunrise", "Sunrise", "0620")}${dIn(e, "sunset", "Sunset", "1636")}
        ${dTa(e, "impact", "Impact plan", "Complete the workout within 24 hours at a suitable time and location.", true)}
      </div></fieldset>
    </div>`;

  const draw = () => {
    const s = sched(st.o.week_start);
    const missing = s.filter((x) => !st.evs.some((e) => e.name.trim().toLowerCase() === x.name.trim().toLowerCase() && e.event_date === x.event_date));
    el.innerHTML = pageHead(`${o ? "Edit" : "Write"} OPORD ${st.o.number ?? ""}`, `Add the week's events one at a time; they stay in date order. Cadets read the OPORD on Today and in the Calendar and sign up there, and Print makes the OPORD document. ${o ? "" : "It starts from the master schedule, with times and places from the last OPORD."}`,
      `<a class="btn" href="${o ? `#/opord/${o.id}` : "#/opord"}">Cancel</a>`) + `
    <form id="of" autocomplete="off">
      ${signedBy.length ? `<p class="note ee-signed">${esc(listAnd(signedBy).replace(/^t/, "T"))} signed this OPORD. Saving a change takes the signatures off, so it gets signed again.</p>` : ""}
      <div class="panel section"><h2>The order</h2><div class="form">
        <label class="f">OPORD number<input type="number" name="number" min="0" max="99" required value="${st.o.number ?? ""}"></label>
        <label class="f">Week of (Monday)<input type="date" name="week_start" required value="${st.o.week_start}"></label>
        <label class="f">Title <span class="mut">(optional)</span><input type="text" name="title" maxlength="120" value="${esc(st.o.title || "")}" placeholder="Veterans Day week"></label>
        <label class="f wide">Notes for the week <span class="mut">(top of This week and the OPORD)</span><textarea name="notes" maxlength="4000" placeholder="Announcements, uniform changes, the commander's intent...">${esc(st.o.notes || "")}</textarea></label>
        <label class="f wide">References <span class="mut">one per line: title | link</span><textarea name="refs" placeholder="Key Terrain Map | https://...">${esc(refsText())}</textarea></label>
        <label class="f wide">Quote<input type="text" name="quote" maxlength="300" value="${esc(st.o.quote || "")}"></label>
        <label class="f">Quote by<input type="text" name="quote_by" maxlength="80" value="${esc(st.o.quote_by || "")}"></label>
      </div></div>
      <div class="panel section"><div class="ee-top"><h2>Events · ${st.evs.length}</h2>${st.evs.length ? `<button type="button" class="btn small" id="wxfill" title="Sunrise and sunset for every event, and the National Weather Service forecast for the next 7 days. Only empty boxes are filled.">Fill the weather</button>` : ""}</div>
        <div class="ees">${st.evs.map(evHTML).join("") || `<p class="mut">No events yet. Add them below, one at a time.</p>`}</div>
        <div class="toolbar ee-add" style="margin:14px 0 0"><span class="lbl">Add an event</span>${TYPES.map((k) => `<button type="button" class="btn" data-add="${k}">${icon("plus")}${k}</button>`).join("")}${missing.length ? `<button type="button" class="btn" id="fill">${icon("plus")}${plural(missing.length, "event")} from the master schedule</button>` : ""}</div></div>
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
    st.o.refs = refsOf(f.refs.value);
  };
  // Put the events back in date order; redraw only if that moved one.
  const resort = () => { const was = [...st.evs]; st.evs.sort(byWhen); if (st.evs.some((e, i) => e !== was[i])) { readTop(); draw(); } };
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
      box.querySelectorAll("[data-k]").forEach((inp) => {
        const k = inp.dataset.k;
        inp.addEventListener(inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input", () => {
          if (k === "pmt") { e.mandatory = inp.value === "m"; e.details.nonpmt = inp.value === "n" ? "1" : ""; box.classList.toggle("vol", !e.mandatory); return; }
          e[k] = inp.type === "checkbox" ? inp.checked : k === "signup_cap" ? (inp.value ? Math.max(1, parseInt(inp.value, 10)) : null) : inp.value;
          if (k === "signup") box.querySelector('[data-k="signup_cap"]').disabled = !inp.checked;
          if (k === "kind") { box.className = box.className.replace(/\bt-\w+/, tcls(e)); if (e.kind === "LLAB" && !box.querySelector('[data-d="sob_gmc"]')) { readTop(); draw(); } }
        });
        if (k === "event_date" || k === "time_text") inp.addEventListener("change", resort);
      });
      box.querySelectorAll("[data-d]").forEach((inp) => inp.addEventListener("input", () => { e.details[inp.dataset.d] = inp.value; }));
      box.querySelector("[data-rm]").onclick = async () => {
        if (e.name && !(await confirmDialog(`Remove ${e.name}?`, "It comes off this OPORD when you save.", "Remove"))) return;
        readTop(); st.evs.splice(i, 1); dirty = true; draw();
      };
    });
    el.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => {
      readTop();
      const e = newOf(b.dataset.add);
      st.evs.push(e); st.evs.sort(byWhen); dirty = true; draw();
      const box = el.querySelector(`.ee[data-i="${st.evs.indexOf(e)}"]`);
      box.classList.add("ee-new"); box.querySelector(".ee-n").focus();
    }));
    el.querySelector("#wxfill")?.addEventListener("click", (ev) => fillWeather(ev.currentTarget));
    el.querySelector("#fill")?.addEventListener("click", () => {
      readTop();
      for (const x of sched(st.o.week_start)) if (!st.evs.some((e) => e.name.trim().toLowerCase() === x.name.trim().toLowerCase() && e.event_date === x.event_date)) st.evs.push(fromSchedule(det, st.o.week_start, x));
      st.evs.sort(byWhen);
      dirty = true; draw();
    });
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const pub = ev.submitter && ev.submitter.dataset.pub === "1";
      readTop();
      st.evs.sort(byWhen);
      const stEl = el.querySelector("#st");
      try {
        if (st.o.number == null || Number.isNaN(st.o.number)) throw new Error("Give the OPORD a number.");
        const bad = st.evs.find((e) => !e.name.trim());
        if (bad) throw new Error(`Event ${st.evs.indexOf(bad) + 1} needs a title.`);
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
          const details = Object.fromEntries(Object.entries(e.details || {}).map(([k, v]) => [k, String(v || "").trim()]).filter(([k, v]) => v && !(k === "nonpmt" && e.mandatory)));
          // Before the database update, Extra Drill is saved as Other (its name still marks it).
          const kind = e.kind === "Extra Drill" && S.missing.opordsig ? "Other" : e.kind;
          return { ...(e.id ? { id: e.id } : {}), opord_id: id, sort: i, name: e.name.trim(), kind, event_date: e.event_date || null, time_text: (e.time_text || "").trim() || null, location: (e.location || "").trim() || null,
            address: (e.address || "").trim() || null, uod: (e.uod || "").trim() || null, mandatory: !!e.mandatory, signup: !!e.signup, signup_cap: e.signup && e.signup_cap ? e.signup_cap : null, details };
        });
        const upd = rows.filter((x) => x.id), ins = rows.filter((x) => !x.id);
        if (upd.length) ok(await sb.from("opord_events").upsert(upd));
        if (ins.length) ok(await sb.from("opord_events").insert(ins));
        stale("opords", "opord_events", "opord_signatures"); await need("opords", "opord_events", "opord_signatures");
        const saved = T("opords").find((x) => x.id === id);
        let msg = "Saved.";
        if (pub || saved.published) { const r = await publish(saved); msg = `${pub ? "Published" : "Saved"}. ${r.made ? `${plural(r.made, "attendance event")} added.` : ""}`; }
        if (left.length) msg += ` ${listAnd(left)} ${left.length > 1 ? "stay" : "stays"} on the Attendance page${isCadre() ? " because it has marks" : " until cadre delete it"}.`;
        if (signedBy.length && !Object.keys(sigsOf(saved)).length) msg += " The signatures came off, so it needs signing again.";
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
  // Fill the weather: sunrise and sunset for every event with a date (worked out here, for any date), and the National
  // Weather Service forecast for the days it covers. Only empty boxes are filled, so nothing anyone typed changes.
  const fillWeather = async (btn) => {
    const loc = settingsFor(det).location;
    if (!loc) return toast(`Fill the weather needs the detachment's location. ${isAdmin() ? "Add it" : "An admin adds it"} under Settings → Admin → Settings.`, "err", 8000);
    const blank = (e, k) => !String(e.details[k] || "").trim(), here = location.hash;
    let f = null, err = "";
    if (st.evs.some((e) => e.event_date >= today() && FC.some((k) => blank(e, k)))) {
      btn.disabled = true; btn.textContent = "Getting the forecast...";
      try { f = await getForecast(loc.lat, loc.lon); } catch (x) { err = x.message; }
      btn.disabled = false; btn.textContent = "Fill the weather";
      if (location.hash !== here) return; // they left the editor while it loaded
    }
    const days = f && forecastDays(f), undated = [], past = [], later = [], noPrecip = [];
    let sun = 0, fc = 0;
    // The events as they are now, in case one was added or removed while the forecast loaded.
    st.evs.forEach((e, i) => {
      if (!e.event_date) { if (WX.some((k) => blank(e, k))) undated.push(e); return; }
      const put = (k, v) => {
        if (!v || !blank(e, k)) return false;
        e.details[k] = v;
        const inp = el.querySelector(`.ee[data-i="${i}"] [data-d="${k}"]`);
        if (inp) { inp.value = v; inp.classList.remove("wx-new"); void inp.offsetWidth; inp.classList.add("wx-new"); }
        return true;
      };
      const s = sunTimes(e.event_date, loc.lat, loc.lon, loc.tz);
      if ([put("sunrise", s.sunrise), put("sunset", s.sunset)].some(Boolean)) sun++;
      if (!FC.some((k) => blank(e, k))) return;
      if (e.event_date < today()) { past.push(e); return; }
      if (!f) return;
      const w = dayWeather(f, e.event_date);
      if (!w) { (days && e.event_date > days[1] ? later : past).push(e); return; }
      if (FC.map((k) => put(k, w[k])).some(Boolean)) fc++;
      if (blank(e, "precip")) noPrecip.push(e);
    });
    if (sun || fc) dirty = true;
    const who = (l) => (l.length > 3 ? plural(l.length, "event") : listAnd(l.map((e) => e.name.trim() || "an untitled event")));
    const msg = [
      sun || fc ? `Filled ${[sun && `sunrise and sunset for ${plural(sun, "event")}`, fc && `the forecast for ${sun ? fc : plural(fc, "event")}`].filter(Boolean).join(" and ")}.`
        : err || undated.length || past.length || later.length || noPrecip.length ? "Nothing filled." : "Nothing to fill: every weather box already has something in it.",
      err && `The forecast stays blank: ${err}.`,
      later.length && `No forecast yet for ${who(later)}: the National Weather Service forecasts to ${fmtDay(days[1])}.`,
      noPrecip.length && `No precip amount yet for ${who(noPrecip)}: amounts come out about 3 days ahead.`,
      past.length && `No forecast for ${who(past)}, already past.`,
      undated.length && `Skipped ${who(undated)}: no date.`,
    ].filter(Boolean).join(" ");
    toast(msg, err && !sun && !fc ? "err" : "", Math.min(12000, 3000 + msg.length * 35));
  };
  const leave = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  window.addEventListener("beforeunload", leave);
  window.addEventListener("hashchange", () => window.removeEventListener("beforeunload", leave), { once: true });
  draw();
}
