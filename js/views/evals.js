// Evaluations: LLAB evaluations and Form 2s in one place. The card on top is the event at hand (today's LLAB,
// or the latest or next one on the OPORD) with its Form 2 competencies; the tabs below are the numbers.
import { sb, S, need, stale, T, cadetsAll, ok, isCadre, canSeeSensitive, cadetById, termOf, defaultDet } from "../lib/data.js";
import { esc, toast, today, fmtDay, by, groupBy, AS_LEVELS, addDays, lastNames, plural, pct, f1, DAY, parseDay } from "../lib/util.js";
import { pageHead, filterBar, applyFilter, wireFilter, asTag, confirmDialog, exportRows, exportButtons, mi } from "../lib/ui.js";
import { RATING, FOLLOW, overallOf, suggestOverall, latestColors } from "../lib/calc.js";
import { OLA, ITEM, CODES, markOf, passes, sortCodes } from "../lib/form2.js";
import { scoreText, scorePill, latestBy, sortByDate, byDate } from "../lib/form2ui.js";
import { opordEventOf, opordEvents, opordsOf, eventsOf, typeOf } from "../lib/portal.js";
import { canSetUp, planOf, planDialog, reqChips, downloadPDF, startEvent } from "./form2.js";
import { icon } from "../lib/icons.js";

let tab = "board";
const st = { q: "", as: "", tier: "", school: "" };
let win = { from: "", to: "", mode: "all" };

