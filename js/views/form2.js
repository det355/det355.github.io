// Form 2s: the Leadership Attribute Assessment, filled out on a cadet at an event on the OPORD (an LLAB, mostly).
//   #/form2          fill them out at one event: pick the event once, then a cadet, mark, Save and next
//   #/form2/<id>     one Form 2 in the paper form's layout, with Download PDF (staff, and the cadet it's about)
//   #/form2/setup    each event's required competencies, and who may set them
// Cadre and admins pick the setters (the A5/8 Director, say); setters, cadre and admins set each event up.
import { sb, S, need, stale, T, ok, isStaff, isCadre, canSeeSensitive, cadetsActive, defaultDet, unitsFor, flightRow, termOf } from "../lib/data.js";
import { esc, toast, today, addDays, fmtDay, fmtDayY, f1, plural, by, groupBy, AS_LEVELS, download } from "../lib/util.js";
import { pageHead, exportRows, exportButtons, confirmDialog, editDialog, menu, mi } from "../lib/ui.js";
import { OLA, ITEM, CODES, CHARACTER, LOC_PASS, SERVICES, CLASSES, adminMissing, markOf, areaTotal, scoreOf, passes, cleanMarks, cleanComments, problems, fullName, sortCodes } from "../lib/form2.js";
import { scoreText, scorePill, form2Card, sortByDate, byDate, infoBtn } from "../lib/form2ui.js";
import { opordsOf, eventsOf, opordEventOf, opordEvents, pickEvent, typeOf } from "../lib/portal.js";
import { positionsOf } from "../lib/jobs.js";
import { icon } from "../lib/icons.js";

const ABSENT = new Set(["excused", "unexcused", "pending"]);
// Kept between visits, so a POC can step away and come back to the same event.
const st = { ev: null, who: "", flt: "", as: "", q: "", view: "event" };
let cur = null;  // the Form 2 on screen
let last = null; // the Form 2 just saved, for Undo

const canEdit = (f) => isCadre() || f.assessor_id === S.me.id;
export const canSetUp = (det) => isCadre() || (isStaff() && T("form2_setters").some((s) => s.detachment_id === det && s.profile_id === S.me.id));
export const planOf = (oe) => (oe ? T("form2_plans").find((p) => p.opord_event_id === oe.id) || null : null);
// The event Form 2s and LLAB evaluations start on: today's, else the latest of the past week, picking one set up for
// Form 2s, then an LLAB (so the day after an LLAB still opens on it, not on that day's drill); else the next one.
export function startEvent(evs, now = today()) {
  const best = (l) => l.find((e) => planOf(opordEventOf(e.id))) || l.find((e) => e.kind === "LLAB");
  const e = best(evs.filter((x) => x.event_date === now)) || best(evs.filter((x) => x.event_date < now && x.event_date >= addDays(now, -7)));
  return e ? e.id : pickEvent(evs, now);
}
const cadetOf = (id) => T("cadets").find((c) => c.id === id) || null;
const cname = (c) => `C/${c.last_name}`;
export const reqChips = (codes) => sortCodes(codes).map((c) => `<span class="f2-req" title="${esc(fullName(c))}"><b>${c}</b> ${esc(ITEM[c].airman)}</span>`).join("");
const missingNote = () => (S.missing.form2 ? `<div class="panel section"><p class="note" style="margin:0">The Form 2 update hasn't been run on the database yet. An admin runs <b>supabase/migrations/20261216000000_form2.sql</b> in the Supabase SQL Editor; then Form 2s save.</p></div>` : "");

export async function render(el, r) {
  const a = r.args[0];
  if (a && a !== "setup") return docView(el, a);
  if (!isStaff()) { location.hash = "#/me"; return; }
  return a === "setup" ? setupView(el) : lineView(el, r);
}

// ------------------------------------------------------------------ the paper form and PDFs
// What the paper form shows, from a saved Form 2.
export function paperOf(f) {
  const c = cadetOf(f.cadet_id);
  return { date: fmtDayY(f.assess_date), event: f.event_label || "", trainee: c ? `C/${c.last_name}${c.first_name ? ", " + c.first_name : ""}` : "",
    instructor: f.instructor_label || "", classFlight: f.class_flight || "", assessor: f.assessor_label || "", service: f.service || "", classLevel: f.class_level || "",
    other: f.other || "", situation: f.situation || "", required: sortCodes(f.required), marks: f.marks || {}, comments: f.comments || {}, execution: f.execution || "", loc: f.loc || {} };
}
// The paper form's drawing code loads only when a Form 2 is shown or downloaded.
const paper = () => import("../lib/form2doc.js");
// One PDF, a page per Form 2, oldest first.
export async function downloadPDF(list, name) {
  if (!list.length) return toast("Nothing to download.", "err");
  const { form2PDF } = await paper();
  download(`${name.replace(/[^\w\- .]+/g, " ").replace(/\s+/g, " ").trim() || "Form 2"}.pdf`, form2PDF(sortByDate(list).map(paperOf)), "application/pdf");
}

