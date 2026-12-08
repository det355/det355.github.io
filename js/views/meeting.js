// Cadet Staff Meeting briefing: one screen per question the commander asks, built from the site's data.
import { sb, S, need, T, cadetsAll, ok, defaultDet, settingsFor, multiDet, detName, canSeeSensitive } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, by, groupBy, pct, fs, signed, AS_LEVELS, debounce } from "../lib/util.js";
import { attKey, latestColors, pfaSummary, eventApplies, ladderAction } from "../lib/calc.js";
import { ladderData } from "./attendance.js";

let ws = null, cur = -1, t0 = 0, tick = null;

const FIELDS = [
  ["bluf", "Bottom line", "Optional. One or two sentences for the commander. Leave blank and the briefing writes its own from the numbers."],
  ["strengths", "Sustain", "What went well, one per line"],
  ["weaknesses", "Improve", "What to fix, one per line"],
  ["lessons", "Action items", "Owner: task, one per line"],
  ["highlights", "Shout-outs", "Cadets or teams to recognize, one per line"],
  ["upcoming", "Week ahead notes", "Anything not on the calendar"],
  ["roadblocks", "Roadblocks", "A1: what's stuck and what you need\nA3: ..."],
];
const DIRS = ["A1", "A2", "A3", "A4/7", "A5/8", "A9", "Wing Staff"];
const SECTIONS = [["bluf", "Bottom line"], ["ready", "Readiness"], ["watch", "Watch list"], ["wins", "Wins"], ["review", "Week in review"], ["ahead", "Week ahead"], ["blocks", "Roadblocks"]];
const on = Object.fromEntries(SECTIONS.map(([k]) => [k, true]));
const ATTENDED = ["present", "alt_pt", "made_up"];
const FAIL = 75; // Air Force PFA composite needed to pass

