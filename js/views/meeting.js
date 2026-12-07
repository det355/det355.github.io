import { sb, S, need, stale, T, cadetsAll, ok, inDet, defaultDet, settingsFor, multiDet, detName, canSeeSensitive } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, by, groupBy, pct, fs, AS_LEVELS, debounce } from "../lib/util.js";
import { CONFIG } from "../config.js";
import { attKey, ATT, latestColors, pfaSummary, eventApplies } from "../lib/calc.js";
import { ladderData } from "./attendance.js";

let ws = null, latestToDate = false, presenting = -1;
const FIELDS = [
  ["title", "Title", "OPORD 8 DEBRIEF & OPORD 9 WING STAFF"],
  ["strengths", "Strengths (one per line)", ""],
  ["weaknesses", "Weaknesses (one per line)", ""],
  ["lessons", "Lessons learned / action items", ""],
  ["highlights", "Highlights and honorable mentions", ""],
  ["aar", "AAR notes", ""],
  ["upcoming", "Upcoming week (added to the scheduled events)", ""],
  ["roadblocks", "Roadblocks by directorate", "A1\nA2\nA3\nA4/7\nA5/8\nA9\nWing Staff"],
];
const SLIDES = [["title", "Title"], ["ladder", "Attendance tracking"], ["week", "This week's attendance"], ["disc", "Discipline tracking"], ["evals", "Evaluations"], ["pfra", "PFRA"], ["debrief", "Debrief"], ["aar", "AAR"], ["upcoming", "Upcoming week"], ["roadblocks", "Roadblocks"], ["questions", "Questions"]];
let on = Object.fromEntries(SLIDES.map(([k]) => [k, !["aar", "pfra", "week"].includes(k)]));

