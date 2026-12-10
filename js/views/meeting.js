// Staff meeting: the weekly Ops debrief and wing staff, run live from the site.
// Same order as the detachment's slides (overview, OPORD, attendance, discipline, inspections, evaluations,
// debrief, AARs, upcoming week, roadblocks, questions), plus PFRA. Every name, event, bar and
// number opens its details in a side panel, on the page and in full screen, so cadre can dig in
// while it's being briefed. The same content still exports as an editable PowerPoint and prints as slides.
import { sb, S, need, T, ok, defaultDet, settingsFor, multiDet, detName, canSeeSensitive, sameTerm, termOf } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, by, groupBy, pct, fs, signed, plural, AS_LEVELS, lastNames } from "../lib/util.js";
import { pageHead, menu, mi } from "../lib/ui.js";
import { CONFIG } from "../config.js";
import { attKey, ATT, ATTENDED, latestColors, pfaSummary, eventApplies, attendanceStats, ladderAction, overallOf, RATING, belowGoal } from "../lib/calc.js";
import { ladderData } from "./attendance.js";
import { opordOf, opordFor, eventsOf, signupCounts } from "../lib/portal.js";
import { discDialog } from "./discipline.js";
import { buildDeck } from "../lib/pptx.js";
import { uniformName, marksText, markShort, resultPill } from "../lib/inspect.js";
import { icon } from "../lib/icons.js";

const PPTX_SRC = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";
const PPTX_SRI = "sha384-Cck14aA9cifjYolcnjebXRfWGkz5ltHMBiG4px/j8GS+xQcb7OhNQWZYyWjQ+UwQ";
let pptxLib = null;
const loadPptx = () => (pptxLib ||= new Promise((res, rej) => {
  if (window.PptxGenJS) return res(window.PptxGenJS);
  const s = Object.assign(document.createElement("script"), { src: PPTX_SRC, integrity: PPTX_SRI, crossOrigin: "anonymous" });
  s.onload = () => (window.PptxGenJS ? res(window.PptxGenJS) : rej(new Error("The PowerPoint library didn't start.")));
  s.onerror = () => { pptxLib = null; s.remove(); rej(new Error("Couldn't load the PowerPoint library. Check your connection and try again.")); };
  document.head.appendChild(s);
}));

const SECTIONS = [
  ["overview", "Overview"], ["opord", "OPORD"], ["attendance", "Attendance"], ["discipline", "Discipline"],
  ["inspections", "Inspections"], ["evals", "Evaluations"], ["pfra", "PFRA"], ["debrief", "Ops debrief"], ["aar", "AARs"],
  ["upcoming", "Upcoming week"], ["roadblocks", "Roadblocks"], ["other", "Other business"], ["questions", "Questions"],
];
const TITLE = Object.fromEntries(SECTIONS);
const EDITABLE = ["overview", "debrief", "aar", "upcoming", "roadblocks", "other"];
const ROADBLOCKS = "A1\nA2\nA3\nA4/7\nA5/8\nA9\nWing Staff";
const DEBRIEF = [["strengths", "Strengths"], ["weaknesses", "Weaknesses"], ["lessons", "Lessons learned / action items"], ["highlights", "Highlights: issues and honorable mentions"], ["sob", "GMC SOB evaluation"], ["wellness", "Wellness"], ["notes", "Further notes"]];

// Kept between visits to the page.
let ws = null, at = "overview", evMode = "week", attTab = "ladder", choosing = false;
const logged = []; // observations added during this meeting

const lines = (t) => String(t || "").split(/\n+/).map((s) => s.trim().replace(/^[-•*●]\s*/, "")).filter(Boolean);
const footUnit = () => CONFIG.UNIT_LINE.toUpperCase().replace("AFROTC", "AIR FORCE ROTC");
const cdt = (c) => "C/" + c.last_name;
const isTyping = (t) => !!(t && t.closest && t.closest("input,textarea,select,[contenteditable]"));