export async function render(el) {
  await need("cadets", "events", "attendance", "evaluations", "eval_items", "discipline", "pfa_tests", "pfa_results", "weekly_reports", "det_settings", "ranking_cycles", "ranking_submissions");
  if (!ws) ws = weekStart(addDays(today(), -3));
  const det = defaultDet();
  const rep = () => T("weekly_reports").find((r) => r.detachment_id === det && r.week_start === ws) || { data: {} };
  const saveRep = debounce(async (data) => {
    try {
      const row = ok(await sb.from("weekly_reports").upsert({ detachment_id: det, week_start: ws, title: null, data, updated_by: S.me.id }, { onConflict: "detachment_id,week_start" }).select().single());
      const i = S.t.weekly_reports.findIndex((r) => r.detachment_id === det && r.week_start === ws);
      if (i >= 0) S.t.weekly_reports[i] = row; else S.t.weekly_reports.push(row);
      const s = el.querySelector("#saved"); if (s) s.textContent = "Saved for everyone";
    } catch (e) { toast(e.message, "err"); }
  }, 900);

  const draw = () => {
    const d = { ...rep().data };
    el.innerHTML = `<div class="ph"><div><div class="eyebrow"><span>${esc(detName(det))}</span><span>Cadet Staff Meeting</span></div><h1>Briefing</h1>
        <p>Week of ${esc(fmtDayY(ws))}. Everything below is built from attendance, PFRA, evaluations, discipline and rankings. Add the talking points on the left; they save for everyone.${multiDet() ? ` Showing ${esc(detName(det))}.` : ""}</p></div>
        <div class="toolbar" style="margin:0"><button class="btn" id="prev" aria-label="Previous week">←</button><input type="date" id="wk" value="${ws}" aria-label="Week of"><button class="btn" id="next" aria-label="Next week">→</button><button class="btn" id="print">Print / PDF</button><button class="btn primary" id="present">Present</button></div></div>
      <div class="brief-wrap">
        <aside class="panel no-print brief-edit"><h2>Talking points</h2><p class="mut small" id="saved">${rep().updated_at ? "Saved for everyone" : "Nothing saved for this week yet"}</p>
          ${FIELDS.map(([k, l, ph]) => `<label class="f">${l}<textarea data-k="${k}" rows="${k === "bluf" ? 2 : 3}" placeholder="${esc(ph)}">${esc(d[k] || "")}</textarea></label>`).join("")}
          <span class="lbl" style="margin-top:14px">Sections</span>${SECTIONS.map(([k, l]) => `<label class="check" style="display:flex;margin:5px 0"><input type="checkbox" data-on="${k}"${on[k] ? " checked" : ""}> ${l}</label>`).join("")}</aside>
        <div class="brief" id="brief">${frames(d, det).join("")}</div></div>`;
    el.querySelector("#wk").onchange = (e) => { ws = weekStart(e.target.value || today()); draw(); };
    el.querySelector("#prev").onclick = () => { ws = addDays(ws, -7); draw(); };
    el.querySelector("#next").onclick = () => { ws = addDays(ws, 7); draw(); };
    el.querySelector("#print").onclick = () => window.print();
    el.querySelector("#present").onclick = () => present(0);
    el.querySelectorAll("[data-on]").forEach((c) => (c.onchange = () => { on[c.dataset.on] = c.checked; rebuild(); }));
    el.querySelectorAll("[data-k]").forEach((i) => (i.oninput = () => {
      const data = { ...rep().data };
      el.querySelectorAll("[data-k]").forEach((x) => (data[x.dataset.k] = x.value));
      el.querySelector("#saved").textContent = "Saving…";
      saveRep(data);
      rebuild(data);
    }));
    el.querySelector("#brief").onclick = (e) => { const f = e.target.closest(".bf"); if (f && !e.target.closest("a")) present(Number(f.dataset.i)); };
  };
  const rebuild = (data) => { el.querySelector("#brief").innerHTML = frames(data || { ...rep().data }, det).join(""); };

  const present = (i) => {
    const all = [...el.querySelectorAll("#brief .bf")];
    if (!all.length) return;
    cur = Math.max(0, Math.min(all.length - 1, i));
    let ov = document.getElementById("pres");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "pres"; ov.className = "present"; ov.tabIndex = -1; document.body.appendChild(ov);
      t0 = Date.now(); document.documentElement.requestFullscreen?.().catch(() => {});
      clearInterval(tick); tick = setInterval(hud, 1000);
    }
    ov.innerHTML = `<div class="p-stage">${all[cur].outerHTML}</div>
      <div class="p-hud"><span id="pz"></span><span id="pt"></span></div>
      <nav class="p-nav">${all.map((f, k) => `<button data-go="${k}" class="${k === cur ? "on" : ""}"><i>${String(k + 1).padStart(2, "0")}</i>${esc(f.dataset.t)}</button>`).join("")}<button data-x="1" class="x" aria-label="Exit">Esc</button></nav>`;
    hud(); ov.focus();
    ov.onclick = (e) => {
      const g = e.target.closest("[data-go]"); if (g) return present(Number(g.dataset.go));
      if (e.target.closest("[data-x]")) return stop();
      if (e.target.closest(".p-stage")) present(cur + (e.clientX < innerWidth / 3 ? -1 : 1));
    };
  };
  const hud = () => {
    const z = document.getElementById("pz"), t = document.getElementById("pt"); if (!z) return;
    const d = new Date(), p = (n) => String(n).padStart(2, "0"), s = Math.floor((Date.now() - t0) / 1000);
    z.textContent = `${p(d.getUTCHours())}${p(d.getUTCMinutes())}Z`;
    t.textContent = `${Math.floor(s / 60)}:${p(s % 60)} elapsed`;
  };
  const stop = () => { document.getElementById("pres")?.remove(); cur = -1; clearInterval(tick); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  const keys = (e) => {
    if (cur < 0) return;
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); present(cur + 1); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); present(cur - 1); }
    else if (/^[1-9]$/.test(e.key)) present(Number(e.key) - 1);
    else if (e.key === "Escape") stop();
  };
  document.removeEventListener("keydown", window.__meetKeys || (() => {}));
  window.__meetKeys = keys; document.addEventListener("keydown", keys);
  document.onfullscreenchange = () => { if (!document.fullscreenElement && cur >= 0) stop(); };
  draw();
}