export async function render(el) {
  await need("cadets", "events", "attendance", "evaluations", "eval_items", "discipline", "pfa_tests", "pfa_results", "weekly_reports", "det_settings");
  if (!ws) ws = weekStart(addDays(today(), -3));
  const det = defaultDet();
  const rep = () => T("weekly_reports").find((r) => r.detachment_id === det && r.week_start === ws) || { data: {} };
  const saveRep = debounce(async (data) => {
    try {
      const row = ok(await sb.from("weekly_reports").upsert({ detachment_id: det, week_start: ws, title: data.title || null, data, updated_by: S.me.id }, { onConflict: "detachment_id,week_start" }).select().single());
      const i = S.t.weekly_reports.findIndex((r) => r.detachment_id === det && r.week_start === ws);
      if (i >= 0) S.t.weekly_reports[i] = row; else S.t.weekly_reports.push(row);
      el.querySelector("#saved").textContent = "Saved";
    } catch (e) { toast(e.message, "err"); }
  }, 900);

  const draw = () => {
    const d = { ...rep().data };
    el.innerHTML = `<div class="ph"><div><h1>Staff meeting</h1><p>Slides build themselves from the week's attendance, discipline log, evaluations and PFRA. Type the debrief points on the left; they save for everyone.${multiDet() ? ` Showing ${S.det === "all" ? "your home detachment" : esc(detName(det))}.` : ""}</p></div></div>
      <div class="deck-tools"><label class="small">Week of <input type="date" id="wk" value="${ws}"></label><button class="btn small" id="prev">Previous week</button><button class="btn small" id="next">Next week</button>
        <label class="check small"><input type="checkbox" id="ltd"${latestToDate ? " checked" : ""}> Evaluations: latest to date (not just this week)</label><span class="sp" style="flex:1"></span>
        <button class="btn" id="print">Print / PDF</button><button class="btn primary" id="present">Present</button></div>
      <div class="split" style="grid-template-columns:minmax(0,360px) minmax(0,1fr)"><div class="panel no-print"><h2>Talking points</h2><p class="mut small" id="saved">${rep().updated_at ? "Saved" : ""}</p>
        ${FIELDS.map(([k, l, ph]) => `<label class="f" style="margin-bottom:12px">${l}${k === "title" ? `<input type="text" data-k="${k}" value="${esc(d[k] || "")}" placeholder="${esc(ph)}">` : `<textarea data-k="${k}" placeholder="${esc(ph)}">${esc(d[k] ?? (k === "roadblocks" ? ph : ""))}</textarea>`}</label>`).join("")}
        <h3 style="margin-top:16px">Slides</h3>${SLIDES.map(([k, l]) => `<label class="check" style="display:flex;margin:4px 0"><input type="checkbox" data-on="${k}"${on[k] ? " checked" : ""}> ${l}</label>`).join("")}</div>
        <div class="deck" id="deck">${slides(d, det).join("")}</div></div>`;
    el.querySelector("#wk").onchange = (e) => { ws = weekStart(e.target.value || today()); draw(); };
    el.querySelector("#prev").onclick = () => { ws = addDays(ws, -7); draw(); };
    el.querySelector("#next").onclick = () => { ws = addDays(ws, 7); draw(); };
    el.querySelector("#ltd").onchange = (e) => { latestToDate = e.target.checked; redeck(); };
    el.querySelector("#print").onclick = () => window.print();
    el.querySelector("#present").onclick = () => present(0);
    el.querySelectorAll("[data-on]").forEach((c) => (c.onchange = () => { on[c.dataset.on] = c.checked; redeck(); }));
    el.querySelectorAll("[data-k]").forEach((i) => (i.oninput = () => {
      const data = { ...rep().data };
      el.querySelectorAll("[data-k]").forEach((x) => (data[x.dataset.k] = x.value));
      el.querySelector("#saved").textContent = "Saving…";
      saveRep(data);
      redeck(data);
    }));
  };
  const redeck = (data) => { el.querySelector("#deck").innerHTML = slides(data || { ...rep().data }, det).join(""); };
  const present = (i) => {
    const all = [...el.querySelectorAll("#deck .slide")];
    if (!all.length) return;
    presenting = Math.max(0, Math.min(all.length - 1, i));
    let ov = document.getElementById("pres");
    if (!ov) { ov = document.createElement("div"); ov.id = "pres"; ov.className = "present"; document.body.appendChild(ov); ov.tabIndex = -1; document.documentElement.requestFullscreen?.().catch(() => {}); }
    ov.innerHTML = all[presenting].outerHTML + `<div class="pctl">${presenting + 1} / ${all.length} · arrows to move · Esc to exit</div>`;
    ov.focus();
    ov.onclick = (e) => present(presenting + (e.clientX < innerWidth / 3 ? -1 : 1));
  };
  const keys = (e) => {
    if (presenting < 0) return;
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); present(presenting + 1); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); present(presenting - 1); }
    else if (e.key === "Escape") { document.getElementById("pres")?.remove(); presenting = -1; if (document.fullscreenElement) document.exitFullscreen(); }
  };
  document.removeEventListener("keydown", window.__meetKeys || (() => {}));
  window.__meetKeys = keys; document.addEventListener("keydown", keys);
  document.onfullscreenchange = () => { if (!document.fullscreenElement && presenting >= 0) { document.getElementById("pres")?.remove(); presenting = -1; } };
  draw();
}