export async function render(el) {
  await need("cadets", "events", "attendance", "evaluations", "eval_items", "discipline", "pfa_tests", "pfa_results", "weekly_reports", "det_settings", "schedule_items", "opords", "opord_events", "cadet_notes", "inspections");
  if (!ws) ws = weekStart(addDays(today(), -3));
  const det = defaultDet();
  let X, D, counts = {}, editing = null, stack = [];

  // ---- talking points: typed here, saved per week for every staff member. A save sends only the parts changed
  // here, merged into a fresh copy of the week, so two people typing in different sections keep both. base is the
  // week as last loaded or saved; saves run one at a time, so switching weeks waits for the one in flight.
  let pend = null, tm = null, base = {}, saving = Promise.resolve();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const setSaved = (t) => { const s = el.querySelector("#saved"); if (s) s.textContent = t; };
  const flush = () => (saving = saving.then(async () => {
    clearTimeout(tm); if (!pend) return;
    const p = pend; pend = null;
    try {
      const cur = ok(await sb.from("weekly_reports").select("data").eq("detachment_id", det).eq("week_start", p.ws).maybeSingle());
      const mine = Object.keys(p.data).filter((k) => !same(p.data[k], p.base[k]));
      const data = { ...(cur?.data || {}), ...Object.fromEntries(mine.map((k) => [k, p.data[k]])) };
      const row = ok(await sb.from("weekly_reports").upsert({ detachment_id: det, week_start: p.ws, title: data.title || null, data, updated_by: S.me.id }, { onConflict: "detachment_id,week_start" }).select().single());
      const i = S.t.weekly_reports.findIndex((r) => r.detachment_id === det && r.week_start === p.ws);
      if (i >= 0) S.t.weekly_reports[i] = row; else S.t.weekly_reports.push(row);
      if (p.ws === ws) {
        // Take in what others saved, in the parts not touched here since.
        for (const k of Object.keys(data)) if (!mine.includes(k) && same(D[k], p.base[k])) D[k] = JSON.parse(JSON.stringify(data[k]));
        base = { ...p.base, ...JSON.parse(JSON.stringify(data)) };
      }
      setSaved("Saved");
    } catch (e) { setSaved(""); toast(e.message, "err"); }
  }));
  const queue = () => { pend = { ws, base, data: JSON.parse(JSON.stringify(D)) }; setSaved("Saving…"); clearTimeout(tm); tm = setTimeout(flush, 800); };

  const load = () => {
    X = ctx(det);
    const r = T("weekly_reports").find((x) => x.detachment_id === det && x.week_start === ws);
    D = JSON.parse(JSON.stringify((r && r.data) || {}));
    if (!D.aars && D.aar) D.aars = [{ title: "AAR", body: D.aar }];
    D.aars ||= []; D.other ||= []; D.skip ||= [];
    if (D.roadblocks == null) D.roadblocks = ROADBLOCKS;
    base = JSON.parse(JSON.stringify(D));
    counts = {};
    const w = ws;
    [X.opNow, X.opNext].filter(Boolean).forEach((o) => signupCounts(o.id).then((c) => {
      if (w !== ws || !el.isConnected) return;
      Object.assign(counts, c);
      if (at === "opord") drawStage();
      if (stack[stack.length - 1]?.k === "oe") drawDr();
    }));
  };
  load();

  const help = `<p>The sections follow the Ops debrief and wing staff slides. Pick the week being debriefed at the top; the title, OPORD numbers and the upcoming week follow it.</p>
    <p><b>Everything is clickable.</b> A name opens that cadet's semester at a glance (attendance, PFRA, evaluations, discipline, observations), and you can log an observation from there. An event opens who was there and who wasn't. Bars and counts open the cadets behind them.</p>
    <p><b>Talking points</b> (strengths, weaknesses, AARs, roadblocks…) are typed with <b>Edit</b> on each section and saved for every staff member. <b>Present</b> goes full screen; the arrow keys move between sections. The PowerPoint and print versions are under <b>More</b>.</p>`;
  el.innerHTML = `<div class="mt-page">${pageHead("Staff meeting", "The weekly Ops debrief and wing staff, built from this week's data. Click any name, event or number for the details.", "", help)}
    <div class="mt" id="mt">
      <div class="mt-top">
        <div class="mt-wk"><button class="btn small" id="prev" title="Previous week" aria-label="Previous week">${icon("chevl")}</button><div class="mt-wkl" id="wkl"></div><button class="btn small" id="next" title="Next week" aria-label="Next week">${icon("chev")}</button>
          <input type="date" id="wk" class="mt-date mt-hide" value="${ws}" title="Go to the week of a date" aria-label="Go to the week of a date"></div>
        <span class="sp"></span><span class="mut small mt-hide" id="saved"></span>
        <span class="mt-hide">${menu("More", mi('id="choose"', "Choose sections") + "<hr>" + mi('id="pptx"', "Download PowerPoint") + mi('id="print"', "Print slides / save as PDF"))}</span>
        <button class="btn primary" id="present">Present</button><button class="btn mt-exit" id="exit">Exit full screen</button>
      </div>
      <div class="mt-body"><nav class="mt-nav" id="nav" aria-label="Sections"></nav><section class="mt-stage" id="stage" aria-live="polite"></section></div>
      <aside class="mt-dr" id="dr" hidden></aside>
      <div class="deck mt-print" id="printDeck"></div>
    </div></div>`;
  const root = el.querySelector("#mt");

  const shown = () => SECTIONS.filter(([k]) => k === "overview" || !D.skip.includes(k));
  const go = (k) => { if (editing && editing !== k) { editing = null; flush(); } at = k; drawNav(); drawStage(); root.querySelector("#stage").scrollTop = 0; };
  const step = (n) => { const v = shown(), i = v.findIndex(([k]) => k === at); const j = Math.max(0, Math.min(v.length - 1, (i < 0 ? 0 : i) + n)); if (v[j][0] !== at) go(v[j][0]); };

  const drawTop = () => {
    root.querySelector("#wkl").innerHTML = `<b>${X.nNow != null ? `OPORD ${X.nNow}` : "Week of"}</b><span>${esc(fmtDay(ws))} – ${esc(fmtDayY(X.we))}</span>`;
    root.querySelector("#wk").value = ws;
    const r = T("weekly_reports").find((x) => x.detachment_id === det && x.week_start === ws);
    setSaved(r && r.updated_at ? "Saved" : "");
  };
  const drawNav = () => {
    const H = heads(X, D), v = shown();
    root.querySelector("#nav").innerHTML = (choosing ? `<p class="mt-nh">Untick what to leave out this week</p>` : "") + SECTIONS.map(([k, t]) => {
      const off = k !== "overview" && D.skip.includes(k);
      if (off && !choosing) return "";
      const n = String(v.findIndex(([x]) => x === k) + 1).padStart(2, "0");
      return choosing
        ? `<label class="mt-ni pick"><input type="checkbox" data-pick="${k}"${off ? "" : " checked"}${k === "overview" ? " disabled" : ""}><span>${esc(t)}</span><em></em></label>`
        : `<button type="button" class="mt-ni${k === at ? " on" : ""}" data-go="${k}"><i>${n}</i><span>${esc(t)}</span><em class="${H[k] && H[k].bad ? "bad" : ""}">${esc((H[k] && H[k].b) || "")}</em></button>`;
    }).join("") + (choosing ? `<button type="button" class="btn small mt-done" id="chooseDone">Done</button>` : "");
  };
  const drawStage = () => {
    const v = shown();
    if (!v.some(([k]) => k === at)) at = "overview";
    const i = v.findIndex(([k]) => k === at);
    const sec = SECTION_VIEWS[at](X, D, { editing: editing === at, counts });
    root.querySelector("#stage").innerHTML = `<header class="mt-sh"><div class="mt-tt"><h2>${esc(sec.title || TITLE[at])}</h2>${sec.sub ? `<span class="mt-ctx">${esc(sec.sub)}</span>` : ""}</div><span class="sp"></span>${sec.tools || ""}${EDITABLE.includes(at) ? `<button type="button" class="btn small mt-ed${editing === at ? " primary" : ""}" data-edit="${at}">${editing === at ? "Done" : at === "overview" ? "Edit title" : "Edit"}</button>` : ""}</header>
      <div class="mt-sb">${sec.body}</div>
      <footer class="mt-sf"><b>${esc(footUnit())}</b><i>“${esc(CONFIG.MOTTO.toUpperCase())}”</i><span class="sp"></span><span class="mt-pg"><button type="button" data-step="-1" aria-label="Previous section"${i <= 0 ? " disabled" : ""}>${icon("chevl")}</button>${i + 1} / ${v.length}<button type="button" data-step="1" aria-label="Next section"${i >= v.length - 1 ? " disabled" : ""}>${icon("chev")}</button></span></footer>`;
  };
  const drawAll = () => { drawTop(); drawNav(); drawStage(); drawDr(); };

  // ---- the side panel: a stack, so a name opened from an event can go back to the event
  const drawDr = () => {
    const dr = root.querySelector("#dr");
    if (!stack.length) { dr.hidden = true; dr.innerHTML = ""; return; }
    const v = stack[stack.length - 1];
    const body = DRAWERS[v.k](X, v, counts);
    if (!body) { stack.pop(); drawDr(); return; }
    const i = v.list ? v.list.indexOf(v.id) : -1;
    const nav = v.list && v.list.length > 1 && i >= 0 ? `<span class="mt-drn"><button type="button" data-drstep="-1" aria-label="Previous"${i <= 0 ? " disabled" : ""}>${icon("chevl")}</button>${i + 1} of ${v.list.length}<button type="button" data-drstep="1" aria-label="Next"${i >= v.list.length - 1 ? " disabled" : ""}>${icon("chev")}</button></span>` : "";
    dr.hidden = false;
    dr.innerHTML = `<div class="mt-drh">${stack.length > 1 ? `<button type="button" class="linkbtn" data-dr="back">${icon("back")}Back</button>` : ""}${nav}<span class="sp"></span><button type="button" class="mt-x" data-dr="close" aria-label="Close">${icon("x")}</button></div><div class="mt-drb">${body}</div>`;
    const f = dr.querySelector("form[data-obs]");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const body = f.body.value.trim(); if (!body) return;
      const c = T("cadets").find((x) => x.id === f.dataset.obs);
      f.querySelector("button").disabled = true;
      try {
        S.t.cadet_notes.push(ok(await sb.from("cadet_notes").insert({ cadet_id: c.id, body, source: S.me.display_name }).select().single()));
        logged.push({ c, body, ws });
        drawDr(); if (at === "questions") drawStage();
        const msg = root.querySelector("#dr .mt-ok"); if (msg) msg.textContent = "Saved to the profile.";
      } catch (err) { toast(err.message, "err"); f.querySelector("button").disabled = false; }
    };
  };

  // ---- one click handler for the whole meeting
  root.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-cadet],[data-event],[data-oe],[data-item],[data-insp],[data-bin],[data-go],[data-dr],[data-drstep],[data-edit],[data-seg],[data-step],[data-add],[data-del],#chooseDone,#addDisc");
    if (!t || !root.contains(t)) return;
    const fromDr = !!t.closest("#dr");
    const open = (v) => { if (!fromDr) stack = []; stack.push(v); drawDr(); };
    if (t.dataset.cadet) {
      const box = t.closest("[data-list]");
      const list = box ? [...new Set([...box.querySelectorAll("[data-cadet]")].map((b) => b.dataset.cadet))] : null;
      open({ k: "cadet", id: t.dataset.cadet, list });
    } else if (t.dataset.event) open({ k: "event", id: t.dataset.event });
    else if (t.dataset.oe) open({ k: "oe", id: t.dataset.oe });
    else if (t.dataset.item) open({ k: "item", id: t.dataset.item, mode: evMode });
    else if (t.dataset.insp) open({ k: "insp", id: t.dataset.insp });
    else if (t.dataset.bin) open({ k: "bin", id: +t.dataset.bin });
    else if (t.dataset.go) go(t.dataset.go);
    else if (t.dataset.step) step(+t.dataset.step);
    else if (t.dataset.dr === "close") { stack = []; drawDr(); }
    else if (t.dataset.dr === "back") { stack.pop(); drawDr(); }
    else if (t.dataset.drstep) { const v = stack[stack.length - 1]; const j = v.list.indexOf(v.id) + +t.dataset.drstep; if (v.list[j]) { v.id = v.list[j]; drawDr(); } }
    else if (t.dataset.seg) { const [k, val] = t.dataset.seg.split(":"); if (k === "ev") evMode = val; else attTab = val; drawStage(); if (k === "ev") drawNav(); }
    else if (t.dataset.edit) {
      editing = editing === t.dataset.edit ? null : t.dataset.edit;
      if (!editing) await flush();
      drawNav(); drawStage();
      if (editing) root.querySelector("#stage [data-k], #stage [data-blk]")?.focus();
    }
    else if (t.dataset.add) { D[t.dataset.add].push({ title: t.dataset.add === "aars" ? "AAR" : "", body: "" }); queue(); drawStage(); const l = root.querySelectorAll(`#stage [data-blk^="${t.dataset.add}:"][data-f="title"]`); l[l.length - 1]?.select(); }
    else if (t.dataset.del) { const [k, i] = t.dataset.del.split(":"); D[k].splice(+i, 1); queue(); drawStage(); }
    else if (t.id === "chooseDone") { choosing = false; await flush(); drawNav(); drawStage(); }
    else if (t.id === "addDisc") { if (await discDialog(null)) { drawNav(); drawStage(); } }
  });
  // Typing in a section's talking points.
  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.k) { D[t.dataset.k] = t.value; queue(); }
    else if (t.dataset.blk) { const [k, i] = t.dataset.blk.split(":"); D[k][+i][t.dataset.f] = t.value; queue(); }
  });
  root.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.pick) { D.skip = D.skip.filter((k) => k !== t.dataset.pick); if (!t.checked) D.skip.push(t.dataset.pick); queue(); }
  });

  // ---- week, present, more
  const setWeek = async (w) => { await flush(); ws = weekStart(w || today()); editing = null; stack = []; load(); drawAll(); };
  root.querySelector("#prev").onclick = () => setWeek(addDays(ws, -7));
  root.querySelector("#next").onclick = () => setWeek(addDays(ws, 7));
  root.querySelector("#wk").onchange = (e) => setWeek(e.target.value);
  root.querySelector("#choose").onclick = () => { choosing = true; drawNav(); };
  root.querySelector("#present").onclick = async () => {
    root.classList.add("air");
    try { await root.requestFullscreen?.(); } catch { /* the overlay still fills the window */ }
  };
  const leave = () => { root.classList.remove("air"); if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {}); };
  root.querySelector("#exit").onclick = leave;
  root.onfullscreenchange = () => { if (document.fullscreenElement !== root) root.classList.remove("air"); };
  root.querySelector("#print").onclick = () => { root.querySelector("#printDeck").innerHTML = specs(X, D).map(toHtml).join(""); setTimeout(() => window.print(), 50); };
  root.querySelector("#pptx").onclick = async () => {
    toast("Building the PowerPoint…");
    try {
      const deck = buildDeck(await loadPptx(), specs(X, D), { unit: footUnit(), motto: CONFIG.MOTTO.toUpperCase(), title: `Staff meeting, week of ${fmtDayY(ws)}` });
      await deck.writeFile({ fileName: `Staff meeting ${ws}.pptx` });
      toast("PowerPoint downloaded.");
    } catch (err) { toast(err.message || String(err), "err"); }
  };

  const keys = (e) => {
    if (!root.isConnected) { document.removeEventListener("keydown", keys); return; }
    if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { if (stack.length) { e.preventDefault(); stack = []; drawDr(); } else if (root.classList.contains("air")) leave(); return; }
    if (["ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && root.classList.contains("air"))) { e.preventDefault(); step(1); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); step(-1); }
  };
  document.removeEventListener("keydown", window.__meetKeys || (() => {}));
  window.__meetKeys = keys; document.addEventListener("keydown", keys);

  drawAll();
}

// =====================================================================================
// Data for the week
// =====================================================================================
function ctx(det) {
  const we = addDays(ws, 6), nws = addDays(ws, 7), nwe = addDays(ws, 13);
  const asOf = we < today() ? we : today();
  const s = settingsFor(det);
  const all = T("cadets").filter((c) => c.detachment_id === det);
  const C = Object.fromEntries(all.map((c) => [c.id, c]));
  const cad = all.filter((c) => c.status === "active");
  const evs = T("events").filter((e) => e.detachment_id === det);
  const termStart = termOf(det, asOf).start || "";
  const termEvs = sameTerm(evs, asOf).filter((e) => e.event_date <= asOf);
  const A = attKey(T("attendance"));
  const sch = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date);
  const opNow = opordFor(det, ws), opNext = opordFor(det, nws);
  const nNow = opNow ? opNow.number : opordOf(sch.filter((x) => x.event_date >= ws && x.event_date <= we));
  const nNext = opNext ? opNext.number : opordOf(sch.filter((x) => x.event_date >= nws && x.event_date <= nwe));
  const weekEvs = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date + e.name));
  // C/Wang, E. when two cadets share a last name.
  const nm = Object.fromEntries(lastNames(all).map((l, i) => [all[i].id, "C/" + l]));
  return { det, s, we, nws, nwe, asOf, all, C, cad, evs, termStart, termEvs, A, sch, opNow, opNext, nNow, nNext, weekEvs, nm };
}
const nb = (X, c, extra = "", cls = "") => `<button type="button" class="mt-n ${cls}" data-cadet="${c.id}">${esc(X.nm[c.id] || cdt(c))}${extra}</button>`;
const none = (t) => `<p class="mt-none">${esc(t)}</p>`;
const ul = (items, empty) => (items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : none(empty || "Nothing entered."));