// ---------- numbers ----------
function model(det) {
  const we = addDays(ws, 6);
  const s = settingsFor(det);
  const cad = cadetsAll().filter((c) => c.detachment_id === det && c.status === "active");
  const C = Object.fromEntries(cad.map((c) => [c.id, c]));
  const evs = T("events").filter((e) => e.detachment_id === det && e.counts !== false);
  const A = attKey(T("attendance"));
  const tally = (list) => {
    let att = 0, unx = 0; const who = [];
    for (const e of list) for (const c of cad) {
      if (!eventApplies(e, c)) continue;
      const a = A[e.id + "|" + c.id]; if (!a) continue;
      if (ATTENDED.includes(a.status)) att++; else if (a.status === "unexcused") { unx++; who.push(c); }
    }
    return { att, unx, who, rate: att + unx ? att / (att + unx) : null };
  };
  const wk = (e) => weekStart(e.event_date);
  const weeks = [...new Set(evs.filter((e) => e.event_date <= we).map(wk))].sort();
  const series = weeks.map((w) => { const l = evs.filter((e) => wk(e) === w); return { w, pt: tally(l.filter((e) => e.kind === "PT")).rate, llab: tally(l.filter((e) => e.kind === "LLAB")).rate, all: tally(l).rate }; }).filter((x) => x.all != null);
  const thisWk = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date));
  const now = tally(thisWk), prev = tally(evs.filter((e) => e.event_date >= addDays(ws, -7) && e.event_date < ws));
  const perEvent = thisWk.map((e) => { const t = tally([e]); const marked = cad.filter((c) => eventApplies(e, c) && A[e.id + "|" + c.id]).length; return { e, ...t, marked }; });
  const ahead = evs.filter((e) => e.event_date > we && e.event_date <= addDays(we, 7)).sort(by((e) => e.event_date));
  const semester = tally(evs.filter((e) => e.event_date <= we));
  const clean = cad.filter((c) => !evs.some((e) => e.event_date <= we && (A[e.id + "|" + c.id] || {}).status === "unexcused") && evs.some((e) => e.event_date <= we && A[e.id + "|" + c.id]));

  // PFRA
  const tests = T("pfa_tests").filter((t) => t.detachment_id === det && (!t.test_date || t.test_date <= we));
  const P = pfaSummary(cad, tests, T("pfa_results"));
  const scored = cad.filter((c) => P.by[c.id].latest != null);
  const passN = scored.filter((c) => P.by[c.id].latest >= s.pfa_pass).length;
  const avg = scored.length ? scored.reduce((a, c) => a + P.by[c.id].latest, 0) / scored.length : null;

  // Evaluations (latest to date) and discipline: only what this person may see
  const sens = cad.filter((c) => canSeeSensitive(c));
  const SC = new Set(sens.map((c) => c.id));
  const items = T("eval_items");
  const evals = T("evaluations").filter((e) => SC.has(e.cadet_id));
  const col = latestColors(evals, items, { to: we });
  const colWeek = latestColors(evals, items, { from: ws, to: we });
  const disc = T("discipline").filter((x) => SC.has(x.cadet_id) && x.incident_date >= ws && x.incident_date <= we);

  // Watch list: one row per cadet, every reason as a tag
  const W = {};
  const add = (c, score, text, cls, isNew) => { const w = (W[c.id] ||= { c, score: 0, tags: [], isNew: false }); w.score += score; w.tags.push({ text, cls }); if (isNew) w.isNew = true; };
  const lad = ladderData(we, det);
  for (const x of lad) {
    const pa = ladderAction(s.ladder_pt, x.pt), la = ladderAction(s.ladder_llab, x.llab);
    if (pa && !/^no action/i.test(pa.action)) add(x.c, x.pt, `${x.pt} unexcused PT · ${pa.action}`, x.pt >= 4 ? "r" : "y", x.ptNew);
    if (la) add(x.c, 2 * x.llab, `${x.llab} unexcused LLAB · ${la.action}`, "r", x.llabNew);
  }
  for (const c of sens) {
    const k = col[c.id]; if (!k) continue;
    if (k.color === "red") add(c, 3, `Red evaluation${k.ev.event_label ? " · " + k.ev.event_label : ""}`, "r", k.ev.eval_date >= ws);
    if (k.ev.follow_up === "significant") add(c, 3, "Significant follow-up", "r", k.ev.eval_date >= ws);
  }
  // Milder flags go on the watch list only for someone already on it; otherwise they're counted.
  const devFU = sens.filter((c) => col[c.id] && col[c.id].ev.follow_up === "developmental");
  const lowPfa = scored.filter((c) => P.by[c.id].latest >= FAIL && P.by[c.id].latest < s.pfa_pass);
  for (const c of scored) { const v = P.by[c.id].latest; if (v < FAIL) add(c, 3, `PFRA ${fs(v)} · failing`, "r"); }
  for (const x of disc) add(C[x.cadet_id], 3, `Discipline · ${x.reason}`, "r", true);
  for (const c of devFU) if (W[c.id]) add(c, 1, "Developmental follow-up", "y");
  for (const c of lowPfa) if (W[c.id]) add(c, 1, `PFRA ${fs(P.by[c.id].latest)}`, "y");
  const watch = Object.values(W).sort((a, b) => b.score - a.score || a.c.last_name.localeCompare(b.c.last_name));

  // Rankings in progress
  const cycles = T("ranking_cycles").filter((cy) => cy.status === "open" && (!cy.detachment_id || cy.detachment_id === det)).map((cy) => ({ cy, lists: T("ranking_submissions").filter((x) => x.cycle_id === cy.id && (x.status === "submitted" || !x.ranker_id)).length }));

  return { we, s, cad, C, series, now, prev, perEvent, ahead, semester, clean, tests, P, scored, passN, avg, sens, col, colWeek, disc, watch, cycles, lad, devFU, lowPfa };
}

