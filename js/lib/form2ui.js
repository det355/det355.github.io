// How a Form 2 reads on a page: its score, a card with what was marked and why, and a grid of competencies
// across Form 2s. The staff profile, My record, Evaluations and the Form 2 pages all use these.
import { esc, fmtDay, fmtDayY, by } from "./util.js";
import { ITEM, CODES, CHARACTER, markOf, passes, itemName, sortCodes } from "./form2.js";
import { tipButton, addTips } from "./tip.js";

// The "i" beside a competency: what it looks like at the Basic level, from the Form 2 Criteria sheet, with its kind
// (Self, Others, Ideas, Teams or Warrior Ethos) and the Airman and Guardian competencies it comes from.
export const infoBtn = (code) => (ITEM[code] ? tipButton("f2", code, `What ${code} ${ITEM[code].airman} looks like`) : "");
addTips("f2", (code) => {
  const i = ITEM[code];
  if (!i) return "";
  const src = i.guardians.length ? `Airman ${i.ref} · Guardian: ${i.guardians.map(([n, r]) => `${n} ${r}`).join(", ")}` : i.ref;
  return `<div class="tip-h"><b>${esc(code)} ${esc(i.airman)}</b><span class="tip-k k-${i.kind.split(" ")[0].toLowerCase()}">${esc(i.kind)}</span></div>
    <ul>${i.look.split(/;\s*/).filter(Boolean).map((t) => `<li>${esc(t.charAt(0).toUpperCase() + t.slice(1).replace(/[^.]$/, "$&."))}</li>`).join("")}</ul>
    <p class="tip-s">Basic level · ${esc(src)}</p>`;
});

// +2, 0, −1 (a real minus sign, as on the rest of the site)
export const scoreText = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + -n : "0");
export const markText = (m) => (m > 0 ? "+1" : m < 0 ? "−1" : "N/O");
export const scorePill = (f) => `<span class="pill ${passes(f.score) ? "good" : "bad"}" title="Form 2 score: ${passes(f.score) ? "pass" : "fail"} (+1 or better passes)">${scoreText(f.score)} ${passes(f.score) ? "Pass" : "Fail"}</span>`;
// The competencies a Form 2 marked, -1s first, each with its comment.
export const markedCodes = (f) => [...CODES.filter((c) => markOf(f.marks, c) === -1), ...CODES.filter((c) => markOf(f.marks, c) === 1)];
const markChip = (f, c) => { const m = markOf(f.marks, c); return `<span class="chip ${m > 0 ? "r-g" : m < 0 ? "r-r" : "r-n"}" title="${esc(ITEM[c] ? ITEM[c].airman : c)}">${esc(c)} ${markText(m)}</span>`; };
export const byDate = (a, b) => (a.assess_date + a.created_at).localeCompare(b.assess_date + b.created_at);

// One Form 2 as a card: when, which event, who, the score, the required competencies, every comment.
// open is extra header HTML, such as a link to the form.
export function form2Card(f, open = "") {
  const req = sortCodes(f.required), cm = f.comments || {}, loc = f.loc || {};
  const lines = markedCodes(f).filter((c) => cm[c]);
  const fails = CHARACTER.filter(([k]) => loc[k] === "F").map(([, l]) => l);
  return `<article class="fe" style="--c:${passes(f.score) ? "var(--green)" : "var(--red)"}"><header><span class="fe-k">Form 2</span><span>${esc(fmtDayY(f.assess_date))} · ${esc(f.event_label)} · ${esc(f.assessor_label)}</span>
      <span class="fe-r">${scorePill(f)}${open}</span></header>
    ${req.length ? `<p class="fe-fl"><b>Required:</b> ${req.map((c) => markChip(f, c)).join(" ")}</p>` : ""}
    ${markedCodes(f).some((c) => !req.includes(c)) ? `<p class="fe-fl"><b>${req.length ? "Also marked" : "Marked"}:</b> ${markedCodes(f).filter((c) => !req.includes(c)).map((c) => markChip(f, c)).join(" ")}</p>` : ""}
    ${lines.map((c) => `<p><b>${esc(itemName(c))} (${markText(markOf(f.marks, c))}):</b> ${esc(cm[c])}</p>`).join("")}
    ${f.execution ? `<p>${esc(f.execution)}</p>` : ""}${fails.length ? `<p class="neg small"><b>Leader of character, F:</b> ${esc(fails.join(", "))}</p>` : ""}</article>`;
}

// Competencies down the side (only ones these Form 2s marked) and one column per Form 2, oldest first.
// A dot means the assessor commented; a row with two or more -1s is shaded.
export function markGrid(list) {
  const rows = CODES.filter((c) => list.some((f) => markOf(f.marks, c)));
  if (!rows.length) return `<p class="mut small" style="margin:0">Nothing marked yet: every competency was not observed.</p>`;
  const neg = (c) => list.filter((f) => markOf(f.marks, c) === -1).length;
  return `<div class="tablewrap"><table class="t mx"><thead><tr><th>Competency</th>${list.map((f) => `<th class="c" title="${esc(f.event_label)}">${esc(fmtDay(f.assess_date))}</th>`).join("")}<th class="num">−1s</th></tr></thead><tbody>
    ${rows.map((c) => `<tr${neg(c) >= 2 ? ' class="rep"' : ""}><td><b>${esc(c)}</b> ${esc(ITEM[c].airman)}</td>${list.map((f) => { const m = markOf(f.marks, c), t = (f.comments || {})[c]; return `<td class="c">${m ? `<span class="chip ${m > 0 ? "r-g" : "r-r"}${t ? " cm" : ""}" title="${esc(markText(m) + (t ? ": " + t : ""))}">${markText(m)}</span>` : ""}</td>`; }).join("")}<td class="num">${neg(c) ? `<b class="${neg(c) >= 2 ? "neg" : ""}">${neg(c)}</b>` : `<span class="mut">0</span>`}</td></tr>`).join("")}
    </tbody></table></div>`;
}

// The newest Form 2 per cadet, from a list.
export const latestBy = (list) => { const o = {}; [...list].sort(byDate).forEach((f) => (o[f.cadet_id] = f)); return o; };
export const sortByDate = (list) => [...list].sort(byDate);
export const byScore = by((f) => f.score);
