// Staff meeting: the report's sections, and the page state kept between visits. The one home for that state:
// other modules read the live bindings and change them through the setters.

export const SECTIONS = [
  ["overview", "Overview"], ["opord", "OPORD"], ["attendance", "Attendance"], ["discipline", "Discipline"],
  ["inspections", "Inspections"], ["evals", "Evaluations"], ["pfra", "PFRA"], ["debrief", "Ops debrief"], ["aar", "AARs"],
  ["upcoming", "Upcoming week"], ["roadblocks", "Roadblocks"], ["other", "Other business"], ["questions", "Questions"],
];
export const TITLE = Object.fromEntries(SECTIONS);
export const EDITABLE = ["overview", "debrief", "aar", "upcoming", "roadblocks", "other"];
export const ROADBLOCKS = "A1\nA2\nA3\nA4/7\nA5/8\nA9\nWing Staff";
export const DEBRIEF = [["strengths", "Strengths"], ["weaknesses", "Weaknesses"], ["lessons", "Lessons learned / action items"], ["highlights", "Highlights: issues and honorable mentions"], ["sob", "GMC SOB evaluation"], ["wellness", "Wellness"], ["notes", "Further notes"]];

// Kept between visits to the page.
export let ws = null, at = "overview", evMode = "week", attTab = "ladder", choosing = false;
export const logged = []; // observations added during this meeting
export const setWs = (v) => (ws = v);
export const setAt = (v) => (at = v);
export const setEvMode = (v) => (evMode = v);
export const setAttTab = (v) => (attTab = v);
export const setChoosing = (v) => (choosing = v);

// A week's saved report as the page edits it: a deep copy, with the lists and roadblocks filled in.
export function prepReport(data) {
  const D = JSON.parse(JSON.stringify(data || {}));
  if (!D.aars && D.aar) D.aars = [{ title: "AAR", body: D.aar }];
  D.aars ||= []; D.other ||= []; D.skip ||= [];
  if (D.roadblocks == null) D.roadblocks = ROADBLOCKS;
  return D;
}