// Who was at an event: the cadets it applies to, grouped by mark.
function evStats(X, e) {
  const cs = X.all.filter((c) => eventApplies(e, c) && (c.status === "active" || X.A[e.id + "|" + c.id]));
  const g = { unexcused: [], pending: [], excused: [], late: [], present: [], none: [] };
  cs.forEach((c) => {
    const a = X.A[e.id + "|" + c.id];
    const k = !a ? "none" : a.status === "late" ? "late" : ATTENDED.has(a.status) ? "present" : g[a.status] ? a.status : "excused";
    g[k].push(c);
  });
  const att = g.present.length + g.late.length, unx = g.unexcused.length;
  return { cs, g, att, unx, pct: att + unx ? att / (att + unx) : null };
}
const autoTitle = (X) => (X.nNow != null ? `OPORD ${X.nNow} DEBRIEF & OPORD ${X.nNext ?? X.nNow + 1} WING STAFF` : "OPS DEBRIEF & WING STAFF");
const evalWindow = (X, mode) => (mode === "week" ? { from: ws, to: X.we } : { to: X.we });
const sensEvals = (X) => T("evaluations").filter((e) => X.C[e.cadet_id] && canSeeSensitive(X.C[e.cadet_id]));
// Inspections staff may see (POC: GMC only), this week and this semester to date.
function inspData(X) {
  const all = T("inspections").filter((i) => X.C[i.cadet_id] && canSeeSensitive(X.C[i.cadet_id]) && i.inspection_date <= X.we);
  const wk = all.filter((i) => i.inspection_date >= ws), term = all.filter((i) => i.inspection_date >= X.termStart);
  const fails = wk.filter((i) => !i.passed).sort(by((i) => +i.score));
  const avg = wk.length ? wk.reduce((a, i) => a + +i.score, 0) / wk.length : null;
  // Most common discrepancies: this week's, or the semester's when nothing was inspected this week.
  const pool = wk.length ? wk : term, f = {};
  pool.forEach((i) => { (i.marks || []).forEach((m) => (f[m] = (f[m] || 0) + 1)); if (i.missed) f["Knowledge question"] = (f["Knowledge question"] || 0) + i.missed; });
  const top = Object.entries(f).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  const rep = Object.entries(groupBy(term.filter((i) => !i.passed), (i) => i.cadet_id)).filter(([, l]) => l.length > 1).map(([id, l]) => ({ c: X.C[id], n: l.length })).sort((a, b) => b.n - a.n || a.c.last_name.localeCompare(b.c.last_name));
  return { all, wk, term, fails, avg, top, rep, scope: wk.length ? "week" : "term" };
}
const lad = (X) => (X.lad ||= ladderData(X.we, X.det));
const pfraTests = (X) => T("pfa_tests").filter((t) => t.detachment_id === X.det && (!t.test_date || t.test_date <= X.we));
// A week's lines: the OPORD's events if it has any, else attendance events plus master schedule lines.
function weekLines(X, from, to, op) {
  if (op) { const l = eventsOf(op); if (l.length) return l.map((e) => ({ oe: e, name: e.name, date: e.event_date, time: e.time_text, where: e.location, uod: e.uod })); }
  const evs = X.evs.filter((e) => e.event_date >= from && e.event_date <= to);
  const key = (n, dt) => n.toLowerCase().replace(/[^a-z0-9]+/g, "") + dt;
  const have = new Set(evs.map((e) => key(e.name, e.event_date)));
  const extra = X.sch.filter((x) => x.name && x.event_date >= from && x.event_date <= to && !have.has(key(x.name, x.event_date)));
  return [...evs.map((e) => ({ ev: e, name: e.name, date: e.event_date })), ...extra.map((x) => ({ name: x.name, date: x.event_date }))].sort((a, b) => a.date.localeCompare(b.date));
}
// "A3 - need two more PTLs", "A3: …" or "A3 need…" → ["A3", "need two more PTLs"]. A bare "A3" raised nothing.
function roadParts(l) {
  let m = l.match(/^(A\d+(?:\/\d+)?|Wing Staff)\b\s*(?:[:\-–—]\s*)?(.*)$/i);
  if (m) return [m[1], m[2].trim()];
  m = l.match(/^([^:\-–—]{1,18}?)\s*[:\-–—]\s*(.+)$/);
  return m ? [m[1], m[2].trim()] : ["", l];
}

// One short line per section, for the agenda rail and the overview cards.
function heads(X, D) {
  const H = {};
  const op = X.opNow;
  H.opord = op ? { b: `#${op.number}`, t: `${plural(eventsOf(op).length, "event")}${op.published ? "" : " · draft"}` } : X.nNow != null ? { b: `#${X.nNow}`, t: "From the master schedule" } : { b: "", t: "No OPORD this week" };
  let att = 0, unx = 0;
  X.weekEvs.filter((e) => e.counts).forEach((e) => { const s = evStats(X, e); att += s.att; unx += s.unx; });
  const up = lad(X).filter((x) => x.ptNew || x.llabNew).length;
  H.attendance = { b: att + unx ? pct(att / (att + unx)) : "", t: att + unx ? `${pct(att / (att + unx))} attended · ${unx} unexcused${up ? ` · ${up} up the ladder` : ""}` : "Nothing taken this week", bad: unx > 0 };
  const disc = T("discipline").filter((x) => X.C[x.cadet_id] && canSeeSensitive(X.C[x.cadet_id]) && x.incident_date >= ws && x.incident_date <= X.we).length;
  H.discipline = { b: disc ? String(disc) : "", t: disc ? plural(disc, "new entry", "new entries") : "No new entries", bad: disc > 0 };
  const I = inspData(X);
  H.inspections = { b: I.wk.length ? (I.fails.length ? String(I.fails.length) : String(I.wk.length)) : "", t: I.wk.length ? `${plural(I.wk.length, "inspected", "inspected")} · ${I.fails.length} failed · average ${fs(I.avg)}` : "None this week", bad: I.fails.length > 0 };
  const col = latestColors(sensEvals(X), T("eval_items"), evalWindow(X, evMode));
  const n = { green: 0, yellow: 0, red: 0 }; Object.values(col).forEach((x) => n[x.color]++);
  const ne = n.green + n.yellow + n.red;
  H.evals = { b: ne ? String(ne) : "", t: ne ? `${n.green} green · ${n.yellow} yellow · ${n.red} red` : evMode === "week" ? "None dated this week" : "None yet", bad: n.red > 0 };
  const tests = pfraTests(X);
  const P = pfaSummary(X.cad, tests, T("pfa_results"));
  const below = X.cad.filter((c) => P.by[c.id].latest == null || P.by[c.id].latest < X.s.pfa_pass).length;
  H.pfra = { b: tests.length ? String(below) : "", t: tests.length ? `${below} below ${fs(X.s.pfa_pass)} or no score` : "No tests yet", bad: below > 0 };
  const pts = ["strengths", "weaknesses", "lessons"].reduce((a, k) => a + lines(D[k]).length, 0);
  H.debrief = { b: pts ? String(pts) : "", t: pts ? plural(pts, "point") : "Nothing typed yet" };
  H.aar = { b: D.aars.length ? String(D.aars.length) : "", t: D.aars.length ? D.aars.map((a) => a.title || "AAR").join(", ") : "None this week" };
  const nx = weekLines(X, X.nws, X.nwe, X.opNext).length + lines(D.upcoming).length;
  H.upcoming = { b: nx ? String(nx) : "", t: X.nNext != null ? `OPORD ${X.nNext} · ${plural(nx, "item")}` : plural(nx, "item") };
  const rb = lines(D.roadblocks).filter((l) => roadParts(l)[1]).length;
  H.roadblocks = { b: rb ? String(rb) : "", t: rb ? plural(rb, "roadblock") : "None raised", bad: rb > 0 };
  H.other = { b: D.other.length ? String(D.other.length) : "", t: D.other.length ? D.other.map((a) => a.title || "Topic").join(", ") : "Nothing added" };
  return H;
}

