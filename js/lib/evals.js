// How an evaluation reads on a page: one card per evaluation, and a grid of every rating, SOB by SOB.
// The staff profile (views/cadet.js) and a cadet's own record (views/record.js) both use these.
import { esc, fmtDay, fmtDayY, by } from "./util.js";
import { RATING, FOLLOW, overallOf } from "./calc.js";

export const COLOR = { green: "var(--green)", yellow: "#E2A400", red: "var(--red)" };

// SOBs, then traits, in the order Admin sets.
export const sortItems = (items) => [...items].sort(by((i) => (i.kind === "sob" ? "0" : "1") + String(i.sort).padStart(4, "0") + i.code));
// What a chip calls an item: an SOB's number, or the trait's name.
export const shortNames = (items) => Object.fromEntries(items.map((i) => [i.code, i.kind === "sob" ? i.code : i.label]));
// The items these evaluations rated (anything but "not observed"), and how often one was below green.
export const ratedItems = (ev, items) => items.filter((i) => ev.some((e) => e.scores[i.code] && e.scores[i.code] !== "not_observed"));
export const timesBelow = (ev, i) => ev.filter((e) => ["yellow", "red"].includes(e.scores[i.code])).length;

// One evaluation: when, which event, who, the overall color, what was below green and every comment.
// open is extra header HTML, such as the staff profile's link to the form.
export function evalCard(e, items, lab, open = "") {
  const o = overallOf(e, items);
  const flagged = Object.entries(e.scores).filter(([, v]) => v === "yellow" || v === "red");
  return `<article class="fe" style="--c:${o ? COLOR[o] : "var(--line)"}"><header><span class="fe-k">Evaluation</span><span>${esc(fmtDayY(e.eval_date))}${e.event_label ? ` · ${esc(e.event_label)}` : ""} · ${esc(e.evaluator_label || "")}</span>
      <span class="fe-r">${o ? `<span class="chip ${RATING[o].cls}">${RATING[o].label}</span>` : ""}${e.follow_up !== "none" ? ` <span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${esc(e.follow_up)} follow-up</span>` : ""}${open}</span></header>
    ${flagged.length ? `<p class="fe-fl"><b>Below green:</b> ${flagged.map(([k, v]) => `<span class="chip ${RATING[v].cls}">${esc(lab[k] || k)}</span>`).join(" ")}</p>` : ""}
    ${e.did_well ? `<p><b>Did well:</b> ${esc(e.did_well)}</p>` : ""}${e.focus_area ? `<p><b>Focus on:</b> ${esc(e.focus_area)}</p>` : ""}
    ${Object.entries(e.comments || {}).map(([k, v]) => `<p><b>${esc(lab[k] || k)}:</b> ${esc(v)}</p>`).join("")}${e.additional ? `<p class="mut">${esc(e.additional)}</p>` : ""}
    ${e.follow_up !== "none" ? `<p class="mut small">${esc(FOLLOW[e.follow_up])}.</p>` : ""}</article>`;
}

// The given items down the side and one column per evaluation, in the order given. A dot on a rating
// means the evaluator commented on it; a row below green more than once is shaded. counts adds a column
// with how many times each item was below green.
export function ratingGrid(ev, rows, counts = true) {
  const nm = (i) => (i.kind === "sob" ? `<b>${esc(i.code)}</b> ${esc(i.label)}` : `<b>${esc(i.label)}</b>`);
  return `<div class="tablewrap"><table class="t mx"><thead><tr><th>Item</th>${ev.map((e) => `<th class="c" title="${esc(e.event_label || "")}">${esc(fmtDay(e.eval_date))}</th>`).join("")}${counts ? `<th class="num">Below green</th>` : ""}</tr></thead><tbody>
      ${rows.map((i) => { const b = timesBelow(ev, i); return `<tr${b >= 2 ? ' class="rep"' : ""}><td>${nm(i)}</td>${ev.map((e) => { const v = e.scores[i.code], cm = (e.comments || {})[i.code]; return `<td class="c">${v && RATING[v] ? `<span class="chip ${RATING[v].cls}${cm ? " cm" : ""}" title="${esc(RATING[v].label + (cm ? ": " + cm : ""))}">${RATING[v].short}</span>` : ""}</td>`; }).join("")}${counts ? `<td class="num">${b ? `<b class="${b >= 2 ? "neg" : ""}">${b}</b>` : `<span class="mut">0</span>`}</td>` : ""}</tr>`; }).join("")}
      </tbody></table></div>${rows.some((i) => timesBelow(ev, i) >= 2) ? `<p class="mut small" style="margin:8px 0 0">Shaded rows were below green more than once. A dot on a rating means the evaluator left a comment; hover to read it.</p>` : ""}`;
}
