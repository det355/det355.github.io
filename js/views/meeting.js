import { sb, S, need, stale, T, cadetsAll, ok, inDet, defaultDet, settingsFor, multiDet, detName, canSeeSensitive } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, by, groupBy, pct, fs, AS_LEVELS, debounce } from "../lib/util.js";
import { CONFIG } from "../config.js";
import { attKey, ATT, latestColors, pfaSummary, eventApplies } from "../lib/calc.js";
import { ladderData } from "./attendance.js";
import { opordOf } from "./dashboard.js";
import { buildDeck } from "../lib/pptx.js";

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

let ws = null, latestToDate = false, presenting = -1;
const FIELDS = [
  ["title", "Title (leave blank to use the OPORD numbers from the master schedule)", "OPORD 8 DEBRIEF & OPORD 9 WING STAFF"],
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
  await need("cadets", "events", "attendance", "evaluations", "eval_items", "discipline", "pfa_tests", "pfa_results", "weekly_reports", "det_settings", "schedule_items");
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
        <button class="btn" id="print">Print / PDF</button><button class="btn" id="pptx">Download PowerPoint</button><button class="btn primary" id="present">Present</button></div>
      <div class="split" style="grid-template-columns:minmax(0,360px) minmax(0,1fr)"><div class="panel no-print"><h2>Talking points</h2><p class="mut small" id="saved">${rep().updated_at ? "Saved" : ""}</p>
        ${FIELDS.map(([k, l, ph]) => `<label class="f" style="margin-bottom:12px">${l}${k === "title" ? `<input type="text" data-k="${k}" value="${esc(d[k] || "")}" placeholder="${esc(ph)}">` : `<textarea data-k="${k}" placeholder="${esc(ph)}">${esc(d[k] ?? (k === "roadblocks" ? ph : ""))}</textarea>`}</label>`).join("")}
        <h3 style="margin-top:16px">Slides</h3>${SLIDES.map(([k, l]) => `<label class="check" style="display:flex;margin:4px 0"><input type="checkbox" data-on="${k}"${on[k] ? " checked" : ""}> ${l}</label>`).join("")}</div>
        <div class="deck" id="deck">${specs(d, det).map(toHtml).join("")}</div></div>`;
    el.querySelector("#wk").onchange = (e) => { ws = weekStart(e.target.value || today()); draw(); };
    el.querySelector("#prev").onclick = () => { ws = addDays(ws, -7); draw(); };
    el.querySelector("#next").onclick = () => { ws = addDays(ws, 7); draw(); };
    el.querySelector("#ltd").onchange = (e) => { latestToDate = e.target.checked; redeck(); };
    el.querySelector("#print").onclick = () => window.print();
    el.querySelector("#present").onclick = () => present(0);
    el.querySelector("#pptx").onclick = async (e) => {
      const b = e.currentTarget, sp = specs(current(), det);
      if (!sp.length) return toast("Turn on at least one slide first.", "err");
      b.disabled = true; b.textContent = "Building…";
      try {
        const deck = buildDeck(await loadPptx(), sp, { unit: footUnit(), motto: CONFIG.MOTTO.toUpperCase(), title: `Staff meeting, week of ${fmtDayY(ws)}` });
        await deck.writeFile({ fileName: `Staff meeting ${ws}.pptx` });
        toast("PowerPoint downloaded");
      } catch (err) { toast(err.message || String(err), "err"); }
      finally { b.disabled = false; b.textContent = "Download PowerPoint"; }
    };
    el.querySelectorAll("[data-on]").forEach((c) => (c.onchange = () => { on[c.dataset.on] = c.checked; redeck(); }));
    el.querySelectorAll("[data-k]").forEach((i) => (i.oninput = () => {
      const data = { ...rep().data };
      el.querySelectorAll("[data-k]").forEach((x) => (data[x.dataset.k] = x.value));
      el.querySelector("#saved").textContent = "Saving…";
      saveRep(data);
      redeck(data);
    }));
  };
  // What's typed right now (saves are debounced, so the stored report can lag a keystroke behind).
  const current = () => { const data = { ...rep().data }; el.querySelectorAll("[data-k]").forEach((x) => (data[x.dataset.k] = x.value)); return data; };
  const redeck = (data) => { el.querySelector("#deck").innerHTML = specs(data || current(), det).map(toHtml).join(""); };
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
const footUnit = () => CONFIG.UNIT_LINE.toUpperCase().replace("AFROTC", "AIR FORCE ROTC");
const cdt = (c) => "C/" + c.last_name;

// Slide content as plain data. toHtml draws it on the page; buildDeck (lib/pptx.js) turns the same specs into PowerPoint.
function specs(d, det) {
  const we = addDays(ws, 6), out = [];
  const cad = cadetsAll().filter((c) => c.detachment_id === det);
  const C = Object.fromEntries(cad.map((c) => [c.id, c]));
  const s = settingsFor(det);
  const evs = T("events").filter((e) => e.detachment_id === det);
  // From the master schedule: this week's OPORD and next week's.
  const sch = T("schedule_items").filter((x) => x.detachment_id === det && x.event_date);
  const opNow = opordOf(sch.filter((x) => x.event_date >= ws && x.event_date <= we)), opNext = opordOf(sch.filter((x) => x.event_date > we && x.event_date <= addDays(we, 7)));
  const autoTitle = opNow != null ? `OPORD ${opNow} DEBRIEF & OPORD ${opNext ?? opNow + 1} WING STAFF` : "Ops Debrief & Wing Staff";
  if (on.title) out.push({ k: "title", title: CONFIG.SITE_NAME, big: d.title || autoTitle, sub: `${fmtDayY(ws)} to ${fmtDayY(we)}` });
  if (on.ladder) {
    const rows = ladderData(we, det);
    const col = (key, ladder) => {
      const max = Math.max(...ladder.map((r) => r.n));
      return [...ladder].sort((a, b) => b.n - a.n).map((r) => ({
        label: `${r.n}${r.n === max ? "+" : ""} (${r.action}): `,
        names: rows.filter((x) => (r.n === max ? x[key] >= r.n : x[key] === r.n)).map((x) => ({ t: cdt(x.c), hi: !!x[key + "New"] })),
      }));
    };
    out.push({ k: "ladder", title: "Attendance Tracking", heads: ["Unexcused PT Absences", "Unexcused LLAB Absences"], cols: [col("pt", s.ladder_pt), col("llab", s.ladder_llab)], note: `Counts through ${fmtDay(we)}. Highlighted: new this week.` });
  }
  if (on.week) {
    const A = attKey(T("attendance"));
    const rows = evs.filter((e) => e.event_date >= ws && e.event_date <= we).sort(by((e) => e.event_date)).map((e) => {
      const cs = cad.filter((c) => c.status === "active" && eventApplies(e, c));
      const att = cs.filter((c) => ["present", "late", "alt_pt", "made_up"].includes((A[e.id + "|" + c.id] || {}).status)).length;
      const unx = cs.filter((c) => (A[e.id + "|" + c.id] || {}).status === "unexcused");
      return [e.name, fmtDay(e.event_date), att + unx.length ? pct(att / (att + unx.length)) : "", unx.map(cdt).join(", ")];
    });
    out.push({ k: "table", title: "This Week's Attendance", head: ["Event", "Date", "Attended", "Unexcused"], rows, empty: "No events entered for this week." });
  }
  if (on.disc) {
    const rows = T("discipline").filter((x) => C[x.cadet_id] && x.incident_date >= ws && x.incident_date <= we).sort(by((x) => x.incident_date)).map((x) => [x.opord || "", cdt(C[x.cadet_id]), x.reason || "", x.action || ""]);
    out.push({ k: "table", title: "Discipline Tracking", head: ["OPORD #", "Cadet", "Reason", "Action"], rows, empty: "No new entries this week." });
  }
  if (on.evals) {
    const col = latestColors(T("evaluations").filter((e) => C[e.cadet_id] && canSeeSensitive(C[e.cadet_id])), T("eval_items"), latestToDate ? { to: we } : { from: ws, to: we });
    const boxes = AS_LEVELS.filter((a) => cad.some((c) => c.as_level === a && col[c.id])).map((a) => {
      const g = groupBy(cad.filter((c) => c.as_level === a && col[c.id]), (c) => col[c.id].color);
      return { h: a + "s", groups: [["green", "Green"], ["yellow", "Yellow"], ["red", "Red"]].filter(([k]) => g[k]).map(([k, label]) => ({ c: k, label, names: g[k].sort(by((c) => c.last_name)).map((c) => cdt(c) + (col[c.id].ev.follow_up !== "none" ? "*" : "")) })) };
    });
    out.push({ k: "evals", title: "Evaluations", boxes, note: boxes.length ? `* follow-up recommended. ${latestToDate ? "Latest evaluation to date." : "Evaluations dated this week."}` : "", empty: `No evaluations ${latestToDate ? "yet" : "this week"}.` });
  }
  if (on.pfra) {
    const tests = T("pfa_tests").filter((t) => t.detachment_id === det && (!t.test_date || t.test_date <= we));
    const act = cad.filter((c) => c.status === "active");
    const P = pfaSummary(act, tests, T("pfa_results"));
    const L = (c) => P.by[c.id].latest;
    const sc = act.filter((c) => L(c) != null);
    const below = act.filter((c) => L(c) == null || L(c) < s.pfa_pass).sort(by((c) => c.last_name));
    const top = sc.filter((c) => L(c) >= s.pfa_top).sort(by((c) => -L(c)));
    const avg = sc.length ? sc.reduce((a, c) => a + L(c), 0) / sc.length : null;
    out.push({ k: "pfra", title: "PFRA", kpis: [[avg == null ? "n/a" : fs(avg), "Average latest score"], [sc.length, "With a complete score"], [below.length, `Below ${fs(s.pfa_pass)} or none`], [top.length, `${fs(s.pfa_top)} or above`]],
      cols: [{ h: `Below ${fs(s.pfa_pass)} or no score`, text: below.map((c) => cdt(c) + (L(c) != null ? ` (${fs(L(c))})` : "")).join(", ") || "None" }, { h: `${fs(s.pfa_top)} or above`, text: top.map((c) => `${cdt(c)} (${fs(L(c))})`).join(", ") || "None" }] });
  }
  if (on.debrief) out.push({ k: "cols", title: "Ops Debrief", cols: [[{ h: "Strengths", items: lines(d.strengths) }, { h: "Lessons Learned / Action Items", items: lines(d.lessons) }], [{ h: "Weaknesses", items: lines(d.weaknesses) }, ...(lines(d.highlights).length ? [{ h: "Highlights", items: lines(d.highlights) }] : [])]] });
  if (on.aar) out.push({ k: "bullets", title: "AAR", items: lines(d.aar), empty: "Nothing entered." });
  if (on.upcoming) {
    const nx = evs.filter((e) => e.event_date > we && e.event_date <= addDays(we, 7)).sort(by((e) => e.event_date));
    // Attendance events plus master schedule lines for next week, without listing the same thing twice.
    const key = (n, dt) => n.toLowerCase().replace(/[^a-z0-9]+/g, "") + dt;
    const have = new Set(nx.map((e) => key(e.name, e.event_date)));
    const extra = sch.filter((x) => x.name && x.event_date > we && x.event_date <= addDays(we, 7) && !have.has(key(x.name, x.event_date)));
    const up = [...nx.map((e) => ({ t: e.name, dt: e.event_date })), ...extra.map((x) => ({ t: x.name, dt: x.event_date }))].sort((a, b) => a.dt.localeCompare(b.dt));
    out.push({ k: "bullets", title: opNext != null ? `Upcoming Week · OPORD ${opNext}` : "Upcoming Week", items: [...up.map((x) => `${x.t} · ${fmtDay(x.dt)}`), ...lines(d.upcoming)], empty: "Nothing scheduled yet." });
  }
  if (on.roadblocks) out.push({ k: "bullets", title: "Roadblocks", items: lines(d.roadblocks ?? FIELDS.find((f) => f[0] === "roadblocks")[2]), empty: "Nothing entered." });
  if (on.questions) out.push({ k: "end", title: "Questions?" });
  return out;
}

const ul = (items, empty) => (items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="mutd">${esc(empty || "Nothing entered.")}</p>`);
const small = (t, size = ".8em") => (t ? `<p class="mutd" style="margin:.4em 0 0;font-size:${size}">${esc(t)}</p>` : "");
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
  if (p.k === "cols") return frame(p.title, `<div class="two">${p.cols.map((col) => `<div>${col.map((sec) => `<b>${esc(sec.h)}</b>${ul(sec.items)}`).join("")}</div>`).join("")}</div>`);
  return frame(p.title, ul(p.items, p.empty));
}