export async function render(el, r) {
  await need("cadets", "evaluations", "eval_items", "events", "opords", "opord_events", "form2s", "form2_plans", "form2_setters");
  if (r.args[0] === "new") return formView(el, null, r.query.get("cadet"), r.query.get("event"));
  if (r.args[0]) { const ev = T("evaluations").find((e) => e.id === r.args[0]); return formView(el, ev); }
  const items = T("eval_items").filter((i) => i.active), det = defaultDet();
  const draw = () => {
    const cad = applyFilter(cadetsAll().filter((c) => c.status === "active" && canSeeSensitive(c)), st);
    const ids = new Set(cad.map((c) => c.id));
    const inWin = (d) => (!win.from || d >= win.from) && (!win.to || d <= win.to);
    const evs = T("evaluations").filter((e) => ids.has(e.cadet_id) && inWin(e.eval_date));
    const f2 = T("form2s").filter((f) => ids.has(f.cadet_id) && inWin(f.assess_date));
    const tabs = [["board", "Green / Yellow / Red"], ["heat", "By SOB"], ["form2", "Form 2s"], ["list", "Every evaluation"], ["who", "Evaluators"]];
    const WIN = [["all", "All dates"], ["3w", "Last 3 weeks"], ["term", "This semester"], ["custom", "Pick dates"]];
    el.innerHTML = pageHead("Evaluations", "LLAB evaluations and Form 2s. Each cadet's color is their latest evaluation in the dates you pick; click a name for their profile.",
      canSetUp(det) ? `<a class="btn" href="#/form2/setup">Form 2 setup</a>` : "",
      `<p><b>LLAB evaluations</b> replace the GMC LLAB Performance Evaluation form. Green meets standard, yellow is developing, red does not meet standard. When an evaluator leaves the overall color blank, it's worked out from the ratings (marked "auto"). Google Form responses can be brought in from Import.</p>
       <p><b>Form 2s</b> are the Leadership Attribute Assessment. Each event's setter (picked by cadre) chooses the competencies every Form 2 there has to score; assessors mark those +1 or −1, with a comment for each −1, and anything else they saw. +1 or better passes.</p>
       <p>Both go with an event on the OPORD, and each cadet reads their own on My record, comments included.</p>`) +
      eventCard(det) +
      `<div class="toolbar"><span class="seg" role="group" aria-label="View">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span></div>` +
      filterBar(cadetsAll().filter(canSeeSensitive), st, `<select id="win" aria-label="Dates">${WIN.map(([k, l]) => `<option value="${k}"${win.mode === k ? " selected" : ""}>${l}</option>`).join("")}</select>
        ${win.mode === "custom" ? `<input type="date" id="wf" value="${win.from}" aria-label="From"><span class="mut small">to</span><input type="date" id="wt" value="${win.to}" aria-label="To">` : ""}
        <span class="sp"></span>${exportButtons("evals", mi("", "Import Google Form responses", { href: "#/import" }))}`) + `<div id="eb"></div>`;
    wireFilter(el, st, draw);
    el.querySelector("#win").onchange = (e) => {
      const m = e.target.value;
      win = m === "3w" ? { from: addDays(today(), -21), to: "", mode: m } : m === "term" ? { from: termOf(defaultDet(), today()).start || "", to: "", mode: m } : m === "custom" ? { ...win, mode: m } : { from: "", to: "", mode: m };
      draw();
    };
    el.querySelector("#wf")?.addEventListener("change", (e) => { win.from = e.target.value; draw(); });
    el.querySelector("#wt")?.addEventListener("change", (e) => { win.to = e.target.value; draw(); });
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
    el.querySelectorAll("[data-plan]").forEach((b) => (b.onclick = async () => { const oe = T("opord_events").find((x) => x.id === b.dataset.plan); if (oe && (await planDialog(oe))) draw(); }));
    const eb = el.querySelector("#eb");
    if (tab === "form2") { eb.innerHTML = form2Tab(f2); el.querySelector("#f2pdf")?.addEventListener("click", () => downloadPDF(f2, `Form 2s ${win.mode === "all" ? "all dates" : (win.from || "") + " to " + (win.to || today())}`)); }
    else if (!evs.length) { eb.innerHTML = `<div class="panel empty">No evaluations in this range. Start one from the event card above, or import the Google Form responses on the <a href="#/import">Import page</a>.</div>`; }
    else if (tab === "heat") eb.innerHTML = heat(evs, items);
    else if (tab === "list") eb.innerHTML = list(evs, items);
    else if (tab === "who") eb.innerHTML = whoTab(evs, f2);
    else eb.innerHTML = board(cad, evs, items, f2);
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => {
      const C = cadetById();
      if (tab === "form2") return exportRows("Form 2s", [["Date", "Event", "Cadet", "AS level", "Assessor", "Score", "Result", "Required", ...CODES, "Comments"],
        ...sortByDate(f2).map((f) => { const c = C[f.cadet_id]; return [f.assess_date, f.event_label, c.last_name + ", " + c.first_name, c.as_level || "", f.assessor_label, f.score, passes(f.score) ? "Pass" : "Fail", sortCodes(f.required).join(" "), ...CODES.map((k) => markOf(f.marks, k) || ""), [...Object.entries(f.comments || {}).map(([k, v]) => `${k}: ${v}`), f.execution || ""].filter(Boolean).join(" | ")]; })], b.dataset.fmt, "Form 2s");
      exportRows("LLAB evaluations", [["Date", "Event", "Cadet", "AS level", "Evaluator", "Overall", "Follow-up", ...items.map((i) => i.code), "Did well", "Focus on", "Comments"],
        ...[...evs].sort(by((e) => e.eval_date)).map((e) => { const c = C[e.cadet_id]; return [e.eval_date, e.event_label || "", c.last_name + ", " + c.first_name, c.as_level || "", e.evaluator_label, (RATING[overallOf(e, items)] || {}).label || "", FOLLOW[e.follow_up], ...items.map((i) => (RATING[e.scores[i.code]] || {}).label || ""), e.did_well || "", e.focus_area || "", Object.entries(e.comments || {}).map(([k, v]) => `${k}: ${v}`).join(" | ")]; })], b.dataset.fmt, "Evaluations");
    }));
  };
  draw();
}