// =====================================================================================
// Sections
// =====================================================================================
const SECTION_VIEWS = {
  overview(X, D, o) {
    const H = heads(X, D);
    const cards = SECTIONS.filter(([k]) => !["overview", "questions"].includes(k) && !D.skip.includes(k)).map(([k, t], i) =>
      `<button type="button" class="mt-ac${H[k] && H[k].bad ? " bad" : ""}" data-go="${k}"><b>${esc(t)}</b><span>${esc((H[k] && H[k].t) || "")}</span></button>`).join("");
    return {
      title: "Overview",
      sub: `${fmtDayY(ws)} to ${fmtDayY(X.we)}${multiDet() ? " · " + detName(X.det) : ""}`,
      body: `<div class="mt-ov">
        ${o.editing ? `<label class="f mt-tin">Meeting title <span class="mut">(leave blank to use the OPORD numbers)</span><input type="text" data-k="title" value="${esc(D.title || "")}" placeholder="${esc(autoTitle(X))}"></label>` : `<h3 class="mt-big">${esc(D.title || autoTitle(X))}</h3>`}
        <p class="mt-kick">${esc(CONFIG.SITE_NAME)} · ${esc(fmtDay(ws))} to ${esc(fmtDayY(X.we))}</p>
        <div class="mt-ag">${cards}</div></div>`,
    };
  },

  opord(X, D, o) {
    const op = X.opNow;
    const lst = weekLines(X, ws, X.we, op);
    const row = (l) => {
      const ev = l.oe && l.oe.event_id ? X.evs.find((e) => e.id === l.oe.event_id) : l.ev;
      const s = ev ? evStats(X, ev) : null;
      const su = l.oe && l.oe.signup ? (o.counts[l.oe.id] || { n: 0 }).n : null;
      const attr = l.oe ? `data-oe="${l.oe.id}"` : l.ev ? `data-event="${l.ev.id}"` : "";
      const tag = attr ? `button type="button"` : "div";
      const tags = l.oe ? `${l.oe.mandatory ? "" : `<span class="tag">voluntary</span>`}${su != null ? ` <span class="tag">${su}${l.oe.signup_cap ? "/" + l.oe.signup_cap : ""} signed up</span>` : ""}` : "";
      return `<${tag} class="mt-row" ${attr}><span class="d">${esc(fmtDay(l.date))}</span><span class="t">${esc(l.time || "")}</span><b>${esc(l.name)}</b><span>${esc(l.where || "")}</span><span>${esc(l.uod || "")}</span><span class="r">${tags}${s && s.pct != null ? ` <b class="${belowGoal(s.pct, X.s.attendance_goal) ? "neg" : ""}">${pct(s.pct)}</b>` : ""}</span></${attr ? "button" : "div"}>`;
    };
    return {
      title: op ? `OPORD ${op.number}${op.title ? ` · ${op.title}` : ""}` : X.nNow != null ? `OPORD ${X.nNow}` : "This week's OPORD",
      sub: op ? (op.published ? "Published" : "Draft, not published yet") : X.nNow != null ? "From the master schedule (no OPORD written)" : "",
      tools: op ? `<a class="btn small" href="#/opord/${op.id}" target="_blank" rel="noopener">Open OPORD${icon("ext")}</a>` : `<a class="btn small" href="#/opord" target="_blank" rel="noopener">OPORDs${icon("ext")}</a>`,
      body: `${op && op.notes ? `<div class="mt-intent">${esc(op.notes)}</div>` : ""}
        ${lst.length ? `<div class="mt-rows"><div class="mt-row mt-rh"><span>Date</span><span>Time</span><span>Event</span><span>Location</span><span>Uniform</span><span class="r">Attended</span></div>${lst.map(row).join("")}</div>
        <p class="mt-cap">${op ? "Click an event for its details, sign-ups and who was there." : "Click an attendance event to see who was there."}</p>` : none("Nothing on the schedule or an OPORD for this week.")}`,
    };
  },

  attendance(X) {
    const goal = X.s.attendance_goal;
    const seg = `<div class="seg mt-segc" role="group" aria-label="Show">${[["ladder", "Ladder"], ["week", "This week"], ["term", "Semester"]].map(([k, l]) => `<button type="button" data-seg="att:${k}" aria-pressed="${attTab === k}">${l}</button>`).join("")}</div>`;
    let body = "";
    if (attTab === "ladder") {
      const rows = lad(X);
      const col = (key, ladder, cls, head) => {
        const max = Math.max(...ladder.map((r) => r.n));
        return `<div><h3 class="${cls}">${head}</h3>${[...ladder].sort((a, b) => b.n - a.n).map((r) => {
          const hit = rows.filter((x) => (r.n === max ? x[key] >= r.n : x[key] === r.n)).sort(by((x) => x.c.last_name));
          return `<div class="mt-rung${hit.length ? " hot" : ""}"><div><b>${r.n}${r.n === max ? "+" : ""}</b>${esc(r.action)}</div><div data-list>${hit.map((x) => nb(X, x.c, "", x[key + "New"] ? "new" : "")).join("") || `<span class="mt-dash">—</span>`}</div></div>`;
        }).join("")}</div>`;
      };
      body = `<div class="mt-lad">${col("pt", X.s.ladder_pt, "pt", "Unexcused PT absences")}${col("llab", X.s.ladder_llab, "ll", "Unexcused LLAB absences")}</div>
        <p class="mt-cap"><span class="mt-hl">Highlighted</span> names moved up in the 7 days to ${esc(fmtDay(X.we))}. Counts are for ${esc(termOf(X.det, X.asOf).name)} only.</p>`;
    } else if (attTab === "week") {
      body = X.weekEvs.length ? `<div class="mt-evs">${X.weekEvs.map((e) => {
        const s = evStats(X, e), n = s.cs.length;
        const bar = ["present", "late", "excused", "pending", "unexcused"].map((k) => (s.g[k].length ? `<i class="${ATT[k].cls}" style="flex:${s.g[k].length}"></i>` : "")).join("") + (s.g.none.length ? `<i class="none" style="flex:${s.g.none.length}"></i>` : "");
        return `<button type="button" class="mt-ev" data-event="${e.id}"><span class="k">${esc(e.kind)} · ${esc(fmtDay(e.event_date))}${e.counts ? "" : " · not counted"}</span><b>${esc(e.name)}</b>
          <span class="p${belowGoal(s.pct, goal) ? " bad" : ""}">${s.pct == null ? "—" : pct(s.pct)}</span><span class="mt-sbar">${bar}</span>
          <span class="m">${s.att} of ${n} there${s.unx ? ` · <b class="neg">${s.unx} unexcused</b>` : ""}${s.g.excused.length ? ` · ${s.g.excused.length} excused` : ""}${s.g.none.length ? ` · ${s.g.none.length} not marked` : ""}</span></button>`;
      }).join("")}</div><p class="mt-cap">Click an event to see who was late, excused or unexcused.</p>` : none("No attendance events this week.");
    } else {
      const evs = X.termEvs.filter((e) => e.counts).sort(by((e) => e.event_date + e.name));
      const st = evs.map((e) => ({ e, s: evStats(X, e) }));
      const max = Math.max(1, ...st.map(({ s }) => s.unx + s.g.excused.length + s.g.pending.length));
      const low = X.cad.map((c) => ({ c, a: attendanceStats(c, X.termEvs, X.A) })).filter(({ a }) => belowGoal(a.PT.pct, goal) || belowGoal(a.LLAB.pct, goal))
        .sort(by(({ a }) => Math.min(a.PT.pct ?? 1, a.LLAB.pct ?? 1)));
      body = evs.length ? `<div class="mt-strip">${st.map(({ e, s }) => {
        const seg = (k, n) => (n ? `<i class="${ATT[k].cls}" style="height:${(n / max) * 100}%"></i>` : "");
        return `<button type="button" class="mt-col${e.event_date >= ws ? " now" : ""}" data-event="${e.id}" title="${esc(e.name)} · ${esc(fmtDay(e.event_date))}: ${s.unx} unexcused, ${s.g.excused.length} excused, ${s.g.pending.length} pending">${seg("unexcused", s.unx)}${seg("pending", s.g.pending.length)}${seg("excused", s.g.excused.length)}</button>`;
      }).join("")}</div><div class="mt-stripl"><span>${esc(fmtDay(evs[0].event_date))}</span><span>Absences at each event this semester: <i class="sw a-u"></i>unexcused <i class="sw a-pe"></i>pending <i class="sw a-e"></i>excused. Click a bar.</span><span>${esc(fmtDay(evs[evs.length - 1].event_date))}</span></div>
        <div class="mt-blk"><h3>Below the ${pct(goal)} goal <span class="mut">${low.length}</span></h3>${low.length ? `<div data-list>${low.map(({ c, a }) => nb(X, c, ` <small>PT ${pct(a.PT.pct)} · LLAB ${pct(a.LLAB.pct)}</small>`, "r")).join("")}</div>` : none("Everyone is at or above the goal.")}</div>` : none("No counted events yet this semester.");
    }
    return { title: "Attendance tracking", sub: attTab === "ladder" ? `Unexcused absences through ${fmtDay(X.we)}` : attTab === "week" ? `${fmtDay(ws)} to ${fmtDay(X.we)}` : termOf(X.det, X.asOf).name, tools: seg, body };
  },

  discipline(X) {
    const list = T("discipline").filter((x) => X.C[x.cadet_id] && canSeeSensitive(X.C[x.cadet_id]));
    const wk = list.filter((x) => x.incident_date >= ws && x.incident_date <= X.we).sort(by((x) => x.incident_date));
    const term = list.filter((x) => x.incident_date >= X.termStart && x.incident_date <= X.we);
    const rep = Object.entries(groupBy(term, (x) => x.cadet_id)).map(([id, l]) => ({ c: X.C[id], n: l.length })).sort((a, b) => b.n - a.n || a.c.last_name.localeCompare(b.c.last_name));
    return {
      title: "Discipline tracking", sub: `${fmtDay(ws)} to ${fmtDay(X.we)}`,
      tools: `<button type="button" class="btn small" id="addDisc">Log an entry</button>`,
      body: `${wk.length ? `<table class="t mt-t"><thead><tr><th>OPORD #</th><th>Cadet</th><th>Reason</th><th>Action</th><th>Date</th></tr></thead><tbody data-list>${wk.map((x) => `<tr><td class="mono">${esc(x.opord || "")}</td><td>${nb(X, X.C[x.cadet_id])}</td><td>${esc(x.reason || "")}</td><td>${esc(x.action || "")}</td><td class="nowrap mono small">${esc(fmtDay(x.incident_date))}</td></tr>`).join("")}</tbody></table>` : none("No new entries this week.")}
        <div class="mt-blk"><h3>This semester <span class="mut">${plural(term.length, "entry", "entries")}</span></h3>${rep.length ? `<div data-list>${rep.map(({ c, n }) => nb(X, c, n > 1 ? ` <small>×${n}</small>` : "", n > 1 ? "r" : "")).join("")}</div>` : none("None yet.")}</div>`,
    };
  },

  inspections(X) {
    const I = inspData(X), pass = I.wk.length - I.fails.length;
    const mk = ([m, n]) => `<button type="button" class="mt-item" data-insp="${esc(m)}"><span>${esc(m === "Knowledge question" ? "Knowledge questions missed" : markShort(m))}</span><b>${n}</b></button>`;
    return {
      title: "Inspections", sub: I.wk.length ? `${fmtDay(ws)} to ${fmtDay(X.we)}` : `Nothing scored ${fmtDay(ws)} to ${fmtDay(X.we)}`,
      tools: `<a class="btn small" href="#/inspections" target="_blank" rel="noopener">Score inspections${icon("ext")}</a>`,
      body: `${I.wk.length ? `<div class="mt-k"><div><b>${I.wk.length}</b><span>Inspected</span></div><div><b>${pct(pass / I.wk.length)}</b><span>Passed</span></div><div class="${I.fails.length ? "bad" : ""}"><b>${I.fails.length}</b><span>Failed</span></div><div><b>${fs(I.avg)}</b><span>Average score</span></div></div>` : ""}
        <div class="mt-two"><div>
          <div class="mt-blk"><h3>Failed this week <span class="mut">${I.fails.length}</span></h3>${I.fails.length ? `<div data-list>${I.fails.map((i) => nb(X, X.C[i.cadet_id], ` <small>${fs(+i.score)}${i.missed >= 2 ? " · knowledge" : ""}</small>`, "r")).join("")}</div>` : none(I.wk.length ? "Everyone passed." : "No inspections this week.")}</div>
          <div class="mt-blk"><h3>Failed more than once this semester</h3>${I.rep.length ? `<div data-list>${I.rep.map(({ c, n }) => nb(X, c, ` <small>×${n}</small>`, "r")).join("")}</div>` : none("Nobody.")}</div>
        </div><div class="mt-blk"><h3>Most common discrepancies <span class="mut">${I.scope === "week" ? "this week" : "this semester"}</span></h3>${I.top.length ? `<div class="mt-items">${I.top.map(mk).join("")}</div>` : none(I.term.length ? "No discrepancies found." : "Nothing scored this semester yet.")}</div></div>
        <p class="mt-cap">Pass is ${fs(X.s.insp_pass)} or better with at least one knowledge question right. Click a name for the cadet, or a discrepancy for who had it.</p>`,
    };
  },

  evals(X) {
    const items = T("eval_items");
    const col = latestColors(sensEvals(X), items, evalWindow(X, evMode));
    const seg = `<div class="seg mt-segc" role="group" aria-label="Evaluations to show">${[["week", "Dated this week"], ["latest", "Latest to date"]].map(([k, l]) => `<button type="button" data-seg="ev:${k}" aria-pressed="${evMode === k}">${l}</button>`).join("")}</div>`;
    const cad = X.cad;
    const boxes = AS_LEVELS.filter((a) => cad.some((c) => c.as_level === a && col[c.id])).map((a) => {
      const g = groupBy(cad.filter((c) => c.as_level === a && col[c.id]), (c) => col[c.id].color);
      return `<div class="mt-box"><h3>${esc(a)}s</h3><div data-list>${[["green", "Green", "g"], ["yellow", "Yellow", "y"], ["red", "Red", "r"]].filter(([k]) => g[k]).map(([k, l, cl]) => `<p class="mt-gl ${cl}">${l} <span>${g[k].length}</span></p>${g[k].sort(by((c) => c.last_name)).map((c) => nb(X, c, col[c.id].ev.follow_up !== "none" ? ` <small title="Follow-up recommended">*</small>` : "", cl)).join("")}`).join("")}</div></div>`;
    }).join("");
    // Items rated below green most often among the evaluations shown.
    const pool = evMode === "week" ? sensEvals(X).filter((e) => e.eval_date >= ws && e.eval_date <= X.we) : Object.values(col).map((x) => x.ev);
    const f = {}; pool.forEach((e) => Object.entries(e.scores || {}).forEach(([k, v]) => { if (v === "yellow" || v === "red") f[k] = (f[k] || 0) + 1; }));
    const lab = Object.fromEntries(items.map((i) => [i.code, i.kind === "sob" ? `${i.code} ${i.label}` : i.label]));
    const top = Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const noEval = evMode === "latest" ? cad.filter((c) => c.tier === "GMC" && !col[c.id]).sort(by((c) => c.last_name)) : [];
    return {
      title: "Evaluations", sub: evMode === "week" ? `Dated ${fmtDay(ws)} to ${fmtDay(X.we)}` : `Each cadet's latest through ${fmtDay(X.we)}`, tools: seg,
      body: boxes ? `<div class="mt-evw"><div class="mt-evb">${boxes}</div>
        <aside class="mt-blk"><h3>Most often below green</h3>${top.length ? `<div class="mt-items">${top.map(([k, n]) => `<button type="button" class="mt-item" data-item="${esc(k)}"><span>${esc(lab[k] || k)}</span><b>${n}</b></button>`).join("")}</div>` : none("Everything rated was green.")}
        ${noEval.length ? `<details class="mt-more"><summary>${plural(noEval.length, "GMC cadet")} with no evaluation yet</summary><div data-list>${noEval.map((c) => nb(X, c)).join("")}</div></details>` : ""}</aside></div>
        <p class="mt-cap">* follow-up recommended. Click a name for that cadet's evaluations, or an item for who struggled with it.</p>`
        : none(evMode === "week" ? "No evaluations dated this week. Switch to Latest to date to see everyone." : "No evaluations yet."),
    };
  },

  pfra(X) {
    const s = X.s;
    const tests = pfraTests(X);
    if (!tests.length) return { title: "PFRA", body: none("No PFRA tests on file yet.") };
    const P = pfaSummary(X.cad, tests, T("pfa_results"));
    const L = (c) => P.by[c.id].latest;
    const sc = X.cad.filter((c) => L(c) != null);
    const avg = sc.length ? sc.reduce((a, c) => a + L(c), 0) / sc.length : null;
    const below = X.cad.filter((c) => L(c) == null || L(c) < s.pfa_pass).sort(by((c) => (L(c) ?? -1)));
    const top = sc.filter((c) => L(c) >= s.pfa_top);
    const imp = sc.filter((c) => P.by[c.id].delta > 0).sort(by((c) => -P.by[c.id].delta)).slice(0, 6);
    const B = bins(s), cnt = B.map((b) => X.cad.filter((c) => b.has(L(c))).length), mx = Math.max(1, ...cnt);
    return {
      title: "PFRA", sub: `Latest complete score per cadet, through ${fmtDay(X.we)}`,
      body: `<div class="mt-k"><div><b>${avg == null ? "—" : fs(avg)}</b><span>Average latest</span></div><div><b>${sc.length}</b><span>With a score</span></div><div class="${below.length ? "bad" : ""}"><b>${below.length}</b><span>Below ${fs(s.pfa_pass)} or none</span></div><div><b>${top.length}</b><span>${fs(s.pfa_top)} or above</span></div></div>
        <div class="mt-pfw"><div><div class="mt-hist">${B.map((b, i) => `<button type="button" class="mt-bin ${b.cls}" data-bin="${i}" title="${cnt[i]} cadets: ${esc(b.label)}"><b>${cnt[i]}</b><i style="height:${(cnt[i] / mx) * 100}%"></i></button>`).join("")}</div><div class="mt-binl">${B.map((b) => `<span>${esc(b.label)}</span>`).join("")}</div><p class="mt-cap">Click a bar for the cadets in it.</p></div>
        <div><div class="mt-blk"><h3>Below ${fs(s.pfa_pass)} or no score</h3>${below.length ? `<div data-list>${below.map((c) => nb(X, c, L(c) != null ? ` <small>${fs(L(c))}</small>` : ` <small>none</small>`, "r")).join("")}</div>` : none("Nobody.")}</div>
        <div class="mt-blk"><h3>Most improved</h3>${imp.length ? `<div data-list>${imp.map((c) => nb(X, c, ` <small>${signed(P.by[c.id].delta)}</small>`, "g")).join("")}</div>` : none("No improvement on file yet.")}</div></div></div>`,
    };
  },

  debrief(X, D, o) {
    const title = X.nNow != null ? `Ops ${X.nNow} debrief` : "Ops debrief";
    if (o.editing) return { title, sub: "Typing saves for everyone", body: `<p class="mt-cap" style="margin-top:0">One point per line. Start a line with a dash or not; either works.</p><div class="mt-form">${DEBRIEF.map(([k, l]) => `<label class="f">${esc(l)}<textarea data-k="${k}">${esc(D[k] || "")}</textarea></label>`).join("")}</div>` };
    const wk = weekLines(X, ws, X.we, X.opNow);
    const further = DEBRIEF.slice(4).filter(([k]) => lines(D[k]).length);
    return {
      title, sub: `${fmtDay(ws)} to ${fmtDay(X.we)}`,
      body: `<div class="mt-two"><div><div class="mt-blk"><h3>Week's events</h3>${wk.length ? `<ul class="mt-wl">${wk.map((l) => `<li>${l.oe ? `<button type="button" class="linkbtn" data-oe="${l.oe.id}">${esc(l.name)}</button>` : l.ev ? `<button type="button" class="linkbtn" data-event="${l.ev.id}">${esc(l.name)}</button>` : esc(l.name)}</li>`).join("")}</ul>` : none("No events this week.")}</div>
        <div class="mt-blk"><h3>Strengths</h3>${ul(lines(D.strengths), "Nothing typed yet. Use Edit.")}</div></div>
        <div><div class="mt-blk"><h3>Weaknesses</h3>${ul(lines(D.weaknesses), "Nothing typed yet.")}</div><div class="mt-blk"><h3>Lessons learned / action items</h3>${ul(lines(D.lessons), "Nothing typed yet.")}</div></div></div>
        ${lines(D.highlights).length || further.length ? `<div class="mt-two mt-sep"><div class="mt-blk"><h3>Highlights: issues and honorable mentions</h3>${ul(lines(D.highlights))}</div><div>${further.map(([k, l]) => `<div class="mt-blk"><h3>${esc(l)}</h3>${ul(lines(D[k]))}</div>`).join("")}</div></div>` : ""}`,
    };
  },

  aar(X, D, o) { return blocks("aars", "AARs", "After-action reviews for this week's events", D, o, "Add an AAR", "No AARs this week. Use Edit to add one (EX-LLAB, FLX, a trip…)."); },
  other(X, D, o) { return blocks("other", "Other business", "Topics for wing staff", D, o, "Add a topic", "Nothing else this week. Use Edit to add a topic (GMC Takeover, a trip, a policy change…)."); },

  upcoming(X, D, o) {
    const title = X.nNext != null ? `Upcoming week · OPORD ${X.nNext}` : "Upcoming week";
    if (o.editing) return { title, sub: "Typing saves for everyone", body: `<p class="mt-cap" style="margin-top:0">Next week's OPORD or master schedule fills this in. Add anything else coming up, one per line.</p><label class="f">Also coming up<textarea data-k="upcoming">${esc(D.upcoming || "")}</textarea></label>` };
    const lst = weekLines(X, X.nws, X.nwe, X.opNext);
    return {
      title, sub: `${fmtDay(X.nws)} to ${fmtDay(X.nwe)}${X.opNext ? (X.opNext.published ? " · OPORD published" : " · OPORD in draft") : ""}`,
      body: `${lst.length ? `<div class="mt-rows">${lst.map((l) => `<${l.oe ? `button type="button" data-oe="${l.oe.id}"` : "div"} class="mt-row"><span class="d">${esc(fmtDay(l.date))}</span><span class="t">${esc(l.time || "")}</span><b>${esc(l.name)}</b><span>${esc(l.where || "")}</span><span>${esc(l.uod || "")}</span><span class="r">${l.oe && !l.oe.mandatory ? `<span class="tag">voluntary</span>` : ""}</span></${l.oe ? "button" : "div"}>`).join("")}</div>` : none("Nothing on the schedule for next week yet.")}
        ${lines(D.upcoming).length ? `<div class="mt-blk mt-sep"><h3>Also coming up</h3>${ul(lines(D.upcoming))}</div>` : ""}`,
    };
  },

  roadblocks(X, D, o) {
    if (o.editing) return { title: "Roadblocks", sub: "Typing saves for everyone", body: `<p class="mt-cap" style="margin-top:0">One directorate per line. Write the roadblock after a dash, like <b>A3 - need two more PTLs</b>. A directorate with nothing after it shows as clear.</p><label class="f">Roadblocks<textarea data-k="roadblocks" style="min-height:220px">${esc(D.roadblocks || "")}</textarea></label>` };
    const l = lines(D.roadblocks);
    return { title: "Roadblocks", sub: "By directorate", body: l.length ? `<div class="mt-rb">${l.map((x) => { const [k, v] = roadParts(x); return `<div class="${v ? "hot" : ""}"><b>${esc(k || "•")}</b><span>${v ? esc(v) : `<span class="mt-dash">Nothing raised</span>`}</span></div>`; }).join("")}</div>` : none("No directorates listed. Use Edit to add them.") };
  },

  questions(X) {
    const mine = logged.filter((x) => x.ws === ws);
    return {
      title: "Questions?",
      body: `<div class="mt-q"><p class="mt-big">Questions?</p>${mine.length ? `<div class="mt-blk"><h3>Observations logged during this meeting</h3><div data-list>${mine.map((x) => `<p class="mt-lg">${nb(X, x.c)} ${esc(x.body)}</p>`).join("")}</div></div>` : ""}</div>`,
    };
  },
};