const lines = (t) => String(t || "").split(/\n+/).map((s) => s.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
const bullets = (t) => { const l = lines(t); return l.length ? `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="mutd">Nothing entered.</p>`; };
const slide = (title, body, cls = "") => `<section class="slide ${cls}"><div class="sh"><h2>${esc(title)}</h2></div><div class="sb">${body}</div><div class="sf"><b>${esc(CONFIG.UNIT_LINE.toUpperCase().replace("AFROTC", "AIR FORCE ROTC"))}</b><i>“${esc(CONFIG.MOTTO.toUpperCase())}”</i></div></section>`;

function slides(d, det) {
  const we = addDays(ws, 6), out = [];
  const cad = cadetsAll().filter((c) => c.detachment_id === det);
  const C = Object.fromEntries(cad.map((c) => [c.id, c]));
  const s = settingsFor(det);
  const evs = T("events").filter((e) => e.detachment_id === det);
  if (on.title) out.push(`<section class="slide title"><div class="sh"><h2>${esc(CONFIG.SITE_NAME)}</h2></div><div class="sb"><div class="big">${esc(d.title || "Ops Debrief & Wing Staff")}</div><div class="dt">${esc(fmtDayY(ws))} to ${esc(fmtDayY(we))}</div></div><div class="sf"><b>${esc(CONFIG.UNIT_LINE.toUpperCase().replace("AFROTC", "AIR FORCE ROTC"))}</b><i>“${esc(CONFIG.MOTTO.toUpperCase())}”</i></div></section>`);
  if (on.ladder) {
    const rows = ladderData(we, det);
    const col = (key, ladder) => {
      const max = Math.max(...ladder.map((r) => r.n));
      return [...ladder].sort((a, b) => b.n - a.n).map((r) => { const hit = rows.filter((x) => (r.n === max ? x[key] >= r.n : x[key] === r.n)); return `${r.n}${r.n === max ? "+" : ""} (${esc(r.action)}): ${hit.map((x) => `<span class="${x[key + "New"] ? "newhit" : ""}">C/${esc(x.c.last_name)}</span>`).join(", ")}`; });
    };
    const pt = col("pt", s.ladder_pt), ll = col("llab", s.ladder_llab);
    const n = Math.max(pt.length, ll.length);
    out.push(slide("Attendance Tracking", `<table class="lad"><thead><tr><th class="pt">Unexcused PT Absences</th><th class="ll">Unexcused LLAB Absences</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => `<tr><td>${pt[i] || ""}</td><td>${ll[i] || ""}</td></tr>`).join("")}</tbody></table><p class="mutd" style="margin:.4em 0 0;font-size:.8em">Counts through ${esc(fmtDay(we))}. Highlighted: new this week.</p>`));
  }
  if (on.week) {
    const wk = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date));
    const A = attKey(T("attendance"));
    const rowsW = wk.map((e) => { const cs = cad.filter((c) => c.status === "active" && eventApplies(e, c)); const m = cs.map((c) => A[e.id + "|" + c.id]).filter(Boolean); const att = m.filter((a) => ["present", "alt_pt", "made_up"].includes(a.status)).length; const unx = cs.filter((c) => (A[e.id + "|" + c.id] || {}).status === "unexcused"); return `<tr><td>${esc(e.name)}</td><td>${esc(fmtDay(e.event_date))}</td><td>${att + unx.length ? pct(att / (att + unx.length)) : ""}</td><td>${unx.map((c) => "C/" + esc(c.last_name)).join(", ")}</td></tr>`; });
    out.push(slide("This Week's Attendance", rowsW.length ? `<table class="dt"><thead><tr><th>Event</th><th>Date</th><th>Attended</th><th>Unexcused</th></tr></thead><tbody>${rowsW.join("")}</tbody></table>` : `<p class="mutd">No events entered for this week.</p>`));
  }
  if (on.disc) {
    const ds = T("discipline").filter((x) => C[x.cadet_id] && x.incident_date >= ws && x.incident_date <= we).sort(by((x) => x.incident_date));
    out.push(slide("Discipline Tracking", `<table class="dt"><thead><tr><th>OPORD #</th><th>Cadet</th><th>Reason</th><th>Action</th></tr></thead><tbody>${ds.length ? ds.map((x) => `<tr><td>${esc(x.opord || "")}</td><td>C/${esc(C[x.cadet_id].last_name)}</td><td>${esc(x.reason)}</td><td>${esc(x.action)}</td></tr>`).join("") : `<tr><td colspan="4" class="mutd">No new entries this week.</td></tr>`}</tbody></table>`));
  }
  if (on.evals) {
    const items = T("eval_items");
    const col = latestColors(T("evaluations").filter((e) => C[e.cadet_id] && canSeeSensitive(C[e.cadet_id])), items, latestToDate ? { to: we } : { from: ws, to: we });
    const lv = AS_LEVELS.filter((a) => cad.some((c) => c.as_level === a && col[c.id]));
    const box = (a) => { const g = groupBy(cad.filter((c) => c.as_level === a && col[c.id]), (c) => col[c.id].color); return `<div class="box gyr"><div class="h">${a}s</div>${[["green", "g", "Green"], ["yellow", "y", "Yellow"], ["red", "r", "Red"]].map(([k, cl, l]) => g[k] ? `<div class="${cl}">${l}</div>${g[k].sort(by((c) => c.last_name)).map((c) => `<div>C/${esc(c.last_name)}${col[c.id].ev.follow_up !== "none" ? "*" : ""}</div>`).join("")}` : "").join("")}</div>`; };
    out.push(slide("Evaluations", lv.length ? `<div class="cols" style="grid-template-columns:repeat(${Math.min(lv.length, 3)},1fr)">${lv.map(box).join("")}</div><p class="mutd" style="margin:.3em 0 0;font-size:.75em">* follow-up recommended. ${latestToDate ? "Latest evaluation to date." : "Evaluations dated this week."}</p>` : `<p class="mutd">No evaluations ${latestToDate ? "yet" : "this week"}.</p>`));
  }
  if (on.pfra) {
    const tests = T("pfa_tests").filter((t) => t.detachment_id === det && (!t.test_date || t.test_date <= we));
    const act = cad.filter((c) => c.status === "active");
    const P = pfaSummary(act, tests, T("pfa_results"));
    const sc = act.filter((c) => P.by[c.id].latest != null);
    const below = act.filter((c) => P.by[c.id].latest == null || P.by[c.id].latest < s.pfa_pass);
    const top = sc.filter((c) => P.by[c.id].latest >= s.pfa_top);
    const avg = sc.length ? sc.reduce((a, c) => a + P.by[c.id].latest, 0) / sc.length : null;
    out.push(slide("PFRA", `<div class="kpi"><div><b>${avg == null ? "n/a" : fs(avg)}</b><span>Average latest score</span></div><div><b>${sc.length}</b><span>With a complete score</span></div><div><b>${below.length}</b><span>Below ${fs(s.pfa_pass)} or none</span></div><div><b>${top.length}</b><span>${fs(s.pfa_top)} or above</span></div></div>
      <div class="two"><div><b>Below ${fs(s.pfa_pass)} or no score</b><p>${below.sort(by((c) => c.last_name)).map((c) => `C/${esc(c.last_name)}${P.by[c.id].latest != null ? ` (${fs(P.by[c.id].latest)})` : ""}`).join(", ") || "None"}</p></div><div><b>${fs(s.pfa_top)} or above</b><p>${top.sort(by((c) => -P.by[c.id].latest)).map((c) => `C/${esc(c.last_name)} (${fs(P.by[c.id].latest)})`).join(", ") || "None"}</p></div></div>`));
  }
  if (on.debrief) out.push(slide("Ops Debrief", `<div class="two"><div><b>Strengths</b>${bullets(d.strengths)}<b>Lessons Learned / Action Items</b>${bullets(d.lessons)}</div><div><b>Weaknesses</b>${bullets(d.weaknesses)}${lines(d.highlights).length ? `<b>Highlights</b>${bullets(d.highlights)}` : ""}</div></div>`));
  if (on.aar) out.push(slide("AAR", bullets(d.aar)));
  if (on.upcoming) {
    const nx = evs.filter((e) => e.event_date > we && e.event_date <= addDays(we, 7)).sort(by((e) => e.event_date));
    out.push(slide("Upcoming Week", `<ul>${nx.map((e) => `<li>${esc(e.name)} · ${esc(fmtDay(e.event_date))}</li>`).join("")}${lines(d.upcoming).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${!nx.length && !lines(d.upcoming).length ? `<p class="mutd">Nothing scheduled yet.</p>` : ""}`));
  }
  if (on.roadblocks) out.push(slide("Roadblocks", bullets(d.roadblocks ?? FIELDS.find((f) => f[0] === "roadblocks")[2])));
  if (on.questions) out.push(`<section class="slide title"><div class="sh"><h2>Questions?</h2></div><div class="sb"><div class="big">Questions?</div></div><div class="sf"><b>${esc(CONFIG.UNIT_LINE.toUpperCase().replace("AFROTC", "AIR FORCE ROTC"))}</b><i>“${esc(CONFIG.MOTTO.toUpperCase())}”</i></div></section>`);
  return out;
}
