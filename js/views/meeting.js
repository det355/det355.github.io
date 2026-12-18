// Staff meeting: the weekly Ops debrief and wing staff, run live from the site.
// Same order as the detachment's slides (overview, OPORD, attendance, discipline, inspections, evaluations,
// debrief, AARs, upcoming week, roadblocks, questions), plus PFRA. Every name, event, bar and
// number opens its details in a side panel, on the page and in full screen, so cadre can dig in
// while it's being briefed. The same content still exports as an editable PowerPoint and prints as slides.
// This module loads the week, draws the page and wires its events; the parts live in views/meeting/.
import { sb, S, need, T, ok, defaultDet } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY } from "../lib/util.js";
import { pageHead, menu, mi } from "../lib/ui.js";
import { signupCounts } from "../lib/portal.js";
import { discDialog } from "./discipline.js";
import { icon } from "../lib/icons.js";
import { ws, at, evMode, logged, setWs, setAt, setEvMode, setAttTab, setChoosing, prepReport } from "./meeting/report-state.js";
import { clone, mergeReport, takeIn, createSaver } from "./meeting/report-save.js";
import { ctx } from "./meeting/week.js";
import { shown, navHtml, stageHtml } from "./meeting/sections.js";
import { DRAWERS, panelHtml } from "./meeting/drawers.js";
import { wirePresent } from "./meeting/presentation.js";
import { printSlides, downloadPptx } from "./meeting/export.js";