function blocks(key, title, sub, D, o, addLabel, empty) {
  const L = D[key];
  if (o.editing) return {
    title, sub: "Typing saves for everyone",
    body: `<div class="mt-form">${L.map((a, i) => `<div class="mt-bk"><label class="f">Title<input type="text" data-blk="${key}:${i}" data-f="title" value="${esc(a.title || "")}" placeholder="${key === "aars" ? "EX-LLAB AAR" : "GMC Takeover"}"></label><label class="f">Points (one per line)<textarea data-blk="${key}:${i}" data-f="body">${esc(a.body || "")}</textarea></label><button type="button" class="btn small danger" data-del="${key}:${i}">Remove</button></div>`).join("")}
      <p><button type="button" class="btn" data-add="${key}">${esc(addLabel)}</button></p></div>`,
  };
  return { title, sub, body: L.length ? `<div class="mt-two">${L.map((a) => `<div class="mt-blk"><h3>${esc(a.title || (key === "aars" ? "AAR" : "Topic"))}</h3>${ul(lines(a.body))}</div>`).join("")}</div>` : none(empty) };
}

function bins(s) {
  const p = +s.pfa_pass, t = +s.pfa_top;
  const cut = [...new Set([0, 70, 75, 80, p, (p + t) / 2, t, 100.01])].filter((x) => x <= 100.01).sort((a, b) => a - b);
  const out = [{ label: "None", cls: "low", has: (v) => v == null }];
  for (let i = 0; i < cut.length - 1; i++) {
    const lo = cut[i], hi = cut[i + 1];
    out.push({ label: lo === 0 ? `< ${fs(hi)}` : hi > 100 ? `${fs(lo)}+` : `${fs(lo)}–${fs(hi)}`, cls: hi <= p ? "low" : lo >= t ? "top" : "", has: (v) => v != null && v >= lo && v < hi });
  }
  return out;
}