// ------------------------------------------------------------------ the event at hand
// Today's LLAB on the OPORD, else the latest of the past week, else the next one: its Form 2 competencies, what's
// been filed, and the two ways in. A setter also hears about the next LLAB that has no competencies yet.
function eventCard(det) {
  const now = today(), evs = opordEvents(det, now), ev = evs.find((e) => e.id === startEvent(evs, now));
  const can = canSetUp(det);
  // The next LLAB on an OPORD (drafts too) that nobody has set up, for whoever sets them up.
  const next = can ? opordsOf(det).filter((o) => o.week_start >= addDays(now, -6)).flatMap(eventsOf)
    .filter((e) => typeOf(e) === "LLAB" && e.event_date && e.event_date > (ev ? ev.event_date : addDays(now, -1)) && e.event_date <= addDays(now, 14) && !planOf(e))
    .sort(by((e) => e.event_date))[0] : null;
  const nudge = next ? `<p class="evc-x">${icon("flag")}<span><b>${esc(next.name)}</b> on ${esc(fmtDay(next.event_date))} has no Form 2 competencies yet.</span><button type="button" class="linkbtn" data-plan="${next.id}">Set them</button></p>` : "";
  if (!ev) return `<section class="evc none"><div class="evc-i"><span class="evc-k">No event on the OPORD this week</span><p>Form 2s, LLAB evaluations and inspections go with events on the OPORD. Once this week's OPORD is published, its LLAB shows up here.</p>${nudge}</div><div class="evc-a"><a class="btn" href="#/opord">OPORDs</a></div></section>`;
  const oe = opordEventOf(ev.id), p = planOf(oe), req = sortCodes(p ? p.required : []);
  const nF = T("form2s").filter((f) => f.event_id === ev.id).length, nE = T("evaluations").filter((e) => e.event_id === ev.id).length;
  const when = ev.event_date === now ? "Today" : ev.event_date < now ? "Most recent" : "Coming up";
  return `<section class="evc"><div class="evc-i"><span class="evc-k">${when} · ${esc(DAY[parseDay(ev.event_date).getDay()])} ${esc(fmtDay(ev.event_date))}</span><h2>${esc(ev.name)}</h2>
      <div class="f2-plan"><span class="lbl">Form 2 competencies</span>${req.length ? reqChips(req) : `<span class="mut small">None set${can ? "" : " yet"}.</span>`}${can && oe ? `<button type="button" class="linkbtn" data-plan="${oe.id}">${req.length ? "Change" : "Set them"}</button>` : ""}</div>
      <p class="evc-n">${plural(nF, "Form 2")} and ${plural(nE, "evaluation")} filed here</p>${nudge}</div>
    <div class="evc-a"><a class="btn" href="#/evals/new?event=${ev.id}">Evaluate a cadet</a><a class="btn primary" href="#/form2?event=${ev.id}">Fill out Form 2s</a></div></section>`;
}

function board(cad, evs, items, f2) {
  const col = latestColors(evs, items), F = latestBy(f2);
  // Cadets without a standard AS level get their own panel instead of dropping off the board.
  const lv = groupBy(cad.filter((c) => col[c.id]), (c) => (AS_LEVELS.includes(c.as_level) ? c.as_level : ""));
  const none = cad.filter((c) => !col[c.id]);
  const f2tag = (c) => (F[c.id] ? ` <span class="f2-s ${passes(F[c.id].score) ? "ok" : "bad"}" title="Latest Form 2: ${esc(F[c.id].event_label)}">${scoreText(F[c.id].score)}</span>` : "");
  return `<div class="grid3">${[...AS_LEVELS, ""].filter((a) => lv[a]).map((a) => {
    const g = groupBy(lv[a], (c) => col[c.id].color);
    return `<div class="panel"><h2>${a ? a + "s" : "Other cadets"}</h2>${["green", "yellow", "red"].map((k) => g[k] ? `<h3 style="margin-top:10px"><span class="chip ${RATING[k].cls}">${RATING[k].label}</span> ${g[k].length}</h3>${g[k].sort(by((c) => c.last_name)).map((c) => `<a href="#/cadet/${c.id}" style="display:block;padding:2px 0">C/${esc(c.last_name)}${f2tag(c)}${col[c.id].ev.follow_up !== "none" ? ' <span class="tag warn">follow-up</span>' : ""}</a>`).join("")}` : "").join("")}</div>`;
  }).join("")}</div>${f2.length ? `<p class="note">The number after a name is that cadet's latest Form 2 score in this range (+1 or better passes).</p>` : ""}${none.length ? `<p class="note">No evaluation in this range: ${esc(lastNames(none).join("; "))}.</p>` : ""}`;
}