export async function render(el) {
  await need("cadets", "events", "attendance", "evaluations", "eval_items", "discipline", "pfa_tests", "pfa_results", "weekly_reports", "det_settings", "schedule_items", "opords", "opord_events", "cadet_notes", "inspections", "form2s");
  if (!ws) setWs(weekStart(addDays(today(), -3)));
  const det = defaultDet();
  let X, D, counts = {}, editing = null, stack = [];

  // ---- talking points: typed here, saved per week for every staff member. A save sends only the parts changed
  // here, merged into a fresh copy of the week, so two people typing in different sections keep both. base is the
  // week as last loaded or saved; saves run one at a time, so switching weeks waits for the one in flight.
  let base = {};
  const setSaved = (t) => { const s = el.querySelector("#saved"); if (s) s.textContent = t; };
  const saver = createSaver(async (p) => {
    try {
      const cur = ok(await sb.from("weekly_reports").select("data").eq("detachment_id", det).eq("week_start", p.ws).maybeSingle());
      const { mine, data } = mergeReport(cur?.data, p.data, p.base);
      const row = ok(await sb.from("weekly_reports").upsert({ detachment_id: det, week_start: p.ws, title: data.title || null, data, updated_by: S.me.id }, { onConflict: "detachment_id,week_start" }).select().single());
      const i = S.t.weekly_reports.findIndex((r) => r.detachment_id === det && r.week_start === p.ws);
      if (i >= 0) S.t.weekly_reports[i] = row; else S.t.weekly_reports.push(row);
      // Take in what others saved, in the parts not touched here since.
      if (p.ws === ws) base = takeIn(D, data, mine, p.base);
      setSaved("Saved");
    } catch (e) { setSaved(""); toast(e.message, "err"); }
  });
  const flush = saver.flush;
  const queue = () => { saver.queue({ ws, base, data: clone(D) }); setSaved("Saving…"); };

  const load = () => {
    X = ctx(det);
    const r = T("weekly_reports").find((x) => x.detachment_id === det && x.week_start === ws);
    D = prepReport(r && r.data);
    base = clone(D);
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

  const go = (k) => { if (editing && editing !== k) { editing = null; flush(); } setAt(k); drawNav(); drawStage(); root.querySelector("#stage").scrollTop = 0; };
  const step = (n) => { const v = shown(D), i = v.findIndex(([k]) => k === at); const j = Math.max(0, Math.min(v.length - 1, (i < 0 ? 0 : i) + n)); if (v[j][0] !== at) go(v[j][0]); };

  const drawTop = () => {
    root.querySelector("#wkl").innerHTML = `<b>${X.nNow != null ? `OPORD ${X.nNow}` : "Week of"}</b><span>${esc(fmtDay(ws))} – ${esc(fmtDayY(X.we))}</span>`;
    root.querySelector("#wk").value = ws;
    const r = T("weekly_reports").find((x) => x.detachment_id === det && x.week_start === ws);
    setSaved(r && r.updated_at ? "Saved" : "");
  };
  const drawNav = () => { root.querySelector("#nav").innerHTML = navHtml(X, D); };
  const drawStage = () => {
    if (!shown(D).some(([k]) => k === at)) setAt("overview");
    root.querySelector("#stage").innerHTML = stageHtml(X, D, editing, counts);
  };
  const drawAll = () => { drawTop(); drawNav(); drawStage(); drawDr(); };

  // ---- the side panel: a stack, so a name opened from an event can go back to the event
  const drawDr = () => {
    const dr = root.querySelector("#dr");
    if (!stack.length) { dr.hidden = true; dr.innerHTML = ""; return; }
    const v = stack[stack.length - 1];
    const body = DRAWERS[v.k](X, v, counts);
    if (!body) { stack.pop(); drawDr(); return; }
    dr.hidden = false;
    dr.innerHTML = panelHtml(stack, body);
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
    const t = e.target.closest("[data-cadet],[data-event],[data-oe],[data-item],[data-f2],[data-insp],[data-bin],[data-go],[data-dr],[data-drstep],[data-edit],[data-seg],[data-step],[data-add],[data-del],#chooseDone,#addDisc");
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
    else if (t.dataset.f2) open({ k: "form2", id: t.dataset.f2, mode: evMode });
    else if (t.dataset.insp) open({ k: "insp", id: t.dataset.insp });
    else if (t.dataset.bin) open({ k: "bin", id: +t.dataset.bin });
    else if (t.dataset.go) go(t.dataset.go);
    else if (t.dataset.step) step(+t.dataset.step);
    else if (t.dataset.dr === "close") { stack = []; drawDr(); }
    else if (t.dataset.dr === "back") { stack.pop(); drawDr(); }
    else if (t.dataset.drstep) { const v = stack[stack.length - 1]; const j = v.list.indexOf(v.id) + +t.dataset.drstep; if (v.list[j]) { v.id = v.list[j]; drawDr(); } }
    else if (t.dataset.seg) { const [k, val] = t.dataset.seg.split(":"); if (k === "ev") setEvMode(val); else setAttTab(val); drawStage(); if (k === "ev") drawNav(); }
    else if (t.dataset.edit) {
      editing = editing === t.dataset.edit ? null : t.dataset.edit;
      if (!editing) await flush();
      drawNav(); drawStage();
      if (editing) root.querySelector("#stage [data-k], #stage [data-blk]")?.focus();
    }
    else if (t.dataset.add) { D[t.dataset.add].push({ title: t.dataset.add === "aars" ? "AAR" : "", body: "" }); queue(); drawStage(); const l = root.querySelectorAll(`#stage [data-blk^="${t.dataset.add}:"][data-f="title"]`); l[l.length - 1]?.select(); }
    else if (t.dataset.del) { const [k, i] = t.dataset.del.split(":"); D[k].splice(+i, 1); queue(); drawStage(); }
    else if (t.id === "chooseDone") { setChoosing(false); await flush(); drawNav(); drawStage(); }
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
  const setWeek = async (w) => { await flush(); setWs(weekStart(w || today())); editing = null; stack = []; load(); drawAll(); };
  root.querySelector("#prev").onclick = () => setWeek(addDays(ws, -7));
  root.querySelector("#next").onclick = () => setWeek(addDays(ws, 7));
  root.querySelector("#wk").onchange = (e) => setWeek(e.target.value);
  root.querySelector("#choose").onclick = () => { setChoosing(true); drawNav(); };
  wirePresent(root, { step, hasDrawer: () => stack.length, closeDrawer: () => { stack = []; drawDr(); } });
  root.querySelector("#print").onclick = () => printSlides(root, X, D);
  root.querySelector("#pptx").onclick = () => downloadPptx(() => [X, D]);

  drawAll();
}