// =====================================================================================
// The side panel
// =====================================================================================
const tiles = (list) => `<div class="mt-tl">${list.filter(Boolean).map(([l, b, sm, bad]) => `<div class="${bad ? "bad" : ""}"><span>${l}</span><b>${b}</b><small>${sm || ""}</small></div>`).join("")}</div>`;
const DRAWERS = {
  cadet(X, v) {
    const c = T("cadets").find((x) => x.id === v.id); if (!c) return "";
    const sens = canSeeSensitive(c), s = X.s;
    const st = attendanceStats(c, X.termEvs, X.A);
    const lp = ladderAction(s.ladder_pt, st.PT.unx), ll = ladderAction(s.ladder_llab, st.LLAB.unx);
    const P = pfaSummary([c], pfraTests(X), T("pfa_results")).by[c.id];
    const items = T("eval_items");
    const lab = Object.fromEntries(items.map((i) => [i.code, i.kind === "sob" ? i.code : i.label]));
    const evs = sens ? T("evaluations").filter((e) => e.cadet_id === c.id && e.eval_date >= X.termStart && e.eval_date <= X.we).sort(by((e) => e.eval_date + e.created_at)).reverse() : [];
    const n = { green: 0, yellow: 0, red: 0 }; evs.forEach((e) => { const o = overallOf(e, items); if (o) n[o]++; });
    const disc = sens ? T("discipline").filter((x) => x.cadet_id === c.id && x.incident_date >= X.termStart && x.incident_date <= X.we).sort(by((x) => x.incident_date)).reverse() : [];
    const insp = sens ? T("inspections").filter((x) => x.cadet_id === c.id && x.inspection_date >= X.termStart && x.inspection_date <= X.we).sort(by((x) => x.inspection_date + x.created_at)).reverse() : [];
    const notes = sens ? T("cadet_notes").filter((x) => x.cadet_id === c.id).sort(by((x) => x.created_at)).reverse() : [];
    const counted = X.termEvs.filter((e) => e.counts && eventApplies(e, c)).sort(by((e) => e.event_date));
    const pc = (k) => [k, pct(st[k].pct), `${st[k].att} of ${st[k].att + st[k].unx}${st[k].exc ? ` · ${st[k].exc} exc` : ""}`, belowGoal(st[k].pct, s.attendance_goal)];
    const dot = { green: "var(--green)", yellow: "#E2A400", red: "var(--red)" };
    return `<h3 class="nm">${esc(c.last_name)}${c.first_name ? `<span>, ${esc(c.first_name)}</span>` : ""}</h3><p class="mt-eb">Cadet · ${esc(termOf(c.detachment_id, X.asOf).name)}</p>
      <p class="mt-sub">${[c.as_level, c.tier, c.school, c.flight && c.flight + " Flight"].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="mt-acts"><a class="btn small" href="#/cadet/${c.id}" target="_blank" rel="noopener">Full profile${icon("ext")}</a>${sens ? `<a class="btn small" href="#/evals/new?cadet=${c.id}" target="_blank" rel="noopener">New evaluation${icon("ext")}</a>` : ""}</p>
      ${tiles([pc("PT"), pc("LLAB"),
        ["Unexcused", String(st.PT.unx + st.LLAB.unx), esc([lp && `PT: ${lp.action}`, ll && `LLAB: ${ll.action}`].filter(Boolean).join(" · ") || "None"), st.PT.unx + st.LLAB.unx > 0],
        ["PFRA", P.latest == null ? "—" : fs(P.latest), P.delta != null ? `${signed(P.delta)} since first` : P.latest == null ? "No score" : "One score", P.latest == null || P.latest < s.pfa_pass],
        sens && ["Evaluations", String(evs.length), evs.length ? `${n.green} green · ${n.yellow} yel · ${n.red} red` : "None yet", n.red > 0],
        sens && ["Discipline", String(disc.length), disc.length ? esc(disc[0].action || disc[0].reason || "") : "None", disc.length > 0],
        sens && ["Inspections", insp.length ? fs(+insp[0].score) : "—", insp.length ? `Latest ${insp[0].passed ? "pass" : "fail"} · ${insp.filter((x) => !x.passed).length} failed of ${insp.length}` : "None yet", insp.length > 0 && !insp[0].passed]])}
      ${counted.length ? `<h4>Attendance</h4><div class="ast-c mt-dots">${counted.map((e) => { const r = X.A[e.id + "|" + c.id], k = r ? ATT[r.status] : null; return `<button type="button" class="ast-i ${k ? k.cls : "none"}" data-event="${e.id}" title="${esc(fmtDay(e.event_date) + " · " + e.name + ": " + (k ? k.label : "Not taken") + (r && r.note ? " (" + r.note + ")" : ""))}"></button>`; }).join("")}</div>` : ""}
      ${sens ? `<h4>Evaluations</h4>${evs.length ? evs.slice(0, 3).map((e) => { const o = overallOf(e, items); const fl = Object.entries(e.scores || {}).filter(([, x]) => x === "yellow" || x === "red");
        return `<div class="mt-ec" style="--c:${dot[o] || "var(--line)"}"><p><b>${esc(fmtDay(e.eval_date))}</b> ${esc(e.event_label || "")} <span class="mut">· ${esc(e.evaluator_label || "")}</span> ${o ? `<span class="chip ${RATING[o].cls}">${RATING[o].label}</span>` : ""}${e.follow_up !== "none" ? ` <span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${esc(e.follow_up)} follow-up</span>` : ""}</p>
          ${fl.length ? `<p>${fl.map(([k, x]) => `<span class="chip ${RATING[x].cls}" title="${esc((e.comments || {})[k] || "")}">${esc(lab[k] || k)}</span>`).join(" ")}</p>` : ""}
          ${e.did_well ? `<p><b>Did well:</b> ${esc(e.did_well)}</p>` : ""}${e.focus_area ? `<p><b>Focus on:</b> ${esc(e.focus_area)}</p>` : ""}<p><a class="small" href="#/evals/${e.id}" target="_blank" rel="noopener">Open${icon("ext")}</a></p></div>`; }).join("") + (evs.length > 3 ? `<p class="mut small">${evs.length - 3} more on the full profile.</p>` : "") : none("None this semester.")}` : ""}
      ${insp.length ? `<h4>Inspections</h4>${insp.slice(0, 3).map((x) => `<p class="mt-li"><b>${esc(fmtDay(x.inspection_date))}</b> ${resultPill(x)} ${esc(x.event_label || "")} · ${esc(uniformName(x.uniform))}<br><span class="mut">${esc(marksText(x))}${x.comments ? ` · ${esc(x.comments)}` : ""}</span></p>`).join("")}${insp.length > 3 ? `<p class="mut small">${insp.length - 3} more on the full profile.</p>` : ""}` : ""}
      ${disc.length ? `<h4>Discipline</h4>${disc.map((x) => `<p class="mt-li"><b>${esc(fmtDay(x.incident_date))}</b>${x.opord ? ` · OPORD ${esc(x.opord)}` : ""} · ${esc(x.reason || "")}${x.action ? ` · ${esc(x.action)}` : ""}</p>`).join("")}` : ""}
      ${sens ? `<h4>Observations</h4>${notes.slice(0, 4).map((x) => `<p class="mt-li"><b>${esc(fmtDay(x.created_at))}</b> <span class="mut">${esc(x.source || "")}</span><br>${esc(x.body)}</p>`).join("")}${notes.length > 4 ? `<p class="mut small">${notes.length - 4} more on the full profile.</p>` : ""}
        <form class="mt-obs" data-obs="${c.id}"><textarea name="body" required placeholder="Add an observation. Staff can read it; the cadet can't." aria-label="New observation"></textarea><div><button class="btn small primary">Save observation</button> <span class="mt-ok mut small"></span></div></form>` : ""}`;
  },

  event(X, v) {
    const e = X.evs.find((x) => x.id === v.id) || T("events").find((x) => x.id === v.id); if (!e) return "";
    const s = evStats(X, e);
    const grp = (k, label, cls, open = true) => {
      const l = s.g[k].sort(by((c) => c.last_name)); if (!l.length) return "";
      const names = `<div data-list>${l.map((c) => { const r = X.A[e.id + "|" + c.id]; return nb(X, c, r && r.note ? ` <small>${esc(r.note)}</small>` : ""); }).join("")}</div>`;
      return open ? `<h4><i class="sw ${cls}"></i>${label} <span class="mut">${l.length}</span></h4>${names}` : `<details class="mt-more"><summary><i class="sw ${cls}"></i>${label} <span class="mut">${l.length}</span></summary>${names}</details>`;
    };
    return `<h3 class="nm">${esc(e.name)}</h3><p class="mt-eb">${esc(e.kind)} · ${esc(fmtDayY(e.event_date))}${e.counts ? "" : " · not counted"}</p>
      <p class="mt-acts"><a class="btn small" href="#/attendance/event/${e.id}" target="_blank" rel="noopener">Take or fix attendance${icon("ext")}</a></p>
      ${tiles([["Attended", s.pct == null ? "—" : pct(s.pct), `${s.att} of ${s.cs.length}`, belowGoal(s.pct, X.s.attendance_goal)], ["Unexcused", String(s.unx), "", s.unx > 0], ["Excused", String(s.g.excused.length), s.g.pending.length ? `${s.g.pending.length} pending` : ""]])}
      ${grp("unexcused", "Unexcused", "a-u")}${grp("pending", "Pending", "a-pe")}${grp("excused", "Excused", "a-e")}${grp("late", "Late", "a-l")}${grp("none", "Not marked yet", "none")}${grp("present", "Present", "a-p", false)}`;
  },

  oe(X, v, counts) {
    const oe = T("opord_events").find((x) => x.id === v.id); if (!oe) return "";
    const d = oe.details || {};
    const ev = oe.event_id ? X.evs.find((e) => e.id === oe.event_id) : null;
    const s = ev ? evStats(X, ev) : null;
    const su = oe.signup ? counts[oe.id] || { n: 0 } : null;
    const row = (l, x) => (x ? `<div><span>${l}</span><p>${esc(x)}</p></div>` : "");
    return `<h3 class="nm">${esc(oe.name)}</h3><p class="mt-eb">${esc(oe.kind)} · ${oe.mandatory ? "Mandatory" : "Voluntary"}</p>
      <div class="mt-kv">${row("When", [fmtDayY(oe.event_date), oe.time_text].filter(Boolean).join(" · "))}${row("Where", [oe.location, oe.address].filter(Boolean).join(", "))}${row("Uniform", oe.uod)}
        ${su ? `<div><span>Sign-ups</span><p>${su.n}${oe.signup_cap ? ` of ${oe.signup_cap}` : ""} signed up</p></div>` : ""}
        ${row("Background", d.background)}${row("References", d.refs)}${row("SOB", d.sob)}${row("Admin", d.admin)}${row("Point of contact", d.contact)}</div>
      ${ev ? `<h4>Attendance</h4><button type="button" class="mt-ev wide" data-event="${ev.id}"><span class="k">${esc(ev.name)}</span><span class="p${belowGoal(s.pct, X.s.attendance_goal) ? " bad" : ""}">${s.pct == null ? "—" : pct(s.pct)}</span><span class="m">${s.att} there · ${s.unx} unexcused · ${s.g.excused.length} excused${s.g.none.length ? ` · ${s.g.none.length} not marked` : ""}. Click for names.</span></button>` : oe.event_date && oe.event_date <= today() ? `<p class="mt-cap">No attendance event is linked to this yet. Publishing the OPORD makes one.</p>` : ""}`;
  },

  item(X, v) {
    const items = T("eval_items");
    const it = items.find((i) => i.code === v.id);
    const pool = v.mode === "week" ? sensEvals(X).filter((e) => e.eval_date >= ws && e.eval_date <= X.we) : Object.values(latestColors(sensEvals(X), items, evalWindow(X, v.mode))).map((x) => x.ev);
    const hit = pool.filter((e) => ["yellow", "red"].includes((e.scores || {})[v.id])).sort(by((e) => (e.scores[v.id] === "red" ? "0" : "1") + X.C[e.cadet_id].last_name));
    return `<h3 class="nm">${esc(it ? (it.kind === "sob" ? `${it.code} ${it.label}` : it.label) : v.id)}</h3><p class="mt-eb">${it && it.kind === "sob" ? "SOB" : "Trait"} · ${v.mode === "week" ? "dated this week" : "latest to date"}</p><p class="mt-sub">${plural(hit.length, "cadet")} below green</p>
      <div data-list>${hit.map((e) => { const c = X.C[e.cadet_id], r = e.scores[v.id], cm = (e.comments || {})[v.id]; return `<div class="mt-ec" style="--c:${r === "red" ? "var(--red)" : "#E2A400"}"><p>${nb(X, c)} <span class="chip ${RATING[r].cls}">${RATING[r].label}</span> <span class="mut small">${esc(fmtDay(e.eval_date))} · ${esc(e.event_label || "")}</span></p>${cm ? `<p>${esc(cm)}</p>` : ""}</div>`; }).join("") || none("Nobody.")}</div>`;
  },

  insp(X, v) {
    const I = inspData(X), pool = I.scope === "week" ? I.wk : I.term;
    const hit = pool.filter((i) => (v.id === "Knowledge question" ? i.missed > 0 : (i.marks || []).includes(v.id))).sort(by((i) => X.C[i.cadet_id].last_name + i.inspection_date));
    return `<h3 class="nm">${esc(v.id === "Knowledge question" ? "Knowledge questions missed" : v.id)}</h3><p class="mt-eb">Inspection discrepancy · ${I.scope === "week" ? "this week" : "this semester"}</p><p class="mt-sub">${plural(hit.length, "inspection")}</p>
      <div data-list>${hit.map((i) => `<div class="mt-ec" style="--c:${i.passed ? "#E2A400" : "var(--red)"}"><p>${nb(X, X.C[i.cadet_id])} ${resultPill(i)} <span class="mut small">${esc(fmtDay(i.inspection_date))} · ${esc(i.event_label || "")} · ${esc(uniformName(i.uniform))}</span></p>${i.comments ? `<p>${esc(i.comments)}</p>` : ""}</div>`).join("") || none("Nobody.")}</div>`;
  },

  bin(X, v) {
    const b = bins(X.s)[v.id];
    const P = pfaSummary(X.cad, pfraTests(X), T("pfa_results"));
    const l = X.cad.filter((c) => b.has(P.by[c.id].latest)).sort(by((c) => (P.by[c.id].latest ?? -1)));
    return `<h3 class="nm">${esc(b.label === "None" ? "No complete score" : b.label)}</h3><p class="mt-eb">PFRA · latest score</p><p class="mt-sub">${plural(l.length, "cadet")}</p>
      <div data-list>${l.map((c) => nb(X, c, P.by[c.id].latest != null ? ` <small>${fs(P.by[c.id].latest)}${P.by[c.id].delta ? ` · ${signed(P.by[c.id].delta)}` : ""}</small>` : "")).join("") || none("Nobody.")}</div>`;
  },
};