// ---------- frames ----------
const lines = (t) => String(t || "").split(/\n+/).map((x) => x.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
const list = (t, empty) => { const l = lines(t); return l.length ? `<ul class="bl">${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="dim">${empty}</p>`; };
const nm = (c) => `C/${esc(c.last_name)}`;
const pts = (a, b) => { if (a == null || b == null) return ""; const n = Math.abs(Math.round((a - b) * 100)); return n ? `${a > b ? "▲" : "▼"} ${n} ${n === 1 ? "pt" : "pts"} vs prior week` : "same as prior week"; };

function frames(d, det) {
  const M = model(det);
  const meta = `${esc(detName(det))} · Week of ${esc(fmtDay(ws))}`;
  const out = [];
  const frame = (key, title, body, cls = "") => { if (!on[key]) return; const i = out.length; out.push(`<section class="bf ${cls}" data-i="${i}" data-t="${esc(title)}"><header class="bf-h"><span class="no">${String(i + 1).padStart(2, "0")}</span><h3>${esc(title)}</h3><span class="meta">${meta}</span></header><div class="bf-b">${body}</div><footer class="bf-f"></footer></section>`); };
  const newN = M.watch.filter((w) => w.isNew).length;
  const reds = Object.values(M.col).filter((k) => k.color === "red").length;

  // 1. Bottom line
  const auto = [
    M.now.rate != null ? `Attendance was <b>${pct(M.now.rate)}</b> this week${M.prev.rate != null ? ` (${pts(M.now.rate, M.prev.rate)})` : ""}, with ${M.now.unx} unexcused ${M.now.unx === 1 ? "absence" : "absences"}.` : `No attendance taken for this week yet.`,
    `<b>${M.watch.length}</b> ${M.watch.length === 1 ? "cadet needs" : "cadets need"} attention${newN ? `, ${newN} new this week` : ""}.`,
    M.scored.length ? `<b>${M.passN} of ${M.scored.length}</b> scored cadets meet the PFRA standard of ${fs(M.s.pfa_pass)}.` : "",
    M.sens.length && Object.keys(M.col).length ? `${reds} red ${reds === 1 ? "evaluation" : "evaluations"} on latest record.` : "",
    M.ahead.length ? `Next up: ${esc(M.ahead.slice(0, 3).map((e) => e.name).join(", "))}.` : "",
  ].filter(Boolean);
  frame("bluf", "Bottom line", `<div class="bluf">
      <div class="bluf-l"><div class="k">Week of</div><div class="wk">${esc(fmtDay(ws))}<span>to ${esc(fmtDay(M.we))}</span></div>
        <div class="trio"><div><b class="${M.now.rate != null && M.now.rate < M.s.attendance_goal ? "bad" : ""}">${M.now.rate == null ? "n/a" : pct(M.now.rate)}</b><span>Attendance</span></div><div><b class="${M.watch.length ? "warn" : ""}">${M.watch.length}</b><span>Watch list</span></div><div><b>${M.scored.length ? pct(M.passN / M.scored.length) : "n/a"}</b><span>PFRA pass</span></div></div></div>
      <div class="bluf-r">${lines(d.bluf).length ? `<p class="lead">${esc(lines(d.bluf).join(" "))}</p><div class="k" style="margin-top:1.4em">From the numbers</div>` : ""}<ul class="bl auto">${auto.map((x) => `<li>${x}</li>`).join("")}</ul></div></div>`, "cover");

  // 2. Readiness
  const lvl = AS_LEVELS.map((a) => { const cs = M.sens.filter((c) => c.as_level === a && M.col[c.id]); const g = groupBy(cs, (c) => M.col[c.id].color); return { a, g: (g.green || []).length, y: (g.yellow || []).length, r: (g.red || []).length }; }).filter((x) => x.g + x.y + x.r);
  frame("ready", "Readiness", `<div class="rd">
      <div class="card2"><div class="k">Attendance by week</div><div class="big">${M.now.rate == null ? "n/a" : pct(M.now.rate)}<small>${M.prev.rate != null && M.now.rate != null ? pts(M.now.rate, M.prev.rate) : "this week"}</small></div>${trend(M.series, M.s.attendance_goal)}<div class="lg"><i class="l-pt"></i>PT <i class="l-ll"></i>LLAB <i class="l-goal"></i>Goal ${pct(M.s.attendance_goal)}</div></div>
      <div class="card2"><div class="k">PFRA, latest score per cadet</div><div class="big">${M.avg == null ? "n/a" : fs(M.avg)}<small>average · ${M.passN} of ${M.scored.length} at ${fs(M.s.pfa_pass)}+</small></div>${strip(M.scored.map((c) => M.P.by[c.id].latest), M.s.pfa_pass, M.s.pfa_top)}</div>
      <div class="card2"><div class="k">Evaluations, latest color by class</div>${lvl.length ? evalBars(lvl) : `<p class="dim">No evaluations yet.</p>`}</div>
      <div class="card2"><div class="k">Accountability</div><div class="mini">
        <div><b>${M.semester.rate == null ? "n/a" : pct(M.semester.rate)}</b><span>Semester attendance</span></div>
        <div><b>${M.clean.length}</b><span>No unexcused absences all term</span></div>
        <div><b>${M.lad.filter((x) => ladderAction(M.s.ladder_pt, x.pt) && !/^no action/i.test(ladderAction(M.s.ladder_pt, x.pt).action)).length}</b><span>On the PT ladder</span></div>
        <div><b>${M.lad.filter((x) => x.llab).length}</b><span>On the LLAB ladder</span></div>
        ${M.cycles.map((x) => `<div><b>${x.lists}</b><span>Lists in ${esc(x.cy.name)}</span></div>`).join("")}</div></div></div>`);

  // 3. Watch list
  const shown = M.watch.slice(0, 8);
  const also = [M.devFU.filter((c) => !M.watch.some((w) => w.c.id === c.id)).length ? `${M.devFU.filter((c) => !M.watch.some((w) => w.c.id === c.id)).length} more with a developmental follow-up` : "", M.lowPfa.filter((c) => !M.watch.some((w) => w.c.id === c.id)).length ? `${M.lowPfa.filter((c) => !M.watch.some((w) => w.c.id === c.id)).length} passing PFRA but under ${fs(M.s.pfa_pass)}` : ""].filter(Boolean);
  frame("watch", "Watch list", M.watch.length ? `<table class="wl"><tbody>${shown.map((w) => `<tr><td class="who"><a href="#/cadet/${w.c.id}">${nm(w.c)}</a>${w.isNew ? ' <em class="nw">New</em>' : ""}<span>${esc([w.c.as_level, w.c.school].filter(Boolean).join(" · "))}</span></td><td>${w.tags.map((t) => `<span class="wt ${t.cls}">${esc(t.text)}</span>`).join("")}</td></tr>`).join("")}</tbody></table>${M.watch.length > shown.length ? `<p class="dim">+ ${M.watch.length - shown.length} more: ${esc(M.watch.slice(shown.length).map((w) => "C/" + w.c.last_name).join(", "))}</p>` : ""}${also.length ? `<p class="also">Also tracking: ${esc(also.join(" · "))}</p>` : ""}`
    : `<div class="clear"><b>All clear</b><span>No one is on the ladder, below the PFRA standard, or flagged by an evaluation.</span></div>`);

  // 4. Wins
  const top = M.scored.filter((c) => M.P.by[c.id].latest >= M.s.pfa_top).sort(by((c) => -M.P.by[c.id].latest));
  const imp = M.scored.filter((c) => M.P.by[c.id].delta > 0).sort(by((c) => -M.P.by[c.id].delta)).slice(0, 5);
  const greens = M.sens.filter((c) => M.colWeek[c.id] && M.colWeek[c.id].color === "green");
  frame("wins", "Wins", `<div class="wins">
      <div class="card2"><div class="k">PFRA ${fs(M.s.pfa_top)} and above</div>${top.length ? `<div class="names">${top.slice(0, 14).map((c) => `<span>${nm(c)} <b>${fs(M.P.by[c.id].latest)}</b></span>`).join("")}${top.length > 14 ? `<span class="dim">+${top.length - 14} more</span>` : ""}</div>` : `<p class="dim">None yet.</p>`}</div>
      <div class="card2"><div class="k">Most improved PFRA</div>${imp.length ? `<ol class="podium">${imp.map((c) => `<li>${nm(c)}<b>${signed(M.P.by[c.id].delta)}</b></li>`).join("")}</ol>` : `<p class="dim">Needs two tests.</p>`}</div>
      <div class="card2"><div class="k">Green evaluations this week</div>${greens.length ? `<div class="names">${greens.map((c) => `<span>${nm(c)}</span>`).join("")}</div>` : `<p class="dim">None dated this week.</p>`}<div class="k" style="margin-top:1.2em">Zero unexcused all term</div><div class="big sm">${M.clean.length}<small>of ${M.cad.length} cadets</small></div></div>
      <div class="card2"><div class="k">Shout-outs</div>${list(d.highlights, "Add shout-outs on the left.")}</div></div>`);

  // 5. Week in review
  frame("review", "Week in review", `<div class="rv">
      <div>${M.perEvent.length ? M.perEvent.map((x) => `<div class="evr"><div class="en"><b>${esc(x.e.name)}</b><span>${esc(fmtDay(x.e.event_date))} · ${x.marked ? x.marked + " marked" : "not taken"}</span></div><div class="bar"><i style="width:${x.rate == null ? 0 : Math.round(x.rate * 100)}%" class="${x.rate != null && x.rate < M.s.attendance_goal ? "bad" : ""}"></i></div><div class="pc">${x.rate == null ? "n/a" : pct(x.rate)}</div>${x.who.length ? `<div class="ux">Unexcused: ${x.who.map(nm).join(", ")}</div>` : ""}</div>`).join("") : `<p class="dim">No events this week.</p>`}</div>
      <div class="siy"><div><div class="k s">Sustain</div>${list(d.strengths, "Nothing entered.")}</div><div><div class="k i">Improve</div>${list(d.weaknesses, "Nothing entered.")}</div><div><div class="k a">Action items</div>${list(d.lessons, "Nothing entered.")}</div></div></div>`);

  // 6. Week ahead
  const days = Array.from({ length: 7 }, (_, k) => addDays(M.we, k + 1));
  frame("ahead", "Week ahead", `<div class="cal">${days.map((dy) => { const es = M.ahead.filter((e) => e.event_date === dy); const dt = new Date(dy + "T12:00:00"); return `<div class="day${es.length ? " has" : ""}"><div class="dn">${dt.toLocaleDateString("en-US", { weekday: "short" })}</div><div class="dd">${dt.getDate()}</div>${es.map((e) => `<div class="ev ${e.kind === "PT" ? "pt" : e.kind === "LLAB" ? "ll" : ""}">${esc(e.name)}</div>`).join("")}</div>`; }).join("")}</div>
      ${lines(d.upcoming).length ? `<div class="k" style="margin-top:1.2em">Also</div>${list(d.upcoming, "")}` : ""}`);

  // 7. Roadblocks
  const rb = {}; const other = [];
  for (const l of lines(d.roadblocks)) { const m = l.match(/^([A-Za-z0-9/ ]+?)\s*[:\-–]\s*(.+)$/); const dir = m && DIRS.find((x) => x.toLowerCase() === m[1].trim().toLowerCase()); if (dir) (rb[dir] ||= []).push(m[2]); else other.push(l); }
  frame("blocks", "Roadblocks", `<div class="rb">${DIRS.map((x) => `<div class="dir${rb[x] ? " hit" : ""}"><b>${esc(x)}</b>${rb[x] ? `<ul class="bl">${rb[x].map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<span>Clear</span>`}</div>`).join("")}${other.length ? `<div class="dir hit"><b>Other</b><ul class="bl">${other.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}</div>`);
  return out;
}

// ---------- charts (SVG, colors from the frame's CSS) ----------
function trend(series, goal) {
  if (series.length < 2) return `<p class="dim">Needs two weeks of attendance.</p>`;
  const W = 520, H = 150, L = 30, R = 10, Tp = 8, B = 22;
  const vals = series.flatMap((x) => [x.pt, x.llab]).filter((v) => v != null);
  const lo = Math.min(0.7, Math.floor(Math.min(...vals, goal) * 10) / 10);
  const x = (i) => L + (i * (W - L - R)) / (series.length - 1), y = (v) => Tp + ((1 - v) * (H - Tp - B)) / (1 - lo);
  const path = (k) => series.map((p, i) => (p[k] == null ? null : `${x(i)},${y(p[k])}`)).filter(Boolean).join(" ");
  const ticks = [lo, (1 + lo) / 2, 1].map((v) => `<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${Math.round(v * 100)}</text>`).join("");
  const lab = series.map((p, i) => (i === 0 || i === series.length - 1 || i % 3 === 0 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(fmtDay(p.w))}</text>` : "")).join("");
  const last = series[series.length - 1];
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Attendance by week">${ticks}<line class="goal" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/>
    <polyline class="pt" points="${path("pt")}"/><polyline class="ll" points="${path("llab")}"/>${last.pt != null ? `<circle class="pt" cx="${x(series.length - 1)}" cy="${y(last.pt)}" r="3.5"/>` : ""}${last.llab != null ? `<circle class="ll" cx="${x(series.length - 1)}" cy="${y(last.llab)}" r="3.5"/>` : ""}${lab}</svg>`;
}
function strip(scores, pass, top) {
  if (!scores.length) return `<p class="dim">No scores yet.</p>`;
  const W = 520, H = 120, L = 10, R = 10, base = 92;
  const lo = Math.min(60, Math.floor(Math.min(...scores) / 10) * 10), x = (v) => L + ((v - lo) * (W - L - R)) / (100 - lo);
  const placed = [];
  const dots = [...scores].sort((a, b) => a - b).map((v) => { let lvl = 0; while (placed.some((p) => p.lvl === lvl && Math.abs(p.x - x(v)) < 9)) lvl++; placed.push({ x: x(v), lvl }); return `<circle class="${v < pass ? "bad" : v >= top ? "top" : ""}" cx="${x(v)}" cy="${base - 4 - lvl * 9}" r="4"/>`; }).join("");
  const tk = [lo, ...Array.from({ length: (100 - lo) / 10 }, (_, k) => lo + 10 * (k + 1))].map((v) => `<text x="${x(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join("");
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="PFRA scores"><line class="g" x1="${L}" x2="${W - R}" y1="${base + 2}" y2="${base + 2}"/><line class="cut" x1="${x(pass)}" x2="${x(pass)}" y1="6" y2="${base + 6}"/><text class="cutl" x="${x(pass) + 4}" y="14">${fs(pass)}</text>${dots}${tk}</svg>`;
}
function evalBars(rows) {
  const max = Math.max(...rows.map((r) => r.g + r.y + r.r));
  return `<div class="eb">${rows.map((r) => `<div class="ebr"><span>${esc(r.a)}</span><div class="ebb">${[["g", r.g], ["y", r.y], ["r", r.r]].map(([k, n]) => (n ? `<i class="${k}" style="width:${(n / max) * 100}%">${n}</i>` : "")).join("")}</div></div>`).join("")}<div class="lg"><i class="l-g"></i>Green <i class="l-y"></i>Yellow <i class="l-r"></i>Red</div></div>`;
}
