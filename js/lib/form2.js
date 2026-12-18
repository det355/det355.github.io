// Form 2: the Leadership Attribute Assessment (OTS Form 2, as AFROTC modified it). A POC fills one out on a cadet
// at an event on the OPORD, an LLAB mostly. Each officer leadership attribute (OLA) gets +1 (demonstrated at the
// appropriate level), -1 (did not, and the assessor says why) or nothing, which is "not observed" and counts 0.
// An area's total is its +1s minus its -1s, held to -1, 0 or +1. The Form 2 score adds up the five areas, and
// +1 or better passes.
//
// Before an event, its setter (someone cadre picked, or cadre and admins themselves) picks the competencies every
// Form 2 at that event has to score. The rest stay "not observed" unless the assessor saw something.
// The database checks the same rules when a Form 2 is saved (supabase/migrations/20261216000000_form2.sql).

// [code, Airman proficiency, Guardian proficiency], area by area, in the order the form lists them.
export const OLA = [
  ["P", "Professionalism", [
    ["P1", "Perseverance", "Promote Autonomy"],
    ["P2", "Flexibility", "Adapt"],
    ["P3", "Resilience", "Be Resilient"],
    ["P4", "Self Control", "Demonstrate Humility"],
    ["P5", "Change Management", "Manage Change"]]],
  ["C", "Communication", [
    ["C1", "Communication", "Communicate Effectively"],
    ["C2", "Teamwork", "Foster Cooperation"],
    ["C3", "Develops People", "Develop Others"],
    ["C4", "Service Mindset", "Trust in Teammates"],
    ["C5", "Fosters Inclusion", "Advance Inclusion and Equality"]]],
  ["W", "Warfighting", [
    ["W1", "Information Seeking", "Demonstrate Curiosity"],
    ["W2", "Initiative", "Demonstrate Initiative"],
    ["W3", "Analytical Thinking", "Think Analytically"],
    ["W4", "Digital Literacy", "Be Digital Literate"],
    ["W5", "Creative Thinking", "Engage Creatively"]]],
  ["L", "Leadership", [
    ["L1", "Decision Making", "Use Problem Solving Skills"],
    ["L2", "Fosters Innovation", "Embrace Risk"],
    ["L3", "Influence", "Network"],
    ["L4", "Strategic Thinking", "Recognize Opportunities/Champion a Vision"],
    ["L5", "Moral/Physical Courage", ""]]],
  ["M", "Mission Execution", [
    ["M1", "Accountability", "Be Accountable to Others"],
    ["M2", "Resource Management", "Effectively Plan and Organize"],
    ["M3", "Results Focused", "Advocate Boldly"],
    ["M4", "Precision", "Recognize Patterns and Interactions"],
    ["M5", "Hardiness of Spirit", ""]]],
].map(([key, name, items]) => ({ key, name, items: items.map(([code, airman, guardian]) => ({ code, airman, guardian, area: key })) }));

export const ITEMS = OLA.flatMap((g) => g.items);
export const CODES = ITEMS.map((i) => i.code);
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.code, i]));
// Leader of character: P (pass) or F (fail) on each, or left blank.
export const CHARACTER = [["live", "Live Honorably"], ["lift", "Lift Others"], ["elevate", "Elevate Performance"]];
export const PASS = 1; // the lowest Form 2 score that passes

// A competency's mark: 1, -1, or 0 for not observed (anything else counts as not observed).
export const markOf = (marks, code) => { const v = Number((marks || {})[code]); return v === 1 || v === -1 ? v : 0; };
// An area's total: its +1s minus its -1s, held to -1, 0 or +1.
export const areaTotal = (marks, g) => Math.sign(g.items.reduce((s, i) => s + markOf(marks, i.code), 0));
// The OLA competency score: the five area totals added up, -5 to +5.
export const scoreOf = (marks) => OLA.reduce((s, g) => s + areaTotal(marks, g), 0);
export const passes = (score) => score != null && score >= PASS;
// Only the +1s and -1s are kept, in form order; everything else is not observed.
export const cleanMarks = (marks) => Object.fromEntries(CODES.filter((c) => markOf(marks, c)).map((c) => [c, markOf(marks, c)]));
// Comments kept only on competencies that were marked, trimmed.
export const cleanComments = (comments, marks) => Object.fromEntries(CODES.map((c) => [c, String((comments || {})[c] || "").trim()]).filter(([c, t]) => t && markOf(marks, c)));

// What stops a Form 2 from being saved: a required competency left unscored, or a -1 nobody explained.
export function problems(marks, comments, required = [], loc = {}) {
  const out = [];
  const miss = required.filter((c) => ITEM[c] && !markOf(marks, c));
  if (miss.length) out.push(`Score ${listOf(miss)}: required at this event.`);
  const bare = CODES.filter((c) => markOf(marks, c) === -1 && !String((comments || {})[c] || "").trim());
  if (bare.length) out.push(`Say why for the -1 on ${listOf(bare)}.`);
  const unmarked = CHARACTER.filter(([k]) => !["P", "F"].includes((loc || {})[k])).map(([, l]) => l);
  if (unmarked.length) out.push(`Mark Leader of character pass or fail: ${listOf(unmarked)}.`);
  return out;
}
const listOf = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

// "C3 Develops People" and "C3 Develops People - Develop Others".
export const itemName = (code) => (ITEM[code] ? `${code} ${ITEM[code].airman}` : code);
export const fullName = (code) => { const i = ITEM[code]; return i ? `${code} ${i.airman}${i.guardian ? " - " + i.guardian : ""}` : code; };
// Required competencies in form order, unknown codes dropped.
export const sortCodes = (codes) => CODES.filter((c) => (codes || []).includes(c));