// ------------------------------------------------------------------ an event's setup
// The setup dialog, from the setup page, the Form 2 page and the Evaluations page. oe: the OPORD event.
export function planDialog(oe) {
  const p = planOf(oe), req = new Set(p ? p.required : []);
  const filed = oe.event_id ? T("form2s").filter((f) => f.event_id === oe.event_id).length : 0;
  return editDialog(`Form 2 setup: ${oe.name}`, `<p class="note" style="margin-top:0">Every Form 2 at ${esc(oe.name)} has to score these, +1 or −1, with a comment for each −1. The rest stay not observed (0) unless the assessor marks them.${filed ? ` ${plural(filed, "Form 2 is", "Form 2s are")} already filed here and keep${filed === 1 ? "s" : ""} the competencies ${filed === 1 ? "it was" : "they were"} filed with.` : ""}</p>
    <div class="f2-pick">${OLA.map((g) => `<fieldset><legend>${esc(g.name)}</legend>${g.items.map((i) => `<div class="f2-pk"><label class="check"><input type="checkbox" name="req" value="${i.code}"${req.has(i.code) ? " checked" : ""}><span><b>${i.code}</b> ${esc(i.airman)}${i.guardian ? `<small>${esc(i.guardian)}</small>` : ""}</span></label>${infoBtn(i.code)}</div>`).join("")}</fieldset>`).join("")}</div>
    <label class="f" style="margin-top:14px">Situation <span class="mut">(each Form 2 here starts with it; every Form 2 needs one)</span><textarea name="situation" maxlength="2000" rows="3" placeholder="What the cadets were doing: the task, their roles, the conditions.">${esc(p ? p.situation || "" : "")}</textarea></label>`,
  async (v) => {
    const required = sortCodes([].concat(v.req || [])), situation = String(v.situation || "").trim() || null;
    if (!required.length && !situation) { if (p) ok(await sb.from("form2_plans").delete().eq("opord_event_id", oe.id)); }
    else ok(await sb.from("form2_plans").upsert({ opord_event_id: oe.id, required, situation }, { onConflict: "opord_event_id" }));
    stale("form2_plans"); await need("form2_plans");
    toast(required.length ? `${oe.name}: ${required.join(", ")} required.` : `${oe.name}: nothing required.`);
  }, { wide: true });
}

