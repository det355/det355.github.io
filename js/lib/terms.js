// Tiger terms: the acronyms and words a new cadet runs into, each with a plain explanation.
// term("OPORD") marks a word so a tap or hover explains it; the Tiger terms page lists them all.
import { esc } from "./util.js";

export const TERMS = {
  AAR: ["After Action Report", "A short write-up after an event: what went well and what to fix next time."],
  "Alt PT": ["Alternate PT", "Working out another way, with staff approval, instead of group PT. It counts as attending."],
  AS: ["Aerospace Studies", "Your class year in the program: AS100 and AS200 are the GMC years, AS300 and AS400 the POC years."],
  Cadre: ["Cadre", "The active-duty officers and NCOs who run the detachment."],
  CONOP: ["Concept of Operations", "A short plan for how an event will run: who, what, when and where."],
  "CW/CC": ["Cadet Wing Commander", "The senior cadet in charge of the cadet wing."],
  Det: ["Detachment", "The AFROTC unit at a university. Ours is Detachment 355."],
  "Flt/CC": ["Flight Commander", "The cadet who leads a flight."],
  Flight: ["Flight", "A small group of cadets who train together. Positions in each flight rotate week to week."],
  GMC: ["General Military Course", "The first two years of AFROTC (AS100 and AS200)."],
  Greenlight: ["Greenlight", "An approval on a tasking. It moves up the chain in order, and each person greenlights it or sends it back with notes."],
  Guidon: ["Guidon", "The flight's flag, carried by the guidon bearer in formation."],
  LLAB: ["Leadership Laboratory", "The weekly hands-on training block: drill, customs and courtesies, and leading other cadets."],
  LOC: ["Letter of Counseling", "A written record of a problem, given when something needs to change."],
  OCPs: ["Operational Camouflage Pattern uniform", "The camouflage uniform. Often the uniform of the day for LLAB."],
  OFC: ["Operations Flight Commander", "The cadre officer who oversees cadet training and discipline."],
  OPORD: ["Operations Order", "The weekly plan. It lists every event with its time, place and uniform. OPORD 14 is the plan for week 14."],
  PFRA: ["Physical Fitness Readiness Assessment", "The fitness test: push-ups, sit-ups or planks, and a run."],
  POAM: ["Plan of Action and Milestones", "A tracker of the taskings under an office, with owners, steps and due dates."],
  POC: ["Professional Officer Course", "The last two years of AFROTC (AS300 and AS400), after field training."],
  PT: ["Physical Training", "Group workouts, usually early in the morning."],
  RFF: ["Request for Forces", "A request for cadets to fill roles at an event. Everyone named accepts their part before it goes up for greenlights."],
  Suspense: ["Suspense", "A deadline: something you have to turn in or finish by a date. Check it off once it's done."],
  Tasking: ["Tasking", "A job assigned to you here. You accept it, do the work, and submit it for greenlights."],
  UOD: ["Uniform of the Day", "What to wear to an event."],
  Unexcused: ["Unexcused absence", "Missing an event without an approved excuse. These count toward the discipline ladder."],
  Wing: ["Cadet wing", "All the cadets in the detachment, organized into flights, with the POC running it from the org chart."],
};

const KEY = Object.fromEntries(Object.keys(TERMS).map((k) => [k.toLowerCase(), k]));
export const termKey = (w) => KEY[String(w).toLowerCase()] || null;

// A word that explains itself. Text defaults to the word; unknown words come back as plain text.
export function term(word, text = word) {
  const k = termKey(word);
  if (!k) return esc(text);
  return `<button type="button" class="term" data-term="${esc(k)}" aria-label="${esc(text)}: ${esc(TERMS[k][0])}">${esc(text)}</button>`;
}

// One popover for the whole page. It lives on <body> so panels and tables never clip it.
let pop = null, owner = null;
function close() { if (pop) { pop.remove(); pop = null; } if (owner) owner.setAttribute("aria-expanded", "false"); owner = null; }
function open(btn) {
  if (owner === btn) return close();
  close();
  const k = btn.dataset.term, [full, what] = TERMS[k] || [];
  if (!full) return;
  owner = btn; btn.setAttribute("aria-expanded", "true");
  pop = document.createElement("div");
  pop.className = "term-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", k);
  pop.innerHTML = `<b>${esc(k)}${full !== k ? ` <span>${esc(full)}</span>` : ""}</b><p>${esc(what)}</p><a href="#/terms">All Tiger terms</a>`;
  document.body.append(pop);
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const below = r.bottom + 8 + h < window.innerHeight;
  pop.style.left = left + "px";
  pop.style.top = (below ? r.bottom + 8 : Math.max(8, r.top - h - 8)) + "px";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".term");
  if (b) { e.preventDefault(); e.stopPropagation(); open(b); return; }
  if (pop && !e.target.closest(".term-pop")) close();
  if (pop && e.target.closest(".term-pop a")) close();
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pop) { const b = owner; close(); b?.focus(); } });
window.addEventListener("hashchange", close);
window.addEventListener("resize", close);
document.addEventListener("scroll", close, { passive: true, capture: true });