function heat(evs, items) {
  return `<div class="panel tablewrap"><p class="note">Share of evaluations at each level, not counting "not observed". Use it to see which skills the class as a whole needs more time on.</p><table class="t heat"><thead><tr><th>SOB / trait</th><th class="num">Observed</th>${["green", "yellow", "red"].map((k) => `<th class="num">${RATING[k].label}</th>`).join("")}<th class="num">Not observed</th></tr></thead><tbody>
  ${items.map((i) => {
    const v = evs.map((e) => e.scores[i.code]).filter(Boolean);
    const obs = v.filter((x) => x !== "not_observed");
    const p = (k) => obs.length ? obs.filter((x) => x === k).length / obs.length : 0;
    const cell = (k) => { const x = p(k); return `<td class="h num" style="background:color-mix(in srgb,var(--${k === "green" ? "green" : k === "yellow" ? "yellow" : "red"}) ${Math.round(x * 45)}%,transparent)">${obs.length ? Math.round(x * 100) + "%" : ""}</td>`; };
    return `<tr><td><b>${esc(i.code)}</b> <span class="mut small">${i.kind === "sob" ? esc(i.label) : ""}</span></td><td class="num">${obs.length}</td>${cell("green")}${cell("yellow")}${cell("red")}<td class="num mut">${v.length - obs.length}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

function list(evs, items) {
  const C = cadetById();
  return `<div class="panel tablewrap"><table class="t"><thead><tr><th>Date</th><th>Cadet</th><th>Event</th><th>Evaluator</th><th>Overall</th><th>Follow-up</th><th>Focus on</th></tr></thead><tbody>
  ${[...evs].sort(by((e) => e.eval_date + e.created_at)).reverse().map((e) => { const c = C[e.cadet_id], o = overallOf(e, items); return `<tr data-href="#/evals/${e.id}"><td class="nowrap">${esc(fmtDay(e.eval_date))}</td><td><a href="#/cadet/${c.id}" title="Open C/${esc(c.last_name)}'s profile"><b>C/${esc(c.last_name)}</b></a> ${asTag(c)}</td><td>${esc(e.event_label || "")}</td><td>${esc(e.evaluator_label)}</td><td>${o ? `<span class="chip ${RATING[o].cls}">${RATING[o].label}</span>${e.overall ? "" : ' <span class="mut small">auto</span>'}` : ""}</td><td>${e.follow_up === "none" ? "" : `<span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${e.follow_up}</span>`}</td><td class="small">${esc((e.focus_area || "").slice(0, 120))}</td></tr>`; }).join("")}</tbody></table></div>`;
}

function whoTab(evs, f2) {
  const g = groupBy(evs, (e) => e.evaluator_label), h = groupBy(f2, (f) => f.assessor_label);
  const names = [...new Set([...Object.keys(g), ...Object.keys(h)])].sort((a, b) => ((h[b] || []).length + (g[b] || []).length) - ((h[a] || []).length + (g[a] || []).length));
  const lastOf = (k) => [...(g[k] || []).map((e) => e.eval_date), ...(h[k] || []).map((f) => f.assess_date)].sort().pop();
  return `<div class="panel tablewrap"><table class="t"><thead><tr><th>Evaluator</th><th class="num">Evaluations</th><th class="num">Form 2s</th><th class="num">Cadets</th><th>Latest</th></tr></thead><tbody>
  ${names.map((k) => `<tr><td><b>${esc(k)}</b></td><td class="num">${(g[k] || []).length}</td><td class="num">${(h[k] || []).length}</td><td class="num">${new Set([...(g[k] || []), ...(h[k] || [])].map((e) => e.cadet_id)).size}</td><td>${esc(fmtDay(lastOf(k)))}</td></tr>`).join("")}</tbody></table></div>`;
}

// ------------------------------------------------------------------ Form 2 numbers
function form2Tab(f2) {
  if (!f2.length) return `<div class="panel empty">No Form 2s in this range. Fill them out from the event card above.</div>`;
  const C = cadetById(), L = latestBy(f2), byC = groupBy(f2, (f) => f.cadet_id);
  const pass = f2.filter((f) => passes(f.score)).length, avg = f2.reduce((a, f) => a + f.score, 0) / f2.length;
  const negs = CODES.map((k) => [k, f2.filter((f) => markOf(f.marks, k) < 0).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const people = Object.keys(byC).filter((id) => C[id]).map((id) => ({ c: C[id], list: sortByDate(byC[id]), last: L[id] }))
    .sort((a, b) => a.last.score - b.last.score || a.c.last_name.localeCompare(b.c.last_name));
  const tile = (label, big, sub, cls = "") => `<div class="pk-t ${cls}"><span>${label}</span><b>${big}</b><small>${sub}</small></div>`;
  const share = (n, d, v) => `<td class="h num" style="background:color-mix(in srgb,var(--${v > 0 ? "green" : "red"}) ${d ? Math.round((n / d) * 45) : 0}%,transparent)">${d ? Math.round((n / d) * 100) + "%" : ""}</td>`;
  return `<div class="pk">${tile("Form 2s", String(f2.length), `on ${plural(people.length, "cadet")}`)}${tile("Passed", pct(pass / f2.length), `${pass} of ${f2.length} at +1 or better`, pass < f2.length / 2 ? "warn" : "")}
      ${tile("Average score", f1(avg), "out of −5 to +5")}${negs.length ? tile("Most −1s", esc(negs[0][0]), `${esc(ITEM[negs[0][0]].airman)}: ${plural(negs[0][1], "time")}`) : tile("−1s", "0", "None in this range")}</div>
    <div class="grid2 f2-grid">
      <section class="panel tablewrap"><h2>By cadet</h2><p class="note">Lowest latest score first.</p><table class="t"><thead><tr><th>Cadet</th><th class="num">Form 2s</th><th>Latest</th><th class="num">Average</th><th>−1s</th></tr></thead><tbody>
        ${people.map(({ c, list: l, last }) => { const n = {}; l.forEach((f) => CODES.forEach((k) => { if (markOf(f.marks, k) < 0) n[k] = (n[k] || 0) + 1; })); return `<tr data-href="#/cadet/${c.id}"><td><b>C/${esc(c.last_name)}</b> ${asTag(c)}</td><td class="num">${l.length}</td><td><a href="#/form2/${last.id}" title="${esc(last.event_label)}" data-peek>${scorePill(last)}</a></td><td class="num">${f1(l.reduce((a, f) => a + f.score, 0) / l.length)}</td><td class="small">${esc(Object.entries(n).map(([k, v]) => (v > 1 ? `${k} ×${v}` : k)).join(", "))}</td></tr>`; }).join("")}</tbody></table></section>
      <section class="panel tablewrap"><h2>By competency</h2><p class="note">How often each was marked +1 or −1, out of the Form 2s that marked it. Required means an event's setup asked for it.</p><table class="t heat"><thead><tr><th>Competency</th><th class="num">Marked</th><th class="num">+1</th><th class="num">−1</th><th class="num">Required</th></tr></thead><tbody>
        ${OLA.map((g) => `<tr class="f2-ar"><td colspan="5">${esc(g.name)}</td></tr>` + g.items.map((i) => { const m = f2.filter((f) => markOf(f.marks, i.code)), up = m.filter((f) => markOf(f.marks, i.code) > 0).length, rq = f2.filter((f) => (f.required || []).includes(i.code)).length; return `<tr><td><b>${i.code}</b> <span class="small">${esc(i.airman)}</span></td><td class="num">${m.length || `<span class="mut">0</span>`}</td>${share(up, m.length, 1)}${share(m.length - up, m.length, -1)}<td class="num">${rq || ""}</td></tr>`; }).join("")).join("")}
      </tbody></table></section>
    </div>
    <section class="panel tablewrap"><div class="insp-lh"><h2>Every Form 2</h2><span class="mut small">${plural(f2.length, "Form 2")}</span><span class="sp"></span><button type="button" class="btn" id="f2pdf">Download PDF</button></div>
      <table class="t"><thead><tr><th>Date</th><th>Cadet</th><th>Event</th><th>Assessor</th><th>Score</th><th>−1s</th></tr></thead><tbody>
      ${[...f2].sort((a, b) => byDate(b, a)).map((f) => { const c = C[f.cadet_id]; return c ? `<tr data-href="#/form2/${f.id}"><td class="nowrap">${esc(fmtDay(f.assess_date))}</td><td><a href="#/cadet/${c.id}"><b>C/${esc(c.last_name)}</b></a> ${asTag(c)}</td><td>${esc(f.event_label)}</td><td class="small">${esc(f.assessor_label)}</td><td>${scorePill(f)}</td><td class="small">${esc(CODES.filter((k) => markOf(f.marks, k) < 0).join(", "))}</td></tr>` : ""; }).join("")}</tbody></table></section>`;
}

// ------------------------------------------------------------------ form
// An evaluation goes with an event on the OPORD: picking it fills in the date, the event's name and its GMC SOBs.
// Evaluations from before that (or imported) keep the event and date they were saved with.
function formView(el, ev, preCadet, preEvent) {
  const items = T("eval_items").filter((i) => i.active || (ev && ev.scores[i.code]));
  const pick = ev ? ev.cadet_id : preCadet;
  const cad = cadetsAll().filter((c) => (c.status === "active" || c.id === pick) && canSeeSensitive(c)).sort(by((c) => c.last_name + c.first_name));
  const mine = !ev || ev.evaluator_id === S.me.id || isCadre();
  const v = (k) => esc(ev ? ev[k] || "" : "");
  const det = defaultDet(), evs = opordEvents(det, today(), ev ? ev.event_id : preEvent);
  const evSel = ev ? ev.event_id || "" : evs.some((e) => e.id === preEvent) ? preEvent : startEvent(evs);
  const sobOf = (id) => { const oe = id && opordEventOf(id); return oe ? (oe.details || {}).sob_gmc || "" : ""; };
  const rate = (code) => `<span class="stat-row" role="radiogroup" aria-label="${esc(code)}">${Object.entries(RATING).map(([k, r]) => `<label class="check" style="gap:4px;margin-right:6px"><input type="radio" name="s_${esc(code)}" value="${k}"${ev && ev.scores[code] === k ? " checked" : ""}${!ev && k === "not_observed" ? " checked" : ""}><span class="chip ${r.cls}">${r.label}</span></label>`).join("")}</span>`;
  // An evaluation saved before events were tied to the OPORD (or whose event left the OPORD) keeps its own as the first choice.
  const asSaved = ev && !evs.some((e) => e.id === ev.event_id);
  const evOpts = `${asSaved ? `<option value="${ev.event_id || ""}" selected>${esc(ev.event_label || "No event")} · ${esc(fmtDay(ev.eval_date))} (as saved)</option>` : evs.length ? "" : `<option value="">No events on a published OPORD lately</option>`}${evs.map((e) => `<option value="${e.id}"${!asSaved && e.id === evSel ? " selected" : ""}>${esc(e.name)} · ${esc(fmtDay(e.event_date))}</option>`).join("")}`;
  el.innerHTML = `<div class="ph"><div><h1>${ev ? "Evaluation" : "New evaluation"}</h1><p>${ev ? `By ${esc(ev.evaluator_label)}, ${esc(fmtDay(ev.eval_date))}.` : `Evaluator: ${esc(S.me.display_name)}.`} Green meets standard, Yellow is developing, Red does not meet standard. The cadet reads this on their My record page, comments included.</p></div><div class="toolbar" style="margin:0"><span id="profLink"></span><a class="btn" href="#/evals">${icon("back")}Evaluations</a></div></div>
    <form id="evf" class="panel"><div class="form">
      <label class="f">Cadet<select name="cadet_id" required><option value="">Choose a cadet</option>${cad.map((c) => `<option value="${c.id}"${pick === c.id ? " selected" : ""}>${esc(c.last_name)}, ${esc(c.first_name)} (${esc(c.as_level || "")})</option>`).join("")}</select></label>
      <label class="f">Event on the OPORD<select name="event_id"${asSaved ? "" : " required"}>${evOpts}</select></label>
      <label class="f wide">Primary SOBs for this LLAB<input type="text" name="sob_focus" value="${ev ? v("sob_focus") : esc(sobOf(evSel))}" placeholder="7.1-7.6, 8.1-8.2"></label>
    </div>
    ${!ev && !evs.length ? `<p class="note">Evaluations go with an event on the OPORD. Once this week's OPORD is published, its LLAB is here. <a href="#/opord">OPORDs</a></p>` : ""}
    <h2 style="margin-top:8px">SOBs</h2><table class="t"><tbody>${items.filter((i) => i.kind === "sob").map((i) => `<tr><td style="width:46%"><b>${esc(i.code)}</b> ${esc(i.label)}</td><td>${rate(i.code)}</td></tr>`).join("")}</tbody></table>
    <h2 style="margin-top:20px">Traits</h2><table class="t"><tbody>${items.filter((i) => i.kind === "trait").map((i) => `<tr><td style="width:22%"><b>${esc(i.label)}</b></td><td>${rate(i.code)}<textarea name="c_${esc(i.code)}" placeholder="Comments on ${esc(i.label.toLowerCase())}" style="margin-top:6px;min-height:46px">${esc(ev ? (ev.comments || {})[i.code] || "" : "")}</textarea></td></tr>`).join("")}</tbody></table>
    <div class="form" style="margin-top:18px">
      <label class="f wide">What did this cadet do particularly well?<textarea name="did_well">${v("did_well")}</textarea></label>
      <label class="f wide">One area this cadet should focus on developing<textarea name="focus_area">${v("focus_area")}</textarea></label>
      <label class="f">POC follow-up<select name="follow_up">${Object.entries(FOLLOW).map(([k, l]) => `<option value="${k}"${ev && ev.follow_up === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="f">Overall<select name="overall"><option value="">Work it out from the ratings</option>${["green", "yellow", "red"].map((k) => `<option value="${k}"${ev && ev.overall === k ? " selected" : ""}>${RATING[k].label}</option>`).join("")}</select><span class="mut small" id="sugg"></span></label>
      <label class="f wide">Additional comments<textarea name="additional">${v("additional")}</textarea></label>
    </div>
    ${mine ? `<div class="toolbar"><button class="btn primary" type="submit"${!ev && !evs.length ? " disabled" : ""}>${ev ? "Save changes" : "Submit evaluation"}</button>${ev ? `<button class="btn danger" type="button" id="del">Delete</button>` : ""}<a class="btn" href="#/evals">Cancel</a></div>` : `<p class="mut">Only the evaluator or cadre can change this evaluation.</p>`}
    </form>`;
  const f = el.querySelector("#evf");
  const collect = () => {
    const fd = new FormData(f), scores = {}, comments = {};
    items.forEach((i) => { const s = fd.get("s_" + i.code); if (s) scores[i.code] = s; const c = (fd.get("c_" + i.code) || "").trim(); if (c) comments[i.code] = c; });
    const g = (k) => (fd.get(k) || "").trim() || null;
    // The event fills in the name and date; an old evaluation left on its saved event keeps both.
    const e = T("events").find((x) => x.id === fd.get("event_id"));
    const when = e ? { event_id: e.id, event_label: e.name, eval_date: e.event_date } : ev ? { event_id: ev.event_id || null, event_label: ev.event_label, eval_date: ev.eval_date } : {};
    if (S.missing.form2) delete when.event_id; // the column comes with the Form 2 database update
    return { cadet_id: fd.get("cadet_id"), ...when, sob_focus: g("sob_focus"), scores, comments, did_well: g("did_well"), focus_area: g("focus_area"), follow_up: fd.get("follow_up") || "none", overall: fd.get("overall") || null, additional: g("additional") };
  };
  const sugg = () => { const s = suggestOverall(collect(), items); el.querySelector("#sugg").textContent = s ? `From the ratings: ${RATING[s].label}` : ""; };
  f.addEventListener("change", sugg); sugg();
  // A new evaluation's SOBs follow the event picked, unless someone typed their own.
  let typed = !!(ev && ev.sob_focus);
  f.sob_focus.addEventListener("input", () => (typed = true));
  f.event_id.addEventListener("change", () => { if (!typed) f.sob_focus.value = sobOf(f.event_id.value); });
  // A link to the cadet's profile: every evaluation, PFRA, attendance and comment in one place.
  const prof = () => { const c = T("cadets").find((x) => x.id === f.cadet_id.value); el.querySelector("#profLink").innerHTML = c ? `<a class="btn" href="#/cadet/${c.id}">C/${esc(c.last_name)}'s profile</a>` : ""; };
  f.cadet_id.addEventListener("change", prof); prof();
  if (!mine) { f.querySelectorAll("input,select,textarea").forEach((i) => (i.disabled = true)); return; }
  f.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });
  const btn = f.querySelector("[type=submit]");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const row = collect();
    if (!row.cadet_id) return toast("Choose a cadet.", "err");
    if (!row.eval_date) return toast("Pick the event on the OPORD.", "err");
    btn.disabled = true;
    try {
      if (ev) ok(await sb.from("evaluations").update(row).eq("id", ev.id));
      else ok(await sb.from("evaluations").insert({ ...row, evaluator_id: S.me.id, evaluator_label: S.me.display_name }));
      stale("evaluations"); await need("evaluations");
      toast(ev ? "Saved." : "Evaluation submitted.");
      if (ev) location.hash = "#/evals";
      else {
        // A fresh form for the next cadet, on the same event.
        const id = f.event_id.value, next = `#/evals/new?event=${id}`;
        if (location.hash === next) formView(el, null, null, id); else location.hash = next;
        scrollTo(0, 0);
      }
    } catch (x) { toast(x.message, "err"); btn.disabled = false; }
  };
  const del = el.querySelector("#del");
  if (del) del.onclick = async () => { if (await confirmDialog("Delete this evaluation?", "This cannot be undone.")) { try { ok(await sb.from("evaluations").delete().eq("id", ev.id)); stale("evaluations"); location.hash = "#/evals"; } catch (x) { toast(x.message, "err"); } } };
}