// ------------------------------------------------------------------ filling them out
async function lineView(el, r) {
  await need("cadets", "events", "attendance", "opords", "opord_events", "form2s", "form2_plans", "form2_setters", "flights", "profiles");
  const det = defaultDet(), now = today();
  // From a link: ?event=<attendance event>, ?cadet=<id> (a profile), ?edit=<Form 2> (the Form 2 page).
  const qEv = r.query.get("event"), qCadet = r.query.get("cadet"), qEdit = r.query.get("edit");
  const editing = qEdit ? T("form2s").find((f) => f.id === qEdit && canEdit(f)) : null;
  const keep = editing ? editing.event_id : qEv;
  const evs = opordEvents(det, now, keep);
  if (keep && evs.some((e) => e.id === keep)) st.ev = keep;
  if (!st.ev || !evs.some((e) => e.id === st.ev)) st.ev = startEvent(evs, now);
  if (last && last.event_id !== st.ev) last = null; // Undo is only for the event on screen
  if (!st.who) st.who = S.me.display_name;

  const ctx = () => {
    const ev = st.ev ? T("events").find((e) => e.id === st.ev) || null : null;
    const oe = ev ? opordEventOf(ev.id) : null, plan = planOf(oe);
    return { ev, oe, plan, req: sortCodes(plan ? plan.required : []) };
  };
  let X = ctx();
  // A new Form 2 starts with the event's situation, the cadet's class and flight, their flight commander as the
  // flight instructor, what their last Form 2 said about service and class, and a pass on each Leader of Character
  // line (the default: a fail is for obvious behavior counter to the trait).
  const instructorOf = (c) => { const id = c.flight && (flightRow(c.detachment_id, c.flight) || {}).commander_id, p = id && T("profiles").find((x) => x.id === id); return p ? p.display_name : ""; };
  const fresh = (id) => {
    const c = cadetOf(id), prev = sortByDate(T("form2s").filter((f) => f.cadet_id === id)).pop();
    return { cadetId: id, ev: st.ev, editId: null, required: X.req, marks: {}, comments: {}, loc: { ...LOC_PASS }, execution: "",
      d: { assessor_label: st.who, instructor_label: instructorOf(c) || (prev && prev.instructor_label) || "", class_flight: [c.as_level, c.flight].filter(Boolean).join(" / "),
        service: (prev && prev.service) || "", class_level: prev && CLASSES.includes(prev.class_level) ? prev.class_level : "", other: "", situation: (X.plan && X.plan.situation) || "" } };
  };
  const load = (f, back = false) => ({ cadetId: f.cadet_id, ev: f.event_id, editId: f.id, back, label: f.event_label, date: f.assess_date, required: sortCodes(f.required),
    marks: { ...(f.marks || {}) }, comments: { ...(f.comments || {}) }, loc: { ...(f.loc || {}) }, execution: f.execution || "",
    d: { assessor_label: f.assessor_label, instructor_label: f.instructor_label || "", class_flight: f.class_flight || "", service: f.service || "", class_level: f.class_level || "", other: f.other || "", situation: f.situation || "" } });
  if (editing) cur = load(editing, true);
  else if (qCadet && cadetOf(qCadet)) cur = fresh(qCadet);
  else if (cur && !cur.editId && cur.ev !== st.ev) cur = cadetOf(cur.cadetId) ? fresh(cur.cadetId) : null;
  if (qEv || qCadet || qEdit) history.replaceState(null, "", "#/form2");

  const help = `<p><b>Set up once:</b> pick the event; it starts on today's LLAB. Its required competencies come from the event's setup, and everyone filling out Form 2s there scores those, +1 or −1, with a comment for every −1. Mark anything else you saw; the rest stay not observed (0).</p>
    <p><b>Each cadet:</b> tap a name, mark, then <b>Save and next</b>. Tap the <b>i</b> beside a competency for what it looks like at the Basic level. Every box in Part A is filled in (most fill themselves from the event and the cadet's last Form 2), and Leader of Character starts at pass on each line: fail one only for obvious behavior counter to it. Cadets marked absent at the event are set aside. An area's total is its +1s minus its −1s, held to −1, 0 or +1; the score adds up the five areas, and +1 or better passes.</p>
    <p>Each Form 2 shows on the cadet's profile and on their own My record page, where they can download it as a PDF in the paper form's layout. The cadet and the assessing instructor both sign the printed form. You can change or delete your own; cadre can change anyone's.</p>`;
  el.innerHTML = `<div class="insp-page f2-page">` + pageHead("Form 2s", "Leadership Attribute Assessments at an event on the OPORD.", `${canSetUp(det) ? `<a class="btn" href="#/form2/setup">Set up events</a>` : ""}<a class="btn" href="#/evals">${icon("back")}Evaluations</a>`, help) + missingNote()
    + (evs.length ? `<div class="toolbar insp-set"><label class="f">Event<select id="ev">${evs.map((e) => `<option value="${e.id}"${e.id === st.ev ? " selected" : ""}>${esc(e.name)} · ${esc(fmtDay(e.event_date))}</option>`).join("")}</select></label><div id="plan" class="f2-plan"></div></div>
      <div id="last"></div><div class="insp"><aside class="panel insp-q" id="queue"></aside><section class="panel insp-card" id="card" tabindex="-1"></section></div><section class="panel section" id="log"></section>`
      : `<div class="panel empty">No events on a published OPORD in the last six weeks. Form 2s go with an event on the OPORD: once this week's OPORD is published, its LLAB shows up here. <a href="#/opord">OPORDs</a></div>`) + `</div>`;
  if (!evs.length) return;

  const root = el.querySelector(".f2-page");
  const $ = (sel) => root.querySelector(sel);
  const here = (f) => !!X.ev && f.event_id === X.ev.id;
  const reqNow = () => (cur.editId ? cur.required : X.req);

  const drawPlan = () => {
    $("#plan").innerHTML = X.ev ? `<span class="lbl">Required here</span>${X.req.length ? reqChips(X.req) : `<span class="mut small">Nothing set: mark what you saw.</span>`}${canSetUp(det) && X.oe ? `<button type="button" class="linkbtn" id="setup">${X.req.length ? "Change" : "Set them"}</button>` : ""}` : "";
  };

  const lists = () => {
    const done = groupBy(T("form2s").filter(here), (f) => f.cadet_id);
    const absent = new Set(X.ev ? T("attendance").filter((a) => a.event_id === X.ev.id && ABSENT.has(a.status)).map((a) => a.cadet_id) : []);
    const q = st.q.trim().toLowerCase();
    const pool = cadetsActive().filter((c) => c.detachment_id === det && canSeeSensitive(c) && (!st.flt || (c.flight || "") === st.flt) && (!st.as || c.as_level === st.as) && (!q || (c.last_name + " " + c.first_name).toLowerCase().includes(q)))
      .sort(by((c) => (c.tier === "GMC" ? "0" : "1") + (c.flight || "~") + "|" + c.last_name + "|" + c.first_name));
    return { done, todo: pool.filter((c) => !done[c.id] && !absent.has(c.id)), away: pool.filter((c) => !done[c.id] && absent.has(c.id)), fin: pool.filter((c) => done[c.id]) };
  };
  const drawQueue = () => {
    const L = lists();
    const flights = unitsFor(det).flights, levels = AS_LEVELS.filter((a) => cadetsActive().some((c) => c.as_level === a && canSeeSensitive(c)));
    const item = (c, extra = "") => `<button type="button" class="insp-qi${cur && cur.cadetId === c.id ? " on" : ""}" data-pick="${c.id}"><b>${esc(cname(c))}</b><span>${esc([c.as_level, c.flight].filter(Boolean).join(" · "))}</span>${extra}</button>`;
    const doneTag = (c) => (L.done[c.id].length > 1 ? `<span class="pill">${L.done[c.id].length} filed</span>` : scorePill(L.done[c.id][0]));
    $("#queue").innerHTML = `<div class="insp-qf"><input type="search" id="qq" placeholder="Find a cadet" value="${esc(st.q)}" aria-label="Find a cadet">
        ${flights.length ? `<select id="qf" aria-label="Flight"><option value="">All flights</option>${flights.map((f) => `<option${st.flt === f ? " selected" : ""}>${esc(f)}</option>`).join("")}</select>` : ""}
        <select id="qa" aria-label="AS level"><option value="">All AS</option>${levels.map((a) => `<option${st.as === a ? " selected" : ""}>${a}</option>`).join("")}</select></div>
      <h3>No Form 2 yet <span>${L.todo.length}</span></h3><div class="insp-ql">${L.todo.map((c) => item(c)).join("") || `<p class="mut small">${L.fin.length ? "Everyone here has one." : "Nobody matches."}</p>`}</div>
      ${L.away.length ? `<details class="insp-qd"><summary>Marked absent <span>${L.away.length}</span></summary><div class="insp-ql">${L.away.map((c) => item(c, `<i class="tag">absent</i>`)).join("")}</div></details>` : ""}
      ${L.fin.length ? `<h3>Filed <span>${L.fin.length}</span></h3><div class="insp-ql">${L.fin.map((c) => item(c, doneTag(c))).join("")}</div>` : ""}`;
  };

  // One competency: its name, the marks, and a comment box once it's marked (required for a −1).
  const row = (i, req) => {
    const m = markOf(cur.marks, i.code), opts = req ? [[-1, "−1"], [1, "+1"]] : [[0, "N/O"], [-1, "−1"], [1, "+1"]];
    return `<div class="f2-i${m < 0 ? " neg" : m > 0 ? " pos" : ""}" data-row="${i.code}">
      <div class="f2-n"><b>${i.code}</b><span>${esc(i.airman)}${infoBtn(i.code)}${i.guardian ? `<small>${esc(i.guardian)}</small>` : ""}</span></div>
      <span class="seg f2-m" role="group" aria-label="${esc(i.code + " " + i.airman)}">${opts.map(([v, l]) => `<button type="button" data-mark="${i.code}:${v}" aria-pressed="${m === v}"${v ? ` class="${v < 0 ? "mn" : "mp"}"` : ""}>${l}</button>`).join("")}</span>
      ${m ? `<input type="text" class="f2-c" data-cm="${i.code}" value="${esc(cur.comments[i.code] || "")}" maxlength="1000" placeholder="${m < 0 ? "Why the −1? (required)" : "What did they do? (optional)"}" aria-label="Comment on ${esc(i.code)}">` : ""}
    </div>`;
  };
  const barHtml = () => {
    const s = scoreOf(cur.marks), p = problems(cur.marks, cur.comments, reqNow(), cur.loc, cur.d);
    const f = cur.editId ? T("form2s").find((x) => x.id === cur.editId) : null, ro = f && !canEdit(f);
    return `<div class="insp-sc ${passes(s) ? "ok" : "bad"}"><b>${scoreText(s)}</b><span>${passes(s) ? "Pass" : "Fail"}</span></div>
      <div class="insp-bd">${OLA.map((g) => `<span title="${esc(g.name)}">${g.key} <b>${scoreText(areaTotal(cur.marks, g))}</b></span>`).join(" · ")}${p.length ? `<br><b class="neg">${esc(p[0])}</b>` : ""}</div>
      <span class="sp"></span>
      ${ro ? `<span class="mut small">Filed by ${esc(f.assessor_label)}. Only they or cadre can change it.</span>` : cur.editId
        ? `<button type="button" class="btn danger" id="del">Delete</button><button type="button" class="btn" id="cancel">Cancel</button><button type="button" class="btn primary" id="save">Save changes</button>`
        : `<button type="button" class="btn" id="skip">Skip</button><button type="button" class="btn primary" id="save">Save and next</button>`}`;
  };
  // Part A: what's still empty, a line for the summary, and the USAF/USSF and BC/BCL buttons.
  const adminLeft = () => adminMissing(cur.d);
  const detSum = () => { const left = adminLeft(); return left.length ? `<b class="neg">${esc(plural(left.length, "box", "boxes"))} to fill in</b>` : esc([cur.d.assessor_label, cur.d.class_flight, cur.d.service, cur.d.class_level].filter(Boolean).join(" · ")); };
  const seg = (k, opts) => `<span class="seg" role="group" aria-label="${k === "service" ? "USAF or USSF" : "BC or BCL"}">${opts.map((v) => `<button type="button" data-dv="${k}:${v}" aria-pressed="${cur.d[k] === v}">${v}</button>`).join("")}</span>`;
  const optCount = () => { const req = reqNow(), n = CODES.filter((k) => !req.includes(k) && markOf(cur.marks, k)).length; return n ? plural(n, "marked", "marked") : "optional"; };
  const drawCard = () => {
    const box = $("#card");
    const idle = !cur || !cadetOf(cur.cadetId);
    $(".insp").classList.toggle("idle", idle);
    box.hidden = idle;
    if (idle) { box.innerHTML = ""; return; }
    const c = cadetOf(cur.cadetId), req = reqNow(), d = cur.d;
    const evName = cur.editId ? cur.label : X.ev && X.ev.name, evDate = cur.editId ? cur.date : X.ev && X.ev.event_date;
    const others = T("form2s").filter((f) => f.cadet_id === c.id && f.event_id === cur.ev && f.id !== cur.editId);
    const hist = sortByDate(T("form2s").filter((f) => f.cadet_id === c.id && f.id !== cur.editId)).reverse().slice(0, 4);
    const optional = OLA.map((g) => ({ g, items: g.items.filter((i) => !req.includes(i.code)) })).filter((x) => x.items.length);
    const anyOpt = CODES.some((k) => !req.includes(k) && markOf(cur.marks, k));
    box.innerHTML = `<header class="insp-h"><div><p class="insp-eb">${cur.editId ? "Editing a Form 2" : "Form 2"} · ${esc(evName || "")} · ${esc(fmtDay(evDate))}</p><h2>${esc(c.last_name)}${c.first_name ? `<span>, ${esc(c.first_name)}</span>` : ""}</h2>
        <p class="mut small">${esc([c.as_level, c.flight && c.flight + " Flight"].filter(Boolean).join(" · "))} · <a href="#/cadet/${c.id}">Profile</a></p></div>
        ${hist.length ? `<div class="insp-hist"><span>Before</span>${hist.map((f) => `<a href="#/form2/${f.id}" title="${esc(f.event_label + " · " + f.assessor_label)}" data-peek>${scorePill(f)}<small>${esc(f.event_label)}</small></a>`).join("")}</div>` : ""}</header>
      ${others.length ? `<p class="note f2-also">Also filed here: ${others.map((f) => `<a href="#/form2/${f.id}">${esc(f.assessor_label)}, ${scoreText(f.score)}</a>`).join("; ")}.</p>` : ""}
      ${req.length ? `<h3 class="f2-h">Required at ${esc(evName || "this event")}<span>+1 or −1, and say why for a −1</span></h3><div class="f2-l">${req.map((k) => row(ITEM[k], true)).join("")}</div>`
        : `<p class="mut small f2-none">No required competencies at this event. Mark what you saw.</p>`}
      <details class="f2-more"${!req.length || anyOpt ? " open" : ""}><summary>${req.length ? "Anything else you saw" : "Competencies"} <span class="mut" id="nOpt">${optCount()}</span></summary>
        ${optional.map(({ g, items }) => `<div class="f2-area"><h4>${esc(g.name)}</h4><div class="f2-l">${items.map((i) => row(i, false)).join("")}</div></div>`).join("")}</details>
      <div class="insp-kq f2-loc"><h4>Leader of character <span class="mut">Pass unless they showed obvious behavior counter to the trait</span></h4>${CHARACTER.map(([k, l]) => `<div class="insp-k"><span>${esc(l)}</span><span class="seg" role="group" aria-label="${esc(l)}">${["P", "F"].map((v) => `<button type="button" data-loc="${k}:${v}" aria-pressed="${cur.loc[k] === v}"${v === "F" ? ' class="wr"' : ""}>${v === "P" ? "Pass" : "Fail"}</button>`).join("")}</span></div>`).join("")}</div>
      <label class="f f2-x">Comments <span class="mut">(optional: the Execution box on the form)</span><textarea id="f2x" maxlength="4000" rows="3">${esc(cur.execution)}</textarea></label>
      <details class="f2-det" id="det"${adminLeft().length ? " open" : ""}><summary>Part A, Administration <span class="mut" id="detSum">${detSum()}</span></summary>
        <div class="form">
          <label class="f">Flight instructor (rank last, first)<input type="text" data-d="instructor_label" value="${esc(d.instructor_label)}" maxlength="80"></label>
          <label class="f">Class number / flight number<input type="text" data-d="class_flight" value="${esc(d.class_flight)}" maxlength="80"></label>
          <label class="f">Assessing instructor (rank last, first)<input type="text" data-d="assessor_label" value="${esc(d.assessor_label)}" maxlength="80"></label>
          <div class="f f2-two"><span class="f2-sg"><span class="lbl">USAF / USSF</span>${seg("service", SERVICES)}</span><span class="f2-sg"><span class="lbl">Class</span>${seg("class_level", CLASSES)}</span></div>
          <label class="f">Other <span class="mut">(optional)</span><input type="text" data-d="other" value="${esc(d.other)}" maxlength="80"></label>
          <label class="f wide">Situation<textarea data-d="situation" maxlength="2000" rows="3" placeholder="What the cadet was doing: the task, their role, the conditions.">${esc(d.situation)}</textarea></label>
        </div></details>
      <div class="insp-bar" id="bar">${barHtml()}</div>`;
    const f = cur.editId && T("form2s").find((x) => x.id === cur.editId);
    if (f && !canEdit(f)) box.querySelectorAll("input,select,textarea,[data-mark],[data-loc]").forEach((x) => (x.disabled = true));
  };

  const drawLast = () => {
    const f = last && T("form2s").find((x) => x.id === last.id), c = f && cadetOf(f.cadet_id);
    $("#last").innerHTML = f && c ? `<div class="insp-last${passes(f.score) ? "" : " bad"}"><span>Saved <b>${esc(cname(c))}</b> ${scorePill(f)}</span><span class="sp"></span><a class="btn small" href="#/form2/${f.id}">Look at it</a><button type="button" class="btn small" id="undo">Undo</button></div>` : "";
  };
  const logList = () => {
    const termStart = termOf(det, (X.ev && X.ev.event_date) || now).start || "";
    return T("form2s").filter((f) => { const c = cadetOf(f.cadet_id); return c && c.detachment_id === det && (st.view === "event" ? here(f) : f.assess_date >= termStart); }).sort((a, b) => byDate(b, a));
  };
  const drawLog = () => {
    const list = logList(), pass = list.filter((f) => passes(f.score)).length, avg = list.length ? list.reduce((a, f) => a + f.score, 0) / list.length : null;
    $("#log").innerHTML = `<div class="insp-lh"><h2>Filed</h2><span class="seg" role="group" aria-label="Show">${[["event", X.ev ? X.ev.name : "This event"], ["term", termOf(det, (X.ev && X.ev.event_date) || now).name]].map(([k, l]) => `<button type="button" data-view="${k}" aria-pressed="${st.view === k}">${esc(l)}</button>`).join("")}</span>
        <span class="mut small">${plural(list.length, "Form 2")}${list.length ? ` · ${pass} passed · average ${f1(avg)}` : ""}</span><span class="sp"></span>
        ${list.length ? `<button type="button" class="btn" id="pdfAll">Download PDF</button>${exportButtons("f2")}` : ""}</div>
      ${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Date</th><th>Cadet</th><th>Score</th><th>−1s</th><th>Assessor</th><th></th></tr></thead><tbody>
        ${list.map((f) => { const c = cadetOf(f.cadet_id), neg = CODES.filter((k) => markOf(f.marks, k) < 0); return `<tr data-href="#/form2/${f.id}"><td class="nowrap">${esc(fmtDay(f.assess_date))}<div class="mut small">${esc(f.event_label)}</div></td><td><a href="#/cadet/${c.id}"><b>${esc(cname(c))}</b></a> <span class="mut small">${esc(c.as_level || "")}</span></td><td>${scorePill(f)}</td><td class="small">${esc(neg.join(", "))}</td><td class="small">${esc(f.assessor_label)}</td><td class="num">${canEdit(f) ? `<button type="button" class="btn small" data-edit="${f.id}">Edit</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`
        : `<p class="mut" style="margin:0">Nothing filed ${st.view === "event" ? "here" : "this semester"} yet.</p>`}`;
  };
  const drawAll = () => { drawPlan(); drawQueue(); drawCard(); drawLast(); drawLog(); };
  const refreshBar = () => { const b = $("#bar"); if (b) b.innerHTML = barHtml(); };
  const pick = (id) => {
    const mine = T("form2s").filter((f) => here(f) && f.cadet_id === id && f.assessor_id === S.me.id).sort(byDate).pop();
    cur = mine ? load(mine) : fresh(id);
    drawQueue(); drawCard();
    if (window.matchMedia("(max-width:860px)").matches) $("#card").scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const nextAfter = (id) => { const L = lists(), i = L.todo.findIndex((c) => c.id === id); return (i >= 0 ? L.todo[i + 1] : null) || L.todo.find((c) => c.id !== id) || null; };

  const save = async (advance) => {
    if (!cur) return;
    const req = reqNow(), p = problems(cur.marks, cur.comments, req, cur.loc, cur.d);
    if (p.length) { toast(p[0], "err"); if (p[0].startsWith("Fill in Part A")) { const det = $("#det"); if (det) { det.open = true; det.scrollIntoView({ block: "nearest", behavior: "smooth" }); } } return; }
    if (!cur.editId && !X.ev) { toast("Pick the event first.", "err"); return; }
    const btn = $("#save"); if (btn) btn.disabled = true;
    const c = cadetOf(cur.cadetId), d = cur.d, t = (v) => String(v || "").trim() || null;
    const row = { assessor_label: t(d.assessor_label) || S.me.display_name, instructor_label: t(d.instructor_label), class_flight: t(d.class_flight), service: d.service || null, class_level: d.class_level || null,
      other: t(d.other), situation: t(d.situation), marks: cleanMarks(cur.marks), comments: cleanComments(cur.comments, cur.marks), execution: t(cur.execution), score: scoreOf(cur.marks),
      loc: Object.fromEntries(CHARACTER.map(([k]) => [k, cur.loc[k]]).filter(([, v]) => v === "P" || v === "F")) };
    const nx = advance ? nextAfter(c.id) : null, back = cur.back && cur.editId;
    try {
      const saved = cur.editId ? ok(await sb.from("form2s").update(row).eq("id", cur.editId).select().single())
        : ok(await sb.from("form2s").insert({ ...row, cadet_id: c.id, event_id: X.ev.id, event_label: X.ev.name.slice(0, 80), assess_date: X.ev.event_date, required: req }).select().single());
      stale("form2s"); await need("form2s");
      toast(`${cname(c)}: ${scoreText(saved.score)} ${passes(saved.score) ? "Pass" : "Fail"}`);
      if (back) { cur = null; location.hash = `#/form2/${saved.id}`; return; }
      last = cur.editId ? null : saved;
      cur = nx ? fresh(nx.id) : null;
      drawAll();
      if (nx) $("#card").focus({ preventScroll: true });
    } catch (e) {
      // Before 20261217000000_form2_part_a.sql runs, the database still takes only Lower or Upper.
      toast(/class_level/.test(e.message) ? "The database doesn't take BC or BCL yet. An admin runs supabase/migrations/20261217000000_form2_part_a.sql in the Supabase SQL Editor." : e.message, "err");
      if (btn) btn.disabled = false;
    }
  };

  root.onclick = async (e) => {
    const t = e.target.closest("button,[data-pick]"); if (!t || !root.contains(t) || t.disabled) return;
    if (t.dataset.pick) return pick(t.dataset.pick);
    if (t.dataset.mark) {
      // Tapping the mark a competency already has clears it back to not observed (required ones stay marked).
      const [code, v0] = t.dataset.mark.split(":"), req = reqNow().includes(code);
      const v = +v0 === markOf(cur.marks, code) && !req ? 0 : +v0;
      if (v) cur.marks[code] = v; else delete cur.marks[code];
      t.closest("[data-row]").outerHTML = row(ITEM[code], req);
      if (v < 0) root.querySelector(`[data-cm="${code}"]`)?.focus();
      const n = $("#nOpt"); if (n) n.textContent = optCount();
      return refreshBar();
    }
    if (t.dataset.dv) { const [k, v] = t.dataset.dv.split(":"); cur.d[k] = v; t.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === t)); $("#detSum").innerHTML = detSum(); return refreshBar(); }
    if (t.dataset.loc) { const [k, v] = t.dataset.loc.split(":"); cur.loc[k] = v; t.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === t)); return refreshBar(); }
    if (t.dataset.view) { st.view = t.dataset.view; drawLog(); return; }
    if (t.dataset.edit) { const f = T("form2s").find((x) => x.id === t.dataset.edit); if (f) { cur = load(f); drawQueue(); drawCard(); $("#card").scrollIntoView({ block: "start", behavior: "smooth" }); } return; }
    if (t.dataset.export) {
      const list = logList(), name = st.view === "event" && X.ev ? `Form 2s ${X.ev.name} ${X.ev.event_date}` : `Form 2s ${termOf(det, now).name}`;
      exportRows(name, [["Date", "Event", "Last name", "First name", "AS", "Score", "Result", "Required", ...CODES, "Comments", "Leader of character", "Assessor"],
        ...list.map((f) => { const c = cadetOf(f.cadet_id); return [f.assess_date, f.event_label, c.last_name, c.first_name, c.as_level || "", f.score, passes(f.score) ? "Pass" : "Fail", sortCodes(f.required).join(" "),
          ...CODES.map((k) => (markOf(f.marks, k) ? markOf(f.marks, k) : "")), [...Object.entries(f.comments || {}).map(([k, v]) => `${k}: ${v}`), f.execution || ""].filter(Boolean).join(" | "),
          CHARACTER.filter(([k]) => (f.loc || {})[k]).map(([k, l]) => `${l} ${f.loc[k]}`).join("; "), f.assessor_label]; })], t.dataset.fmt, "Form 2s");
      return;
    }
    switch (t.id) {
      case "save": return save(!cur.editId);
      case "skip": { const nx = nextAfter(cur.cadetId); cur = nx ? fresh(nx.id) : null; drawQueue(); drawCard(); return; }
      case "cancel": { const back = cur.back && cur.editId; cur = null; if (back) { location.hash = `#/form2/${back}`; return; } drawQueue(); drawCard(); return; }
      case "setup": if (X.oe && (await planDialog(X.oe))) { X = ctx(); if (cur && !cur.editId) cur.required = X.req; drawAll(); } return;
      case "pdfAll": { const list = logList(); downloadPDF(list, st.view === "event" && X.ev ? `Form 2s ${X.ev.name} ${X.ev.event_date}` : `Form 2s ${termOf(det, now).name}`); return; }
      case "del": {
        const f = T("form2s").find((x) => x.id === cur.editId), c = f && cadetOf(f.cadet_id);
        if (!f || !(await confirmDialog("Delete this Form 2?", `${esc(c ? cname(c) : "")}, ${esc(f.event_label)}. This cannot be undone.`))) return;
        try { ok(await sb.from("form2s").delete().eq("id", f.id)); stale("form2s"); await need("form2s"); cur = null; toast("Deleted."); drawAll(); } catch (err) { toast(err.message, "err"); }
        return;
      }
      case "undo": {
        const f = last && T("form2s").find((x) => x.id === last.id); if (!f) return;
        try { ok(await sb.from("form2s").delete().eq("id", f.id)); stale("form2s"); await need("form2s"); last = null; cur = { ...load(f), editId: null, ev: f.event_id }; toast("Undone. Fix it and save again."); drawAll(); } catch (err) { toast(err.message, "err"); }
        return;
      }
    }
  };
  root.oninput = (e) => {
    const t = e.target;
    if (t.id === "qq") { st.q = t.value; drawQueue(); const q = $("#qq"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    else if (t.dataset.cm && cur) { cur.comments[t.dataset.cm] = t.value; refreshBar(); }
    else if (t.id === "f2x" && cur) cur.execution = t.value;
    else if (t.dataset.d && cur) { cur.d[t.dataset.d] = t.value; if (t.dataset.d === "assessor_label" && !cur.editId) st.who = t.value; $("#detSum").innerHTML = detSum(); refreshBar(); }
  };
  root.onchange = (e) => {
    const id = e.target.id;
    if (id === "ev") { st.ev = e.target.value; X = ctx(); last = null; if (cur && !cur.editId) cur = fresh(cur.cadetId); drawAll(); }
    else if (id === "qf") { st.flt = e.target.value; drawQueue(); }
    else if (id === "qa") { st.as = e.target.value; drawQueue(); }
    else if (e.target.dataset.d && cur) cur.d[e.target.dataset.d] = e.target.value;
  };
  // Enter saves and moves on, unless typing in a box or on a mark button.
  const keys = (e) => {
    if (!root.isConnected) { document.removeEventListener("keydown", keys); return; }
    if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]") || !cur) return;
    const t = e.target;
    if (t.closest && (t.closest("textarea,select,input,summary") || (t.closest("button") && t.id !== "save"))) return;
    e.preventDefault();
    const b = $("#save"); if (b && !b.disabled) b.click();
  };
  document.removeEventListener("keydown", window.__f2Keys || (() => {}));
  window.__f2Keys = keys; document.addEventListener("keydown", keys);
  drawAll();
}