// =====================================================================================
// Slides for PowerPoint and print: the same sections as plain data (lib/pptx.js draws them)
// =====================================================================================
function specs(X, D) {
  const out = [], on = (k) => !D.skip.includes(k);
  const C = X.C;
  out.push({ k: "title", title: CONFIG.SITE_NAME, big: D.title || autoTitle(X), sub: `${fmtDayY(ws)} to ${fmtDayY(X.we)}` });
  if (on("opord")) {
    const l = weekLines(X, ws, X.we, X.opNow);
    out.push({ k: "table", title: X.nNow != null ? `OPORD ${X.nNow}` : "This Week's Events", head: ["Date", "Time", "Event", "Location", "Uniform"], rows: l.map((x) => [fmtDay(x.date), x.time || "", x.name, x.where || "", x.uod || ""]), empty: "Nothing scheduled." });
  }
  if (on("attendance")) {
    const rows = lad(X);
    const col = (key, ladder) => {
      const max = Math.max(...ladder.map((r) => r.n));
      return [...ladder].sort((a, b) => b.n - a.n).map((r) => ({ label: `${r.n}${r.n === max ? "+" : ""} (${r.action}): `, names: rows.filter((x) => (r.n === max ? x[key] >= r.n : x[key] === r.n)).map((x) => ({ t: cdt(x.c), hi: !!x[key + "New"] })) }));
    };
    out.push({ k: "ladder", title: "Attendance Tracking", heads: ["Unexcused PT Absences", "Unexcused LLAB Absences"], cols: [col("pt", X.s.ladder_pt), col("llab", X.s.ladder_llab)], note: `Counts through ${fmtDay(X.we)}. Highlighted: new this week.` });
  }
  if (on("discipline")) {
    const rows = T("discipline").filter((x) => C[x.cadet_id] && canSeeSensitive(C[x.cadet_id]) && x.incident_date >= ws && x.incident_date <= X.we).sort(by((x) => x.incident_date)).map((x) => [x.opord || "", cdt(C[x.cadet_id]), x.reason || "", x.action || ""]);
    out.push({ k: "table", title: "Discipline Tracking", head: ["OPORD #", "Cadet", "Reason", "Action"], rows, empty: "No new entries this week." });
  }
  if (on("inspections")) {
    const I = inspData(X);
    out.push({ k: "pfra", title: "Inspections", kpis: [[I.wk.length, "Inspected this week"], [I.wk.length ? pct((I.wk.length - I.fails.length) / I.wk.length) : "n/a", "Passed"], [I.fails.length, "Failed"], [I.avg == null ? "n/a" : fs(I.avg), "Average score"]],
      cols: [{ h: "Failed", text: I.fails.map((i) => `${cdt(C[i.cadet_id])} (${fs(+i.score)})`).join(", ") || "None" }, { h: `Most common discrepancies${I.scope === "week" ? "" : " this semester"}`, text: I.top.map(([m, n]) => `${m === "Knowledge question" ? "Knowledge questions" : markShort(m)} (${n})`).join(", ") || "None" }] });
  }
  if (on("evals")) {
    const col = latestColors(sensEvals(X), T("eval_items"), evalWindow(X, evMode));
    const cad = X.cad;
    const boxes = AS_LEVELS.filter((a) => cad.some((c) => c.as_level === a && col[c.id])).map((a) => {
      const g = groupBy(cad.filter((c) => c.as_level === a && col[c.id]), (c) => col[c.id].color);
      return { h: a + "s", groups: [["green", "Green"], ["yellow", "Yellow"], ["red", "Red"]].filter(([k]) => g[k]).map(([k, label]) => ({ c: k, label, names: g[k].sort(by((c) => c.last_name)).map((c) => cdt(c) + (col[c.id].ev.follow_up !== "none" ? "*" : "")) })) };
    });
    out.push({ k: "evals", title: "Evaluations", boxes, note: boxes.length ? `* follow-up recommended. ${evMode === "latest" ? "Latest evaluation to date." : "Evaluations dated this week."}` : "", empty: `No evaluations ${evMode === "latest" ? "yet" : "this week"}.` });
  }
  if (on("pfra")) {
    const P = pfaSummary(X.cad, pfraTests(X), T("pfa_results")), L = (c) => P.by[c.id].latest, s = X.s;
    const sc = X.cad.filter((c) => L(c) != null);
    const below = X.cad.filter((c) => L(c) == null || L(c) < s.pfa_pass).sort(by((c) => c.last_name));
    const top = sc.filter((c) => L(c) >= s.pfa_top).sort(by((c) => -L(c)));
    const avg = sc.length ? sc.reduce((a, c) => a + L(c), 0) / sc.length : null;
    out.push({ k: "pfra", title: "PFRA", kpis: [[avg == null ? "n/a" : fs(avg), "Average latest score"], [sc.length, "With a complete score"], [below.length, `Below ${fs(s.pfa_pass)} or none`], [top.length, `${fs(s.pfa_top)} or above`]],
      cols: [{ h: `Below ${fs(s.pfa_pass)} or no score`, text: below.map((c) => cdt(c) + (L(c) != null ? ` (${fs(L(c))})` : "")).join(", ") || "None" }, { h: `${fs(s.pfa_top)} or above`, text: top.map((c) => `${cdt(c)} (${fs(L(c))})`).join(", ") || "None" }] });
  }
  if (on("debrief")) {
    const wk = weekLines(X, ws, X.we, X.opNow).map((l) => l.name);
    out.push({ k: "cols", title: X.nNow != null ? `Ops ${X.nNow} Debrief` : "Ops Debrief", cols: [[{ h: "Week's Events", items: wk }, { h: "Strengths", items: lines(D.strengths) }], [{ h: "Weaknesses", items: lines(D.weaknesses) }, { h: "Lessons Learned / Action Items", items: lines(D.lessons) }]] });
    const fx = DEBRIEF.slice(3).filter(([k]) => lines(D[k]).length);
    if (fx.length) out.push({ k: "cols", title: "Further Evaluations", cols: [fx.filter((_, i) => i % 2 === 0).map(([k, h]) => ({ h, items: lines(D[k]) })), fx.filter((_, i) => i % 2 === 1).map(([k, h]) => ({ h, items: lines(D[k]) }))] });
  }
  if (on("aar")) D.aars.forEach((a) => out.push({ k: "bullets", title: a.title || "AAR", items: lines(a.body), empty: "Nothing entered." }));
  if (on("upcoming")) {
    const up = weekLines(X, X.nws, X.nwe, X.opNext).map((l) => `${l.name} · ${fmtDay(l.date)}`);
    out.push({ k: "bullets", title: X.nNext != null ? `Upcoming Week · OPORD ${X.nNext}` : "Upcoming Week", items: [...up, ...lines(D.upcoming)], empty: "Nothing scheduled yet." });
  }
  if (on("roadblocks")) out.push({ k: "bullets", title: "Roadblocks", items: lines(D.roadblocks), empty: "Nothing entered." });
  if (on("other")) D.other.forEach((a) => out.push({ k: "bullets", title: a.title || "Other Business", items: lines(a.body), empty: "Nothing entered." }));
  if (on("questions")) out.push({ k: "end", title: "Questions?" });
  return out;
}

