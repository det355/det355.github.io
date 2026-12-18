// Uniform inspection scoresheets, from the detachment's inspection scoresheet.
// Every uniform scores the same way: appearance (D&A) is 80 points split evenly across that uniform's
// items, and two knowledge questions are 10 points each. Both questions wrong, or a total under the
// pass mark (Admin > Settings), is a fail.
import { esc, fs } from "./util.js";

export const DA_POINTS = 80;
export const Q_POINTS = 10;
export const QUESTIONS = 2;

const HAIR = ["Length/dimensions", "Neat/combed", "Shaven/hairstyle"];
export const UNIFORMS = {
  comparative: {
    label: "Comparative dress", short: "Comp dress",
    groups: [
      ["Hair", HAIR],
      ["Shirt", ["Unwrinkled/creases", "Clean/unstained/no lint", "Properly tucked"]],
      ["Trousers", ["Unwrinkled/creases", "Belt/gig line", "Clean/unstained/no lint"]],
      ["Shoes", ["Laces tucked", "Clean/serviceable", "Correct socks/shoes"]],
    ],
  },
  blues: {
    label: "Blues", short: "Blues",
    groups: [
      ["Hair", HAIR],
      ["Cover", ["Placement", "Clean/serviceable"]],
      ["Shirt/blouse", ["Ranks", "Sleeve creases", "Unwrinkled", "Undershirt", "Clean/unstained/no lint", "Accoutrements/misc", "No cables", "Tie/tie tab", "Buttons secured"]],
      ["Trousers", ["Belt/gig line", "Clean/unstained/no lint", "Unwrinkled", "Buttons secured", "No cables"]],
      ["Footwear", ["Shined properly", "Laces tucked/correct", "Clean/serviceable"]],
    ],
  },
  ocp: {
    label: "OCPs", short: "OCPs",
    groups: [
      ["Hair", HAIR],
      ["Utility cap", ["Placement", "Clean/serviceable"]],
      ["Shirt/blouse", ["Ranks", "Gig line", "Unwrinkled", "Nametapes/patches", "Clean/unstained/no lint", "No cables", "Buttons secured"]],
      ["Trousers", ["Belt", "Clean/unstained/no lint", "Unwrinkled", "Buttons secured", "No cables", "Bloused properly"]],
      ["Footwear", ["Laces tucked/correct", "Clean/serviceable"]],
    ],
  },
};
export const UNIFORM_KEYS = Object.keys(UNIFORMS);

// Each discrepancy is stored as "Group: item", so the same item reads the same on every page.
export const itemsOf = (u) => UNIFORMS[u].groups.flatMap(([g, l]) => l.map((i) => `${g}: ${i}`));
export const perItem = (u) => DA_POINTS / itemsOf(u).length;

export function scoreOf(u, marks, missed, passMark) {
  const all = itemsOf(u), bad = (marks || []).filter((m) => all.includes(m)).length;
  const da = DA_POINTS * (1 - bad / all.length), kn = Q_POINTS * (QUESTIONS - missed);
  const score = Math.round((da + kn) * 100) / 100;
  const passed = missed < QUESTIONS && score >= passMark;
  const why = missed >= QUESTIONS ? "Both knowledge questions wrong" : score < passMark ? `Under the ${fs(passMark)} pass mark` : "";
  return { da, kn, score, passed, why, bad };
}

// "Comparative dress" from OPORD uniform text like "OCPs", "Blues (service dress)" or "Comp dress".
export function uniformFromText(t) {
  const s = String(t || "").toLowerCase();
  if (/blue|service dress|sd\b/.test(s)) return "blues";
  if (/ocp|utility|abu/.test(s)) return "ocp";
  if (/comp|civilian|business/.test(s)) return "comparative";
  return null;
}

export const resultPill = (i) => `<span class="pill ${i.passed ? "good" : "bad"}" title="${esc(i.passed ? "Pass" : "Fail")}">${i.passed ? "Pass" : "Fail"} ${fs(+i.score)}</span>`;
export const uniformName = (u) => (UNIFORMS[u] ? UNIFORMS[u].label : u);
// The item part of "Group: item", with the group only where the item alone would be unclear.
export const markShort = (m) => { const [g, i] = String(m).split(": "); return i && /^(Clean|Unwrinkled|Buttons|No cables|Placement)/.test(i) ? `${g}: ${i}` : i || m; };
export const marksText = (i) => ((i.marks || []).length ? i.marks.map(markShort).join(", ") : "No discrepancies") + (i.missed ? ` · ${i.missed} knowledge ${i.missed === 1 ? "question" : "questions"} wrong` : "");
