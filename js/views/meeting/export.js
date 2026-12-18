// Staff meeting: slides for PowerPoint and print, the same sections as plain data (lib/pptx.js draws them).
import { T, canSeeSensitive } from "../../lib/data.js";
import { esc, toast, fmtDay, fmtDayY, by, groupBy, pct, fs, AS_LEVELS } from "../../lib/util.js";
import { CONFIG } from "../../config.js";
import { latestColors, pfaSummary } from "../../lib/calc.js";
import { buildDeck } from "../../lib/pptx.js";
import { markShort } from "../../lib/inspect.js";
import { DEBRIEF, ws, evMode } from "./report-state.js";
import { lines, footUnit, cdt, f2Label } from "./helpers.js";
import { autoTitle, evalWindow, sensEvals, inspData, lad, pfraTests, weekLines, f2Data, f2Short } from "./week.js";
import { scoreText } from "../../lib/form2ui.js";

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

// More > Print slides: draw them into the print-only deck, then open the print dialog.
export function printSlides(root, X, D) { root.querySelector("#printDeck").innerHTML = specs(X, D).map(toHtml).join(""); setTimeout(() => window.print(), 50); }

// More > Download PowerPoint. report() gives the week's [X, D] once the library has loaded.
export async function downloadPptx(report) {
  toast("Building the PowerPoint…");
  try {
    const deck = buildDeck(await loadPptx(), specs(...report()), { unit: footUnit(), motto: CONFIG.MOTTO.toUpperCase(), title: `Staff meeting, week of ${fmtDayY(ws)}` });
    await deck.writeFile({ fileName: `Staff meeting ${ws}.pptx` });
    toast("PowerPoint downloaded.");
  } catch (err) { toast(err.message || String(err), "err"); }
}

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
    const F = f2Data(X);
    if (F.pool.length) out.push({ k: "pfra", title: F.week && F.events.length ? `Form 2s: ${F.events.join(", ")}` : "Form 2s",
      kpis: [[F.pool.length, F.week ? "Filed this week" : "Cadets with a Form 2"], [pct((F.pool.length - F.fails.length) / F.pool.length), "Passed"], [F.fails.length, "Failed"], [f2Short(F.avg), "Average score"]],
      cols: [{ h: "Failed", text: F.fails.map((f) => `${cdt(C[f.cadet_id])} (${scoreText(f.score)})`).join(", ") || "None" }, { h: "Most often −1", text: F.top.map(([k, n]) => `${f2Label(k)} (${n})`).join(", ") || "None" }] });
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