// ------------------------------------------------------------------ one Form 2
async function docView(el, id) {
  const [{ form2SVG }] = await Promise.all([paper(), need("cadets", "form2s")]);
  const f = T("form2s").find((x) => x.id === id);
  if (!f) { el.innerHTML = `<div class="panel empty" style="margin-top:30px">That Form 2 isn't there, or it isn't yours to see. <a href="${isStaff() ? "#/evals" : "#/me"}">Back</a></div>`; return; }
  const c = cadetOf(f.cadet_id), mine = isStaff() && canEdit(f);
  el.innerHTML = `<div class="ph"><div><h1>Form 2${c ? `: ${esc(c.last_name)}${c.first_name ? `, ${esc(c.first_name)}` : ""}` : ""}</h1><p>${esc(f.event_label)} · ${esc(fmtDayY(f.assess_date))} · assessed by ${esc(f.assessor_label)}</p></div>
      <div class="toolbar no-print" style="margin:0">${isStaff() ? `${c ? `<a class="btn" href="#/cadet/${c.id}">C/${esc(c.last_name)}'s profile</a>` : ""}${f.event_id ? `<a class="btn" href="#/form2?event=${f.event_id}">${esc(f.event_label)}</a>` : ""}` : `<a class="btn" href="#/me">${icon("back")}My record</a>`}
        ${mine ? menu("More", (f.event_id ? mi("", "Edit", { href: `#/form2?edit=${f.id}` }) : "") + mi('id="del"', "Delete", { danger: true })) : ""}
        <button type="button" class="btn primary" id="pdf">Download PDF</button></div></div>
    <div class="f2-doc"><div class="f2-paper">${form2SVG(paperOf(f))}</div><aside class="panel f2-sum">${form2Card(f)}<p class="note small no-print">Print it or download the PDF: the cadet and the assessing instructor both sign the paper Form 2.</p></aside></div>`;
  el.querySelector("#pdf").onclick = () => downloadPDF([f], `Form 2 ${c ? c.last_name : ""} ${f.event_label} ${f.assess_date}`);
  const del = el.querySelector("#del");
  if (del) del.onclick = async () => {
    if (!(await confirmDialog("Delete this Form 2?", "This cannot be undone."))) return;
    try { ok(await sb.from("form2s").delete().eq("id", f.id)); stale("form2s"); toast("Deleted."); location.hash = c ? `#/cadet/${c.id}` : "#/evals"; } catch (e) { toast(e.message, "err"); }
  };
}