const small = (t, size = ".8em") => (t ? `<p class="mutd" style="margin:.4em 0 0;font-size:${size}">${esc(t)}</p>` : "");
const sul = (items, empty) => (items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="mutd">${esc(empty || "Nothing entered.")}</p>`);
const frame = (title, body, cls = "") => `<section class="slide ${cls}"><div class="sh"><h2>${esc(title)}</h2></div><div class="sb">${body}</div><div class="sf"><b>${esc(footUnit())}</b><i>“${esc(CONFIG.MOTTO.toUpperCase())}”</i></div></section>`;
function toHtml(p) {
  if (p.k === "title") return frame(p.title, `<div class="big">${esc(p.big)}</div><div class="dt">${esc(p.sub)}</div>`, "title");
  if (p.k === "end") return frame(p.title, `<div class="big">${esc(p.title)}</div>`, "title");
  if (p.k === "ladder") {
    const n = Math.max(...p.cols.map((c) => c.length));
    const cell = (r) => (r ? esc(r.label) + r.names.map((x) => `<span class="${x.hi ? "newhit" : ""}">${esc(x.t)}</span>`).join(", ") : "");
    return frame(p.title, `<table class="lad"><thead><tr><th class="pt">${esc(p.heads[0])}</th><th class="ll">${esc(p.heads[1])}</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => `<tr>${p.cols.map((c) => `<td>${cell(c[i])}</td>`).join("")}</tr>`).join("")}</tbody></table>${small(p.note)}`);
  }
  if (p.k === "table") return frame(p.title, `<table class="dt"><thead><tr>${p.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${p.rows.length ? p.rows.map((r) => `<tr>${r.map((t) => `<td>${esc(t)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${p.head.length}" class="mutd">${esc(p.empty)}</td></tr>`}</tbody></table>`);
  if (p.k === "evals") {
    if (!p.boxes.length) return frame(p.title, `<p class="mutd">${esc(p.empty)}</p>`);
    const cls = { green: "g", yellow: "y", red: "r" };
    return frame(p.title, `<div class="cols" style="grid-template-columns:repeat(${Math.min(p.boxes.length, 4)},1fr)">${p.boxes.map((b) => `<div class="box gyr"><div class="h">${esc(b.h)}</div>${b.groups.map((g) => `<div class="${cls[g.c]}">${esc(g.label)}</div>${g.names.map((t) => `<div>${esc(t)}</div>`).join("")}`).join("")}</div>`).join("")}</div>${small(p.note, ".75em")}`);
  }
  if (p.k === "pfra") return frame(p.title, `<div class="kpi">${p.kpis.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div><div class="two">${p.cols.map((c) => `<div><b>${esc(c.h)}</b><p>${esc(c.text)}</p></div>`).join("")}</div>`);
  if (p.k === "cols") return frame(p.title, `<div class="two">${p.cols.map((col) => `<div>${col.map((sec) => `<b>${esc(sec.h)}</b>${sul(sec.items)}`).join("")}</div>`).join("")}</div>`);
  return frame(p.title, sul(p.items, p.empty));
}