// ------------------------------------------------------------------ setting events up
async function setupView(el) {
  await need("cadets", "events", "opords", "opord_events", "form2_plans", "form2_setters", "form2s", "profiles", "org_positions", "det_settings");
  const det = defaultDet(), now = today(), cadre = isCadre();
  let all = false; // LLABs only, or every event
  const titles = (p) => (p && p.cadet_id && !S.missing.jobs ? positionsOf(p.cadet_id, det).map((n) => n.title) : []);
  const draw = () => {
    const can = canSetUp(det), P = Object.fromEntries(T("profiles").map((p) => [p.id, p]));
    const setters = T("form2_setters").filter((s) => s.detachment_id === det);
    const cands = T("profiles").filter((p) => p.active !== false && p.role === "poc" && (p.detachment_id === det || p.all_detachments) && !setters.some((s) => s.profile_id === p.id)).sort(by((p) => p.display_name));
    // OPORD events this semester, drafts too: an event can be set up before its OPORD is published.
    const start = termOf(det, now).start || addDays(now, -120);
    const list = opordsOf(det).filter((o) => o.week_start >= addDays(start, -6)).flatMap((o) => eventsOf(o).map((e) => ({ e, o }))).filter(({ e }) => e.event_date && (all || typeOf(e) === "LLAB"));
    const soon = list.filter(({ e }) => e.event_date >= now).sort((a, b) => a.e.event_date.localeCompare(b.e.event_date));
    const past = list.filter(({ e }) => e.event_date < now).sort((a, b) => b.e.event_date.localeCompare(a.e.event_date));
    const evRow = ({ e, o }) => {
      const p = planOf(e), n = e.event_id ? T("form2s").filter((f) => f.event_id === e.event_id).length : 0;
      return `<tr><td class="nowrap"><b>${esc(e.name)}</b><div class="mut small">${esc(fmtDay(e.event_date))} · OPORD ${o.number}${o.published ? "" : " (draft)"}</div></td>
        <td>${p && p.required.length ? `<div class="f2-plan">${reqChips(p.required)}</div>` : `<span class="mut">Not set</span>`}${p && p.situation ? `<div class="mut small f2-sit">${esc(p.situation)}</div>` : ""}</td>
        <td class="num">${n ? `<a href="#/form2?event=${e.event_id}">${plural(n, "Form 2")}</a>` : `<span class="mut small">${e.event_id ? "None yet" : "Not published"}</span>`}</td>
        <td class="num">${can ? `<button type="button" class="btn small" data-plan="${e.id}">${p ? "Change" : "Set up"}</button>` : ""}</td></tr>`;
    };
    const table = (rows) => `<div class="tablewrap"><table class="t f2-ev"><thead><tr><th>Event</th><th>Required competencies</th><th class="num">Filed</th><th></th></tr></thead><tbody>${rows.map(evRow).join("")}</tbody></table></div>`;
    el.innerHTML = pageHead("Form 2 setup", "The competencies every Form 2 at an event has to score.", `<a class="btn" href="#/form2">Form 2s</a><a class="btn" href="#/evals">${icon("back")}Evaluations</a>`,
      `<p>For each event on the OPORD (LLABs, mostly), pick the competencies every Form 2 there has to score: +1 or −1, with a comment for each −1. The rest stay not observed (0) unless an assessor marks them. You can set an event up while its OPORD is still a draft.</p><p>Cadre and admins pick who else sets events up, the A5/8 Director for example. A Form 2 keeps the competencies it was filed with, so changing an event later doesn't change Form 2s already filed.</p>`) + missingNote()
      + `<section class="panel section"><h2>Who sets up Form 2s</h2>
        <p class="note" style="margin-top:0">They pick each event's required competencies. Cadre and admins always can.${cadre ? "" : " Cadre and admins change this list."}</p>
        <div class="f2-who">${setters.length ? setters.map((s) => { const p = P[s.profile_id], t = titles(p); return `<span class="f2-person"><b>${esc(p ? p.display_name : "An account")}</b>${t.length ? `<small>${esc(t.join(", "))}</small>` : ""}${cadre ? `<button type="button" class="linkbtn" data-unset="${s.profile_id}">Remove</button>` : ""}</span>`; }).join("") : `<span class="mut">Nobody yet, so only cadre and admins.</span>`}</div>
        ${cadre ? `<div class="toolbar" style="margin:12px 0 0"><select id="addSetter" aria-label="Add a POC who sets up Form 2s"><option value="">Add a POC…</option>${cands.map((p) => { const t = titles(p); return `<option value="${p.id}">${esc(p.display_name)}${t.length ? " · " + esc(t.join(", ")) : ""}</option>`; }).join("")}</select></div>` : ""}
      </section>
      <section class="panel section"><div class="insp-lh"><h2>${all ? "Events" : "LLABs"}</h2><label class="check"><input type="checkbox" id="allEv"${all ? " checked" : ""}> PT and other events too</label></div>
        ${soon.length ? table(soon) : `<p class="mut">Nothing on a coming OPORD yet. <a href="#/opord">OPORDs</a></p>`}
        ${past.length ? `<details class="fold"><summary><h2 class="mut" style="font-size:15px">Earlier this semester <span class="mono small">${past.length}</span></h2>${icon("chevd", "dd-c")}</summary>${table(past)}</details>` : ""}
      </section>`;
    el.querySelector("#allEv").onchange = (e) => { all = e.target.checked; draw(); };
    el.querySelectorAll("[data-plan]").forEach((b) => (b.onclick = async () => { const oe = T("opord_events").find((x) => x.id === b.dataset.plan); if (oe && (await planDialog(oe))) draw(); }));
    el.querySelectorAll("[data-unset]").forEach((b) => (b.onclick = async () => {
      try { ok(await sb.from("form2_setters").delete().eq("detachment_id", det).eq("profile_id", b.dataset.unset)); stale("form2_setters"); await need("form2_setters"); draw(); } catch (e) { toast(e.message, "err"); }
    }));
    const add = el.querySelector("#addSetter");
    if (add) add.onchange = async () => {
      if (!add.value) return;
      try { ok(await sb.from("form2_setters").insert({ detachment_id: det, profile_id: add.value })); stale("form2_setters"); await need("form2_setters"); toast("Added."); draw(); } catch (e) { toast(e.message, "err"); draw(); }
    };
  };
  draw();
}
