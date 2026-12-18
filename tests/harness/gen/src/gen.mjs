// Builds the Tiger HQ demo data (the same made-up cadets and records as the README screenshots)
// and writes two SQL scripts for the Supabase SQL Editor:
//   1-swap-in-demo.sql      back up the real records, clear them, load the demo
//   2-restore-real-data.sql remove the demo, put the real records back
//   3-inspections-update-and-demo.sql  the inspections update, plus demo inspections for a demo that's already loaded
//   4-jobs-update-and-demo.sql  the Jobs update (org chart, taskings, RFFs), plus a demo org chart and taskings
// Usage: node gen.mjs <output dir> <tiger-hq folder>
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID as uid } from "node:crypto";
import { pathToFileURL } from "node:url";

const OUT = process.argv[2], PROJ = process.argv[3];
if (!OUT || !PROJ) throw new Error("Usage: node gen.mjs <output dir> <tiger-hq folder>");
const { itemsOf, scoreOf } = await import(pathToFileURL(`${PROJ}/js/lib/inspect.js`).href);
// The inspections update, without its closing status query, so the swap works on a database that hasn't had it yet.
const INSP_SQL = readFileSync(`${PROJ}/supabase/migrations/20261210000000_inspections.sql`, "utf8").replace(/\nselect 'inspections ready'[^\n]*\n?$/, "\n").trim();
// The Jobs update (org chart, taskings), the same way.
const JOBS_SQL = readFileSync(`${PROJ}/supabase/migrations/20261211000000_jobs.sql`, "utf8").replace(/\nselect 'jobs ready'[\s\S]*$/, "\n").trim();
if (/jobs ready/.test(JOBS_SQL)) throw new Error("The jobs update's status query wasn't cut off.");
const { parseOutline } = await import(pathToFileURL(`${PROJ}/js/lib/orgtext.js`).href);
const { CONFIG } = await import(pathToFileURL(`${PROJ}/js/config.js`).href);
const { jobsDemo } = await import(new URL("./jobs-demo.mjs", import.meta.url).href);
mkdirSync(OUT, { recursive: true });

// ---------- same generator as the screenshot run (seed 355), so the demo matches the README ----------
let seed = 355;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const iso = (d) => d.toISOString().slice(0, 10);
const add = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const TODAY = "2026-12-08";

const LAST = ["Abbott", "Alvarez", "Bennett", "Brooks", "Calloway", "Castillo", "Dalton", "Delgado", "Ellison", "Espinoza", "Fletcher", "Fontaine", "Garrison", "Guerrero", "Hale", "Holloway", "Ibarra", "Jensen", "Kessler", "Kimura", "Lawson", "Lindqvist", "Maddox", "Marlowe", "Nakamura", "Navarro", "Okafor", "Pemberton", "Quinlan", "Ramsey", "Rocha", "Sato", "Sheridan", "Tran", "Underwood", "Valdez", "Vance", "Whitaker", "Winslow", "Yates", "Zamora", "Archer", "Beckett", "Dunbar", "Ferris", "Grant", "Hollis", "Mercer", "Prescott", "Rourke"];
const FIRST = ["Alex", "Jordan", "Taylor", "Morgan", "Casey", "Avery", "Quinn", "Parker", "Reese", "Rowan", "Hayden", "Emerson", "Sawyer", "Drew", "Jamie", "Cameron", "Skyler", "Kai", "Dakota", "Finley", "Harper", "Elliot", "Micah", "Noel", "Sasha", "Blake", "Robin", "Marley", "Shay", "Tatum", "Remy", "Lane", "Ari", "Jules", "Kendall", "Sage", "Wren"];
const schools = ["BC", "BSU", "BU", "Brandeis", "Emmanuel", "NEU", "Simmons", "UMB", "WIT"];
const flights = ["Alpha", "Bravo", "Charlie", "Delta"];
const squads = ["Ninja", "Viper"];
const dirs = ["A1", "A2", "A3", "A4/7", "A5/8", "A9"];
const POSITIONS = [["Flt/PTL", 2], ["Flt/CC", 1], ["Flt/CD", 1], ["AO", 1], ["Guidon Bearer", 1], ["ACCO", 1], ["DACCO", 1], ["Lead STANDO", 1], ["STANDO", 3], ["CHANT-O", 1]];
const ITEMS = [["4.1", "sob"], ["4.2", "sob"], ["4.3", "sob"], ["4.4", "sob"], ["6.1", "sob"], ["6.2", "sob"], ["6.3", "sob"], ["7.1", "sob"], ["7.2", "sob"], ["7.3", "sob"], ["7.4", "sob"], ["7.5", "sob"], ["7.6", "sob"], ["7.7", "sob"], ["Leadership", "trait"], ["Followership", "trait"], ["Military Bearing", "trait"]].map(([code, kind]) => ({ code, kind }));
// The semester calendar (event names and dates only, no cadet data).
const CAL = [["LLAB 1", "LLAB", "2026-09-09"], ["PT 1.2", "PT", "2026-09-11"], ["PT 2.1 (DPFRA)", "PT", "2026-09-15"], ["LLAB 2", "LLAB", "2026-09-16"], ["PT 2.2 (Curtis Cup)", "PT", "2026-09-18"], ["PT 3.1", "PT", "2026-09-22"], ["LLAB 3", "LLAB", "2026-09-23"], ["PT 3.2", "PT", "2026-09-25"], ["PT 4.1", "PT", "2026-09-29"], ["LLAB 4", "LLAB", "2026-09-30"], ["PT 4.2", "PT", "2026-10-02"], ["PT 5.1", "PT", "2026-10-06"], ["LLAB 5", "LLAB", "2026-10-07"], ["PT 5.2", "PT", "2026-10-09"], ["PT 6.1", "PT", "2026-10-13"], ["LLAB 6 (FLX)", "LLAB", "2026-10-17"], ["PT 7.1", "PT", "2026-10-18"], ["LLAB 7", "LLAB", "2026-10-20"], ["PT 7.2", "PT", "2026-10-23"], ["PT 8.1", "PT", "2026-10-27"], ["LLAB 8", "LLAB", "2026-10-28"], ["PT 8.2", "PT", "2026-10-30"], ["PT 9.1", "PT", "2026-11-03"], ["LLAB 9", "LLAB", "2026-11-04"], ["PT 9.2", "PT", "2026-11-06"], ["PT 10.1", "PT", "2026-11-10"], ["Veterans Day", "Other", "2026-11-11"], ["PFRA", "PT", "2026-11-17"], ["LLAB 11", "LLAB", "2026-11-18"], ["PT 11.2", "PT", "2026-11-20"], ["PT 13.1", "PT", "2026-12-01"], ["CDI", "Other", "2026-12-04"]];
const TESTS = [["15 Sep", "2026-09-15", false], ["DPFA 7.1", "2026-10-20", false], ["PFRA", "2026-11-17", true]].map(([name, test_date, official]) => ({ id: uid(), name, test_date, official }));

// ---- people
const plan = [["AS100", 10], ["AS200", 10], ["AS250", 8], ["AS300", 9], ["AS400", 9]];
const cadets = []; let li = 0;
for (const [as, n] of plan) for (let i = 0; i < n; i++) {
  const poc = as === "AS300" || as === "AS400";
  cadets.push({ id: uid(), last_name: LAST[li++ % LAST.length], first_name: FIRST[(li * 7) % FIRST.length], as_level: as, tier: poc ? "POC" : "GMC", school: pick(schools),
    flight: poc && i < 4 ? flights[i % flights.length] : poc ? null : flights[li % flights.length], squadron: pick(squads), directorate: poc ? dirs[i % dirs.length] : null, status: "active", away_reason: null,
    q: Math.min(1, Math.max(0, 0.45 + rnd() * 0.6 - (li % 9 === 0 ? 0.35 : 0))) });
}
cadets.push({ ...cadets[3], id: uid(), last_name: LAST[li++ % LAST.length], first_name: "Robin", status: "inactive", away_reason: "Study abroad" });
const gmc = cadets.filter((c) => c.tier === "GMC" && c.status === "active"), poc = cadets.filter((c) => c.tier === "POC");
// ---- accounts: one per cadet (as in the screenshot run), two cadre and one waiting for approval.
// Your test accounts stand in for C/${gmc[4]} (GMC) and C/${poc[0]} (POC). Refs: 'gmc' / 'poc' / 'admin' or a demo account id.
const people = [], acct = new Map();
const prof = (display_name, username, role, extra = {}) => { const p = { id: uid(), username, display_name, role, staff_group: null, cadet_id: null, ...extra }; people.push(p); return p; };
const rivera = prof("Capt Rivera", "rivera", "cadre", { staff_group: "Cadre" }), moreno = prof("TSgt Moreno", "moreno", "cadre", { staff_group: "Cadre" });
poc.forEach((c, i) => acct.set(c.id, i === 0 ? "poc" : prof(`C/${c.last_name}`, c.last_name.toLowerCase(), "poc", { cadet_id: c.id, staff_group: i % 2 ? "A2/A5" : "A3/A1" }).id));
cadets.filter((c) => c.tier === "GMC").forEach((c) => acct.set(c.id, c === gmc[4] ? "gmc" : prof(`C/${c.last_name}`, c.last_name.toLowerCase() + "." + c.first_name[0].toLowerCase(), "gmc", { cadet_id: c.id }).id));
prof("New Cadet", "newcadet", "pending");
const byLabel = new Map([["Capt Rivera", rivera.id], ["TSgt Moreno", moreno.id], ...poc.map((c) => [`C/${c.last_name}`, acct.get(c.id)]), ...gmc.map((c) => [`C/${c.last_name}`, acct.get(c.id)])]);
const fakeGmc = gmc.filter((c) => c !== gmc[4]).map((c) => acct.get(c.id)), fakePoc = poc.slice(1).map((c) => acct.get(c.id));
const pocLabel = (i) => ({ label: `C/${poc[i].last_name}`, group: i % 2 ? "A2/A5" : "A3/A1" });

// ---- events
const events = CAL.map(([name, kind, event_date]) => ({ id: uid(), name, kind, event_date, counts: true }));
const ws = "2026-12-07", prev = add(ws, -7);
const mk = (name, kind, date, counts = true) => { const e = { id: uid(), name, kind, event_date: date, counts }; events.push(e); return e; };
const ev141 = mk("PT 14.1", "PT", add(ws, 1)), ev14 = mk("LLAB 14", "LLAB", add(ws, 2)), ev142 = mk("PT 14.2", "PT", add(ws, 4));
const evDrill = mk("Extra Drill", "Other", add(ws, 3), false);

// ---- attendance
const attendance = [];
const past = events.filter((e) => e.event_date < TODAY).sort((a, b) => a.event_date.localeCompare(b.event_date));
const untaken = past[past.length - 1];
past.forEach((e) => {
  if (e === untaken || !e.counts) return;
  cadets.filter((c) => c.status === "active").forEach((c) => {
    const r = rnd(), weak = c.q < 0.45;
    const s = r < (weak ? 0.06 : 0.012) ? "unexcused" : r < 0.05 ? "excused" : r < 0.07 ? "late" : r < 0.075 ? "pending" : "present";
    attendance.push({ e, c, status: s, note: s === "excused" ? pick(["Class conflict", "Medical", "Approved by cadre", "Exam"]) : s === "late" ? pick(["5 min late", "Train delay"]) : null });
  });
});

// The screenshot run drew one PFRA number per cadet here (it had no tests yet); keep the sequence.
cadets.forEach(() => rnd());

// ---- evaluations
const llabs = events.filter((e) => e.kind === "LLAB" && e.event_date < TODAY);
const evaluators = poc.slice(0, 6).map((c) => `C/${c.last_name}`);
const DID = ["Took charge of the element and kept it moving", "Clear, confident commands", "Knew the knowledge cold", "Helped the AS100s with facing movements", "Strong bearing in formation", "Prepared and early"];
const FOCUS = ["Project your voice on commands", "Review column movements", "Work on rendering greetings and salutes", "Own the planning timeline", "Slow down and check the details", "Uniform wear: gig line and shine"];
const COMM = ["Hesitated on the command of execution", "Lost cadence twice", "Needed prompting on the sequence", "Good effort, not quite to standard yet", "Unsure of the movement; review the drill guide"];
const evaluations = [];
gmc.forEach((c, i) => {
  const n = c.as_level === "AS100" ? 1 + (i % 2) : 2 + (i % 2);
  const dates = [...llabs].sort(() => rnd() - 0.5).slice(0, n).sort((a, b) => a.event_date.localeCompare(b.event_date));
  if (i % 3 === 0) dates.push(events.find((e) => e.name === "CDI") || dates[dates.length - 1]);
  dates.filter(Boolean).forEach((e) => {
    const scores = {}, comments = {};
    ITEMS.forEach((it) => {
      if (it.kind === "sob" && rnd() < 0.35) return;
      const r = rnd(), q = c.q;
      const v = r < (1 - q) * 0.12 ? "red" : r < (1 - q) * 0.55 ? "yellow" : "green";
      scores[it.code] = v;
      if (v !== "green" && rnd() < 0.5) comments[it.code] = pick(COMM);
    });
    const reds = Object.values(scores).filter((v) => v === "red").length, ys = Object.values(scores).filter((v) => v === "yellow").length;
    const follow = reds ? (rnd() < 0.3 ? "significant" : "developmental") : ys >= 3 && rnd() < 0.4 ? "developmental" : "none";
    evaluations.push({ id: uid(), cadet_id: c.id, evaluator_label: pick(evaluators), eval_date: e.event_date, event_label: e.name, squadron: c.squadron, scores, comments, did_well: pick(DID), focus_area: pick(FOCUS), follow_up: follow, created_at: e.event_date + "T20:00:00Z" });
  });
});

// ---- observations, discipline
const NOTES = ["Stepped up as acting element leader when the Flt/CC was out. Calm and organized.", "Quiet in formation; encourage them to speak up during GLPs.", "Late turning in the uniform inventory suspense. Talked with them; it's handled.", "Great attitude at morale PT. Brought the energy.", "Struggling with time management this semester; check in after midterms.", "Strong mentor to the AS100s in the flight."];
const cadet_notes = [];
for (let i = 0; i < 18; i++) { const c = pick(gmc); cadet_notes.push({ id: uid(), cadet_id: c.id, source: pick(["A3 observations", "Capt Rivera", "Flight commander", ...evaluators.slice(0, 3)]), body: pick(NOTES), created_at: add("2026-09-15", Math.floor(rnd() * 80)) + "T15:00:00Z" }); }
const weak = [...gmc].sort((a, b) => a.q - b.q);
const discipline = [
  { cadet_id: weak[0].id, incident_date: add(ws, -6), opord: "13", reason: "Late to PT 13.1 without notice", action: "Verbal, first level of counseling" },
  { cadet_id: weak[1].id, incident_date: "2026-11-18", opord: "11", reason: "Failed knowledge on inspection", action: "Verbal counseling" },
  { cadet_id: weak[0].id, incident_date: "2026-10-28", opord: "8", reason: "Missed uniform inventory suspense", action: "Verbal counseling" },
  { cadet_id: weak[2].id, incident_date: "2026-10-07", opord: "5", reason: "Improper wear of OCPs", action: "On-the-spot correction" },
].map((d) => ({ id: uid(), created_at: d.incident_date + "T18:00:00Z", ...d }));

// ---- schedule, OPORDs
const schedule_items = [];
const sch = (op, name, date) => schedule_items.push({ id: uid(), opord: op, name, event_date: date });
events.filter((e) => e.event_date < prev).forEach((e) => { const m = e.name.match(/(\d+)(?:\.\d)?\s*$/); if (m) sch(+m[1], e.name, e.event_date); });
sch(13, "PT 13.1", add(prev, 1)); sch(13, "CDI", add(prev, 4)); sch(13, "Dining Out planning meeting", add(prev, 2));
sch(14, "PT 14.1", add(ws, 1)); sch(14, "LLAB 14 - Final LLAB", add(ws, 2)); sch(14, "Extra Drill", add(ws, 3)); sch(14, "PT 14.2", add(ws, 4)); sch(14, "Holiday Social", add(ws, 5));
sch(15, "Finals week (no PT)", add(ws, 8));
const findEv = (name, date) => events.find((e) => e.name === name && e.event_date === date) || events.find((e) => e.name === name);
const opords = [], opord_events = [];
const op = (number, week, published, title, notes, list) => {
  const o = { id: uid(), number, week_start: week, title, notes, quote: "Discipline is choosing between what you want now and what you want most.", quote_by: "Abraham Lincoln (attributed)", published, published_at: published ? week + "T12:00:00Z" : null, created_at: week + "T12:00:00Z" };
  opords.push(o);
  list.forEach((e, i) => opord_events.push({ id: uid(), opord_id: o.id, sort: i, kind: "Other", mandatory: true, signup: false, signup_cap: null, details: {}, address: null, event_id: null, ...e }));
  return o;
};
const pt131 = findEv("PT 13.1", add(prev, 1)), cdi = findEv("CDI", add(prev, 4));
op(13, prev, true, "CDI week", "CDI on Friday: arrive in blues, ready for inspection. PT 13.1 is a team workout at the track.", [
  { name: "PT 13.1", kind: "PT", event_date: add(prev, 1), time_text: "0600-0700", location: "Track", uod: "PTGs", event_id: pt131.id, details: { background: "Team circuit workout.", contact: "C/" + poc[0].last_name + " (Flt/PTL lead)" } },
  { name: "CDI", kind: "Other", event_date: add(prev, 4), time_text: "1500-1700", location: "Detachment HQ", uod: "Blues", event_id: cdi.id, details: { background: "Commander's Dress Inspection.", admin: "Bring name tags and ribbons.", contact: "C/" + poc[1].last_name } },
]);
op(14, ws, true, "Final LLAB", "Last full week of the semester. Final LLAB is the flight competition; Extra Drill Thursday for anyone who wants more practice.", [
  { name: "PT 14.1", kind: "PT", event_date: add(ws, 1), time_text: "0600-0700", location: "Track", uod: "PTGs", event_id: ev141.id, details: { background: "Mile time trial and core." } },
  { name: "LLAB 14 - Final LLAB", kind: "LLAB", event_date: add(ws, 2), time_text: "1600-1800", location: "Main gym", address: "100 Example Ave", uod: "OCPs", event_id: ev14.id, details: { background: "Flight drill competition.", sob: "GMC 11.1, 11.2", contact: "C/" + poc[2].last_name + " (A3)" } },
  { name: "Extra Drill", kind: "Other", event_date: add(ws, 3), time_text: "1800-1900", location: "Main gym", uod: "OCPs", mandatory: false, signup: true, signup_cap: 12, event_id: evDrill.id, details: { background: "Optional drill practice before the final." } },
  { name: "PT 14.2", kind: "PT", event_date: add(ws, 4), time_text: "0600-0700", location: "Track", uod: "PTGs", event_id: ev142.id },
  { name: "Holiday Social", kind: "Other", event_date: add(ws, 5), time_text: "1900", location: "Student center", uod: "Civilian casual", mandatory: false, signup: true, signup_cap: 40, details: { admin: "Bring a dish to share." } },
]);
const drillOE = opord_events.find((e) => e.name === "Extra Drill"), socialOE = opord_events.find((e) => e.name === "Holiday Social");

// ---- flight rotation (last week and this week)
const flight_roles = [];
[prev, ws].forEach((w, wi) => flights.forEach((f) => {
  const fc = gmc.filter((c) => c.flight === f);
  let k = wi * 3;
  POSITIONS.forEach(([name, slots]) => { for (let s = 1; s <= slots; s++) { const c = fc[k++ % Math.max(1, fc.length)]; if (c) flight_roles.push({ week_start: w, flight: f, position: name, slot: s, cadet_id: c.id, name: `C/${c.last_name}` }); } });
}));

// ---- tasks, resources
const task = (kind, title, extra) => ({ id: uid(), kind, title, body: null, link: null, due: null, priority: "normal", audience: ["all"], author_name: "C/" + poc[0].last_name, by: "poc", created_at: add(ws, -2) + "T12:00:00Z", ...extra });
const tasks = [
  task("suspense", "Uniform inventory form", { due: add(ws, 3), audience: ["gmc"], body: "Fill out the inventory form so A4 can order spring items.", link: "https://www.example.com/inventory", priority: "high", author_name: "C/" + poc[3].last_name + " (A4)", by: acct.get(poc[3].id) }),
  task("suspense", "RSVP for the Holiday Social", { due: add(ws, 4), audience: ["all"], body: "Sign up on the OPORD page so A9 can plan food." }),
  task("announcement", "Final LLAB uniform is OCPs", { audience: ["all"], body: "Sleeves down, boots shined. Flights compete in drill; scores posted after LLAB." }),
  task("suspense", "Flight rotation input for spring", { due: add(ws, 2), audience: ["poc"], body: "Flight commanders: send your spring rotation ideas to the A3." }),
  task("announcement", "AS200 study group for the knowledge test", { audience: ["as:AS200"], body: "Thursdays 1900 in the library, room 210.", author_name: `C/${gmc[10].last_name}`, by: acct.get(gmc[10].id) }),
  task("todo", "Finalize spring OPORD 1", { audience: ["poc"], due: add(ws, 10), author_name: "Capt Rivera", by: rivera.id }),
];
const res = (category, title, url, note, sort) => ({ id: uid(), category, title, url, note, sort });
const resources = [res("Getting started", "AFROTC cadet guide", "https://www.afrotc.com/", "Start here if you're new.", 1), res("Getting started", "Detachment calendar", "https://www.example.com/calendar", null, 2), res("Uniforms", "Dress and appearance guide", "https://www.af.mil/", "AFI 36-2903 summary", 1), res("Fitness", "PFRA scoring charts", "https://www.example.com/pfra", "Know your minimums.", 1), res("Forms", "Excusal request", "https://www.example.com/excusal", "Submit 48 hours ahead when you can.", 1)];

// ---- rankings: seven submitted lists from made-up POC rankers
const cycle = { id: uid(), name: "Fall 2026 GMC ranking", term: "Fall 2026", population: "GMC", as_levels: ["AS200", "AS250"], rankers: "staff", show_individual: true, status: "open", created_at: "2026-11-01T12:00:00Z" };
const subs = poc.slice(0, 7).map((c, i) => ({ id: uid(), ranker: acct.get(c.id), ranker_label: pocLabel(i).label, group_label: pocLabel(i).group, submitted_at: "2026-11-2" + i + "T12:00:00Z" }));
const elig = gmc.filter((c) => cycle.as_levels.includes(c.as_level));
const entries = subs.flatMap((s) => elig.map((c) => ({ c, v: c.q + (rnd() - 0.5) * 0.35 })).sort((a, b) => b.v - a.v).map(({ c }, i) => ({ submission_id: s.id, cadet_id: c.id, position: i + 1, note: rnd() < 0.08 ? pick(["Natural leader in the flight", "Needs to work on drill", "Big improvement since September"]) : null })));

// ---- staff meeting talking points for last week
const report = { week_start: prev, data: {
  strengths: "PT 13.1 - high morale, every flight finished the circuit\nCDI - most cadets well prepared; ribbons and name tags right\nGood turnout at the Dining Out planning meeting",
  weaknesses: "CDI - several gig lines and shoe shines missed\nPTLs need more command presence when calling exercises",
  lessons: "Post a CDI checklist two weeks out\nPTLs rehearse the workout with the A3 the night before\nFlight commanders check uniforms the day before CDI",
  highlights: `C/${gmc[2].last_name} had a perfect inspection\nC/${poc[4].last_name} did a great job running CDI`,
  sob: `Presented by C/${poc[5].last_name}`,
  aars: [{ title: "CDI AAR", body: "Inspection ran 20 minutes long; split into two lines next time\nSign-in table worked well\nNeed a spare-ribbon kit" }],
  roadblocks: "A1\nA2 - need a final headcount for the Holiday Social\nA3 - two PTLs out next week; need volunteers\nA4/7 - waiting on the spring uniform order\nA5/8\nA9\nWing Staff",
  other: [{ title: "Spring OPORD 1", body: "First week back: PT 1.1 and LLAB 1 orientation\nA3 drafts by 5 Jan" }],
  skip: [], upcoming: "Finals week: no PT the week after",
} };

// ---- PFRA scores (second pass, seed 7, as in the screenshot run)
seed = 7;
const pfa = [];
cadets.forEach((c, ci) => {
  if (c.status !== "active") return;
  const q = ((ci * 37) % 100) / 100;
  let base = 66 + q * 32 + (rnd() - 0.5) * 6;
  TESTS.forEach((t, ti) => {
    if (ci === 12) return;
    if (ci === 7 && ti < TESTS.length - 1) return;
    const total = Math.min(100, Math.round(base * 10) / 10);
    pfa.push({ test_id: t.id, cadet_id: c.id, status: ci === 20 && ti === TESTS.length - 1 ? "Incomplete" : "Complete", pushups: Math.round(25 + q * 35), situps: Math.round(30 + q * 30), run_time: `${Math.round(14 - q * 4)}:${String(Math.round(rnd() * 59)).padStart(2, "0")}`, total, updated_at: t.test_date + "T12:00:00Z" });
    base += 1 + rnd() * 4;
  });
});

// ---- inspections (seed 11): each GMC cadet at every past LLAB they attended (not absent), and Blues at CDI.
// AS100s wear comparative dress until uniforms are issued in mid-October.
seed = 11;
const ICOMM = ["Gig line off", "Irish pennants on the blouse", "Boots not bloused", "Hair out of regs; fix before next LLAB", "Missed rank insignia placement", "Didn't know the chain of command", "Couldn't recite the Airman's Creed", "Shoes need a shine", "Lint on the trousers", "Cover on indoors"];
const IGOOD = ["Sharp", "Best in the flight", "Big improvement"];
const attOf = new Map(attendance.map((a) => [a.e.id + "|" + a.c.id, a.status]));
const inspEvents = events.filter((e) => (e.kind === "LLAB" || e.name === "CDI") && e.event_date < TODAY).sort((a, b) => a.event_date.localeCompare(b.event_date));
const inspections = [];
inspEvents.forEach((e) => gmc.forEach((c, k) => {
  const a = attOf.get(e.id + "|" + c.id);
  if (a && a !== "present" && a !== "late") return;
  const u = e.name === "CDI" ? (c.as_level === "AS100" ? "comparative" : "blues") : c.as_level === "AS100" && e.event_date < "2026-10-15" ? "comparative" : "ocp";
  const p = 0.012 + Math.pow(1 - c.q, 1.5) * 0.2;
  const marks = itemsOf(u).filter(() => rnd() < p);
  const missed = (rnd() < 0.05 + (1 - c.q) * 0.35 ? 1 : 0) + (rnd() < 0.01 + (1 - c.q) * 0.16 ? 1 : 0);
  const r = scoreOf(u, marks, missed, 80);
  const who = pick(evaluators);
  const comments = !r.passed || marks.length >= 2 ? pick(ICOMM) : rnd() < 0.05 ? pick(IGOOD) : null;
  inspections.push({ id: uid(), c, e, uniform: u, marks, missed, score: r.score, passed: r.passed, comments, who, by: byLabel.get(who) || null, at: `${e.event_date}T22:${String(10 + (k % 45)).padStart(2, "0")}:00Z` });
}));

// ---------- SQL ----------
const L = (v) => (v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : typeof v === "boolean" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const J = (o) => `${L(JSON.stringify(o))}::jsonb`;
const A = (a) => `array[${a.map(L).join(",")}]::text[]`;
const rows = (list, f) => list.map((x) => `  (${f(x).join(", ")})`).join(",\n");
const DAYS = "d.shift * interval '1 day'";
const R = (x) => `(case ${x} when 'gmc' then d.gmc_id when 'poc' then d.poc_id when 'admin' then d.admin_id else ${x}::uuid end)`;
const DET = "d.det", ADMIN = "d.admin_id", GMCID = "d.gmc_id", POCID = "d.poc_id";
const TABLES = ["cadets", "events", "attendance", "pfa_tests", "pfa_results", "evaluations", "cadet_notes", "discipline", "inspections", "ranking_cycles", "ranking_submissions", "ranking_entries", "weekly_reports", "schedule_items", "opords", "opord_events", "signups", "tasks", "task_done", "resources", "flights", "flight_roles", "det_settings", "org_positions", "taskings", "tasking_log"];
const WIPE = `do $$ begin
  if to_regclass('public.taskings') is not null then
    delete from public.tasking_log; delete from public.taskings; delete from public.org_positions;
  end if;
end $$;
delete from public.inspections;
delete from public.signups;
delete from public.task_done;
delete from public.tasks;
delete from public.opord_events;
delete from public.opords;
delete from public.schedule_items;
delete from public.resources;
delete from public.flight_roles;
delete from public.flights;
delete from public.ranking_entries;
delete from public.ranking_submissions;
delete from public.ranking_cycles;
delete from public.weekly_reports;
delete from public.discipline;
delete from public.cadet_notes;
delete from public.evaluations;
delete from public.pfa_results;
delete from public.pfa_tests;
delete from public.attendance;
delete from public.events;
delete from public.det_settings;
update public.profiles set cadet_id = null where cadet_id is not null;
delete from public.cadets;`;
const COUNTS = `select 'cadets' as "table", count(*) from public.cadets
union all select 'events', count(*) from public.events
union all select 'attendance', count(*) from public.attendance
union all select 'pfa_results', count(*) from public.pfa_results
union all select 'evaluations', count(*) from public.evaluations
union all select 'cadet_notes', count(*) from public.cadet_notes
union all select 'discipline', count(*) from public.discipline
union all select 'inspections', count(*) from public.inspections
union all select 'opords', count(*) from public.opords
union all select 'tasks', count(*) from public.tasks
union all select 'flight_roles', count(*) from public.flight_roles
union all select 'ranking_entries', count(*) from public.ranking_entries
union all select 'accounts (yours + demo)', count(*) from public.profiles;`;
const COUNTS_JOBS = COUNTS.replace(/;$/, "\nunion all select 'org chart boxes', count(*) from public.org_positions\nunion all select 'taskings and RFFs', count(*) from public.taskings;");
const JOBS = jobsDemo({ cadets, flights, parseOutline, unitLine: CONFIG.UNIT_LINE, uid });
// Demo accounts are tagged; an account that existed when the backup was taken is never removed.
const DROP_DEMO_ACCOUNTS = `delete from auth.users
where raw_app_meta_data ->> 'tigerhq_demo' = 'true'
  and id not in (select id from backup_real.profile_links);`;

const cIdx = new Map(cadets.map((c, i) => [c.id, i])), eIdx = new Map(events.map((e, i) => [e.id, i]));
const ST = { present: "p", late: "l", excused: "e", pending: "d", unexcused: "u" };

const swap = `-- Tiger HQ: swap the real records for made-up demo data (the cadets in the README screenshots).
--
-- Run it once in the Supabase SQL Editor (Run). It does three things, all or nothing:
--   1. Copies every real record into the private schema "backup_real". The site can't reach it.
--      If the demo is already loaded, the backup of your real records is kept as it is; if your
--      real records are loaded, it's replaced with a fresh copy of them.
--   2. Clears cadets, attendance, PFRA, evaluations, observations, discipline, rankings, OPORDs,
--      schedule, tasks, resources, flights, staff meeting notes, the org chart and taskings. Your accounts are NOT touched.
--   3. Loads the demo: ${cadets.length} cadets, ${events.length} events, ${attendance.length} attendance marks, ${pfa.length} PFRA scores, ${evaluations.length} evaluations,
--      ${cadet_notes.length} observations, ${discipline.length} discipline entries, ${inspections.length} inspections, OPORDs 13 and 14 with sign-ups, tasks,
--      resources, 4 flights with rotations, a ranking cycle with ${subs.length} lists, last week's meeting notes, an org chart
--      (${JOBS.boxes} boxes) and ${JOBS.taskings} taskings and RFFs in every state.
--      It adds ${people.length} demo accounts: one per cadet, Capt Rivera and TSgt Moreno (cadre) and a
--      "New Cadet" waiting for approval. They have no password, so nobody can sign in as them unless an
--      admin sets one with Reset password. Your GMC test account stands in for C/${gmc[4].last_name} and your
--      POC test account for C/${poc[0].last_name}, who commands Alpha flight.
--
-- Dates follow the week you run it in: "this week" is always OPORD 14 (Final LLAB) and the staff
-- meeting shows last week's notes. Demoing in a later week? Run it again that week: it's safe to
-- re-run, and the backup of your real records is kept.
--
-- Supabase may warn that the query has destructive operations. That's expected: confirm to run it.
-- To put the real data back, run 2-restore-real-data.sql.

begin;

-- 0. The inspections table (the same update as supabase/migrations/20261210000000_inspections.sql) ---
${INSP_SQL}

-- 0b. Jobs: the org chart and taskings (the same update as supabase/migrations/20261211000000_jobs.sql) ---
${JOBS_SQL}

-- 1. Back up the real records -------------------------------------------------------------
create schema if not exists backup_real;
revoke all on schema backup_real from public, anon, authenticated;
-- Real records loaded (no demo accounts): copy every table, replacing any older backup.
-- Demo loaded: keep the backup. A table added since it was made (like inspections) gets an empty
-- backup, because the real records had none of it and the demo's rows must not be taken for real ones.
do $$
declare t text; fresh boolean := not exists (select 1 from auth.users where raw_app_meta_data ->> 'tigerhq_demo' = 'true');
begin
  foreach t in array array[${TABLES.map((t) => `'${t}'`).join(", ")}] loop
    if fresh then
      execute format('drop table if exists backup_real.%I', t);
      execute format('create table backup_real.%I as table public.%I', t, t);
    elsif to_regclass('backup_real.' || t) is null then
      execute format('create table backup_real.%I as table public.%I with no data', t, t);
    end if;
  end loop;
  if fresh then
    drop table if exists backup_real.profile_links;
  end if;
  create table if not exists backup_real.profile_links as select id, cadet_id, staff_group from public.profiles;
end $$;

-- 2. Clear the records (your accounts stay) --------------------------------------------------
${WIPE}
-- demo accounts from an earlier run of this script
${DROP_DEMO_ACCOUNTS}

-- 3. Load the demo ----------------------------------------------------------------------------
-- The demo is built around the week of 7 Dec 2026; "shift" moves every date to the week you run this in.
create temp table demo_ids on commit drop as select
  coalesce((select detachment_id from public.profiles where role = 'admin' and detachment_id is not null order by created_at limit 1),
           (select detachment_id from public.profiles where detachment_id is not null order by created_at limit 1),
           (select min(id) from public.detachments)) as det,
  (date_trunc('week', now() at time zone 'America/New_York')::date - date '2026-12-07') as shift,
  (select id from public.profiles where role = 'admin' order by created_at limit 1) as admin_id,
  (select id from public.profiles where role = 'gmc' order by created_at limit 1) as gmc_id,
  (select id from public.profiles where role = 'poc' order by created_at limit 1) as poc_id;

-- Demo accounts (logins look like the ones the Accounts page makes, but with no password).
create temp table demo_people on commit drop as
select v.id::uuid as id, v.u as username, v.name as display_name, v.role::public.app_role as role, v.grp as staff_group, v.c::uuid as cadet_id
from (values
${rows(people, (p) => [L(p.id), L(p.username), L(p.display_name), L(p.role), L(p.staff_group), L(p.cadet_id)])}
) v(id, u, name, role, grp, c);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', p.id, 'authenticated', 'authenticated', p.username || '@accounts.invalid', '', now(),
  '{"provider":"email","providers":["email"],"tigerhq_demo":true}'::jsonb, jsonb_build_object('username', p.username),
  '2026-08-25 12:00+00', now(), '', '', '', '', '', '', '', ''
from demo_people p;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), p.id, p.id::text,
  jsonb_build_object('sub', p.id::text, 'email', p.username || '@accounts.invalid', 'email_verified', true),
  'email', null, now(), now()
from demo_people p;

insert into public.cadets (id, detachment_id, last_name, first_name, as_level, tier, school, flight, squadron, directorate, status, away_reason, created_at, updated_at)
select v.id::uuid, ${DET}, v.ln, v.fn, v.al, v.tier, v.school, v.flight, v.sq, v.dir, v.st, v.away, '2026-08-20 12:00+00', '2026-08-20 12:00+00'
from (values
${rows(cadets, (c) => [L(c.id), L(c.last_name), L(c.first_name), L(c.as_level), L(c.tier), L(c.school), L(c.flight), L(c.squadron), L(c.directorate), L(c.status), L(c.away_reason)])}
) v(id, ln, fn, al, tier, school, flight, sq, dir, st, away) cross join demo_ids d;

insert into public.profiles (id, username, display_name, role, detachment_id, all_detachments, staff_group, active, created_at, cadet_id)
select p.id, p.username, p.display_name, p.role, ${DET}, false, p.staff_group, true, '2026-08-25 12:00+00', p.cadet_id
from demo_people p cross join demo_ids d;

insert into public.events (id, detachment_id, name, kind, event_date, required_levels, counts, created_at)
select v.id::uuid, ${DET}, v.name, v.kind, v.dt::date + d.shift, '{}', v.counts, '2026-08-20 12:00+00'
from (values
${rows(events, (e) => [L(e.id), L(e.name), L(e.kind), L(e.event_date), L(e.counts)])}
) v(id, name, kind, dt, counts) cross join demo_ids d;

create temp table demo_cad (k int primary key, id uuid) on commit drop;
insert into demo_cad values ${cadets.map((c, i) => `(${i},${L(c.id)})`).join(",")};
create temp table demo_ev (k int primary key, id uuid, dt date) on commit drop;
insert into demo_ev values ${events.map((e, i) => `(${i},${L(e.id)},${L(e.event_date)})`).join(",")};

-- attendance: (event, cadet, status p/l/e/d/u, note)
insert into public.attendance (event_id, cadet_id, status, note, updated_by, updated_at)
select e.id, c.id,
  (case v.s when 'p' then 'present' when 'l' then 'late' when 'e' then 'excused' when 'd' then 'pending' else 'unexcused' end)::public.att_status,
  v.note, ${ADMIN}, (e.dt + d.shift) + time '12:00'
from (values
${attendance.map((a) => `(${eIdx.get(a.e.id)},${cIdx.get(a.c.id)},'${ST[a.status]}',${L(a.note)})`).join(",").replace(/(([^,]*,){32})/g, "$1\n")}
) v(ei, ci, s, note)
join demo_ev e on e.k = v.ei join demo_cad c on c.k = v.ci cross join demo_ids d;

insert into public.pfa_tests (id, detachment_id, name, test_date, official)
select v.id::uuid, ${DET}, v.name, v.dt::date + d.shift, v.official
from (values
${rows(TESTS, (t) => [L(t.id), L(t.name), L(t.test_date), L(t.official)])}
) v(id, name, dt, official) cross join demo_ids d;

insert into public.pfa_results (test_id, cadet_id, status, pushups, situps, run_time, total, updated_by, updated_at)
select v.t::uuid, v.c::uuid, v.st, v.pu, v.su, v.run, v.total, ${ADMIN}, v.at::timestamptz + ${DAYS}
from (values
${rows(pfa, (r) => [L(r.test_id), L(r.cadet_id), L(r.status), L(r.pushups), L(r.situps), L(r.run_time), L(r.total), L(r.updated_at)])}
) v(t, c, st, pu, su, run, total, at) cross join demo_ids d;

insert into public.evaluations (id, cadet_id, evaluator_id, evaluator_label, eval_date, event_label, squadron, scores, comments, did_well, focus_area, follow_up, created_at)
select v.id::uuid, v.c::uuid, ${R("v.by")}, v.who, v.dt::date + d.shift, v.ev, v.sq, v.scores, v.comments, v.did, v.focus, v.follow, v.at::timestamptz + ${DAYS}
from (values
${rows(evaluations, (e) => [L(e.id), L(e.cadet_id), L(byLabel.get(e.evaluator_label)), L(e.evaluator_label), L(e.eval_date), L(e.event_label), L(e.squadron), J(e.scores), J(e.comments), L(e.did_well), L(e.focus_area), L(e.follow_up), L(e.created_at)])}
) v(id, c, by, who, dt, ev, sq, scores, comments, did, focus, follow, at) cross join demo_ids d;

insert into public.cadet_notes (id, cadet_id, author_id, source, body, created_at)
select v.id::uuid, v.c::uuid, ${R("v.by")}, v.src, v.body, v.at::timestamptz + ${DAYS}
from (values
${rows(cadet_notes, (n) => [L(n.id), L(n.cadet_id), L(byLabel.get(n.source)), L(n.source), L(n.body), L(n.created_at)])}
) v(id, c, by, src, body, at) cross join demo_ids d;

insert into public.discipline (id, cadet_id, incident_date, opord, reason, action, entered_by, created_at)
select v.id::uuid, v.c::uuid, v.dt::date + d.shift, v.op, v.reason, v.action, ${ADMIN}, v.at::timestamptz + ${DAYS}
from (values
${rows(discipline, (x) => [L(x.id), L(x.cadet_id), L(x.incident_date), L(x.opord), L(x.reason), L(x.action), L(x.created_at)])}
) v(id, c, dt, op, reason, action, at) cross join demo_ids d;

insert into public.schedule_items (id, detachment_id, opord, name, event_date, updated_by)
select v.id::uuid, ${DET}, v.op, v.name, v.dt::date + d.shift, ${ADMIN}
from (values
${rows(schedule_items, (s) => [L(s.id), L(s.opord), L(s.name), L(s.event_date)])}
) v(id, op, name, dt) cross join demo_ids d;

insert into public.opords (id, detachment_id, number, week_start, title, notes, quote, quote_by, refs, published, published_at, updated_by, created_at, updated_at)
select v.id::uuid, ${DET}, v.n, v.ws::date + d.shift, v.title, v.notes, v.quote, v.quote_by, '[]', v.pub, v.pub_at::timestamptz + ${DAYS}, ${ADMIN}, v.at::timestamptz + ${DAYS}, v.at::timestamptz + ${DAYS}
from (values
${rows(opords, (o) => [L(o.id), L(o.number), L(o.week_start), L(o.title), L(o.notes), L(o.quote), L(o.quote_by), L(o.published), L(o.published_at), L(o.created_at)])}
) v(id, n, ws, title, notes, quote, quote_by, pub, pub_at, at) cross join demo_ids d;

insert into public.opord_events (id, opord_id, sort, name, kind, event_date, time_text, location, address, uod, mandatory, signup, signup_cap, details, event_id)
select v.id::uuid, v.o::uuid, v.sort, v.name, v.kind, v.dt::date + d.shift, v.tm, v.loc, v.addr, v.uod, v.mand, v.signup, v.cap, v.details, v.ev::uuid
from (values
${rows(opord_events, (e) => [L(e.id), L(e.opord_id), L(e.sort), L(e.name), L(e.kind), L(e.event_date), L(e.time_text), L(e.location), L(e.address), L(e.uod), L(e.mandatory), L(e.signup), L(e.signup_cap === null ? null : e.signup_cap) + "::int", J(e.details), L(e.event_id)])}
) v(id, o, sort, name, kind, dt, tm, loc, addr, uod, mand, signup, cap, details, ev) cross join demo_ids d;

-- Sign-ups: 7 for Extra Drill (your GMC account is one) and 23 for the Holiday Social (you and your POC account are two).
insert into public.signups (opord_event_id, profile_id, created_at)
select v.oe::uuid, ${R("v.p")}, now() - (v.n || ' minutes')::interval
from (values
${rows([["gmc", drillOE], ...fakeGmc.slice(0, 6).map((p) => [p, drillOE]), ["admin", socialOE], ["poc", socialOE], [rivera.id, socialOE], [moreno.id, socialOE], ...fakePoc.slice(0, 8).map((p) => [p, socialOE]), ...fakeGmc.slice(0, 11).map((p) => [p, socialOE])].map(([p, oe], n) => ({ p, oe: oe.id, n })), (x) => [L(x.oe), L(x.p), L(String(x.n))])}
) v(oe, p, n) cross join demo_ids d
where ${R("v.p")} is not null;


insert into public.tasks (id, detachment_id, kind, title, body, link, due, priority, audience, author_name, created_by, created_at, updated_at)
select v.id::uuid, ${DET}, v.kind, v.title, v.body, v.link, v.due::date + d.shift, v.pri, v.aud::text[], v.author,
  coalesce(${R("v.by")}, d.admin_id), v.at::timestamptz + ${DAYS}, v.at::timestamptz + ${DAYS}
from (values
${rows(tasks, (t) => [L(t.id), L(t.kind), L(t.title), L(t.body), L(t.link), L(t.due), L(t.priority), L(`{${t.audience.map((a) => `"${a}"`).join(",")}}`), L(t.author_name), L(t.by), L(t.created_at)])}
) v(id, kind, title, body, link, due, pri, aud, author, by, at) cross join demo_ids d;

-- Seven cadets have checked off the first two suspenses.
insert into public.task_done (task_id, profile_id, done_at)
select v.t::uuid, v.p::uuid, ${L(add(ws, 1) + " 12:00+00")}::timestamptz + ${DAYS}
from (values
${rows(tasks.slice(0, 2).flatMap((t) => fakeGmc.slice(0, 7).map((p) => ({ t: t.id, p }))), (x) => [L(x.t), L(x.p)])}
) v(t, p) cross join demo_ids d;

insert into public.resources (id, detachment_id, category, title, url, note, audience, sort, created_by)
select v.id::uuid, ${DET}, v.cat, v.title, v.url, v.note, '{all}', v.sort, ${ADMIN}
from (values
${rows(resources, (r) => [L(r.id), L(r.category), L(r.title), L(r.url), L(r.note), L(r.sort)])}
) v(id, cat, title, url, note, sort) cross join demo_ids d;

-- Flights: your POC test account (C/${poc[0].last_name}) commands Alpha.
insert into public.flights (detachment_id, name, commander_id)
select ${DET}, v.name, ${R("v.cc")}
from (values ${flights.map((f, i) => `(${L(f)}, ${L(acct.get(poc[i].id))})`).join(", ")}) v(name, cc) cross join demo_ids d;

insert into public.flight_roles (detachment_id, week_start, flight, position, slot, cadet_id, name)
select ${DET}, v.ws::date + d.shift, v.flight, v.pos, v.slot, v.c::uuid, v.name
from (values
${rows(flight_roles, (r) => [L(r.week_start), L(r.flight), L(r.position), L(r.slot), L(r.cadet_id), L(r.name)])}
) v(ws, flight, pos, slot, c, name) cross join demo_ids d;

insert into public.ranking_cycles (id, detachment_id, name, term, population, as_levels, rankers, show_individual, status, created_by, created_at)
select ${L(cycle.id)}::uuid, ${DET}, ${L(cycle.name)}, ${L(cycle.term)}, ${L(cycle.population)}, ${A(cycle.as_levels)}, ${L(cycle.rankers)}, ${L(cycle.show_individual)}, ${L(cycle.status)}, ${ADMIN}, ${L(cycle.created_at)}::timestamptz + ${DAYS}
from demo_ids d;

insert into public.ranking_submissions (id, cycle_id, ranker_id, ranker_label, group_label, status, updated_at, submitted_at)
select v.id::uuid, ${L(cycle.id)}::uuid, ${R("v.by")}, coalesce((select display_name from public.profiles where id = ${R("v.by")}), v.who), v.grp, 'submitted', v.at::timestamptz + ${DAYS}, v.at::timestamptz + ${DAYS}
from (values
${rows(subs, (s) => [L(s.id), L(s.ranker), L(s.ranker_label), L(s.group_label), L(s.submitted_at)])}
) v(id, by, who, grp, at) cross join demo_ids d;

insert into public.ranking_entries (submission_id, cadet_id, position, note)
values
${rows(entries, (e) => [L(e.submission_id), L(e.cadet_id), L(e.position), L(e.note)])};

insert into public.weekly_reports (detachment_id, week_start, title, data, updated_by)
select ${DET}, ${L(report.week_start)}::date + d.shift, null, ${J(report.data)}, ${ADMIN}
from demo_ids d;

-- Inspections: every GMC cadet at each past LLAB they were at, and Blues at CDI.
insert into public.inspections (id, cadet_id, inspection_date, event_id, event_label, uniform, marks, missed, score, passed, comments, inspector_id, inspector_label, created_at)
select v.id::uuid, v.c::uuid, v.dt::date + d.shift, v.ev::uuid, v.evn, v.u, v.marks, v.missed, v.score, v.passed, v.cm, ${R("v.by")}, v.who, v.at::timestamptz + ${DAYS}
from (values
${rows(inspections, (i) => [L(i.id), L(i.c.id), L(i.e.event_date), L(i.e.id), L(i.e.name), L(i.uniform), i.marks.length ? A(i.marks) : "'{}'::text[]", L(i.missed), L(i.score), L(i.passed), L(i.comments), L(i.by), L(i.who), L(i.at)])}
) v(id, c, dt, ev, evn, u, marks, missed, score, passed, cm, by, who, at) cross join demo_ids d;

-- Link your test accounts to demo cadets so My record and "Your position this week" work.
update public.profiles p set cadet_id = ${L(gmc[4].id)} from demo_ids d where p.id = d.gmc_id;
update public.profiles p set cadet_id = ${L(poc[0].id)}, staff_group = 'A3/A1' from demo_ids d where p.id = d.poc_id;

-- Jobs: the demo org chart, and taskings and RFFs in every state (your test accounts have some waiting on them).
${JOBS.sql}

commit;

-- What's loaded now:
${COUNTS_JOBS}
`;

const restore = `-- Tiger HQ: remove the demo data and put the real records back from the "backup_real" schema.
--
-- Run it in the Supabase SQL Editor (Run). All or nothing: if anything fails, nothing changes.
-- It deletes the demo accounts the swap script made. Your own accounts stay; their roster links and
-- staff groups go back to what they were.
-- Supabase may warn that the query has destructive operations. That's expected: confirm to run it.
-- The backup stays afterwards. Once you've checked the real data is back, you can remove it with:
--   drop schema backup_real cascade;

begin;

do $$ begin
  if to_regclass('backup_real.cadets') is null then
    raise exception 'No backup found (schema backup_real). Nothing was changed.';
  end if;
end $$;

-- Remove the demo (records, then the demo accounts; yours stay)
${WIPE}
${DROP_DEMO_ACCOUNTS}

-- Put the real records back
-- (copies by column name, so it still works if a table gained a column since the backup)
do $$
declare t text; cols text;
begin
  perform set_config('app.tasking_rpc', 'on', true); -- taskings come back as they were, not as new ones
  foreach t in array array[${TABLES.map((t) => `'${t}'`).join(", ")}] loop
    continue when to_regclass('backup_real.' || t) is null; -- a table added after the backup: the real records had none
    select string_agg(quote_ident(b.column_name), ', ' order by b.ordinal_position) into cols
    from information_schema.columns b
    join information_schema.columns p on p.table_schema = 'public' and p.table_name = t and p.column_name = b.column_name
    where b.table_schema = 'backup_real' and b.table_name = t;
    execute format('insert into public.%I (%s) select %s from backup_real.%I', t, cols, cols, t);
  end loop;
end $$;
update public.profiles p set cadet_id = b.cadet_id, staff_group = b.staff_group
from backup_real.profile_links b where b.id = p.id;

commit;

-- What's loaded now:
${COUNTS}
`;

const inspOnly = `-- Tiger HQ: the inspections update, plus demo inspections for the demo that's loaded now.
--
-- Run it once in the Supabase SQL Editor (Run).
--   1. The inspections update (same as supabase/migrations/20261210000000_inspections.sql). Safe to re-run.
--   2. If the demo data is loaded, ${inspections.length} made-up inspections for the demo cadets: every GMC cadet at
--      each past LLAB they were at, and Blues at CDI. Running it again replaces them. If the demo isn't
--      loaded (your real records are), this part does nothing.
-- 2-restore-real-data.sql removes these along with the rest of the demo.

begin;

${INSP_SQL}

do $demo$
begin
  if to_regclass('backup_real.cadets') is null or not exists (select 1 from auth.users where raw_app_meta_data ->> 'tigerhq_demo' = 'true') then
    raise notice 'The demo data is not loaded, so no demo inspections were added.';
    return;
  end if;
  delete from public.inspections;
  insert into public.inspections (cadet_id, inspection_date, event_id, event_label, uniform, marks, missed, score, passed, comments, inspector_id, inspector_label, created_at)
  select c.id, e.event_date, e.id, e.name, v.u, v.marks, v.missed, v.score, v.passed, v.cm,
    coalesce((select p.id from public.profiles p where p.display_name = v.who limit 1),
             (select p.id from public.profiles p join public.cadets x on x.id = p.cadet_id where 'C/' || x.last_name = v.who limit 1)),
    v.who, (e.event_date + time '18:00') + (v.k || ' minutes')::interval
  from (values
${rows(inspections, (i) => [L(i.c.last_name), L(i.c.first_name), L(i.e.name), L(i.uniform), i.marks.length ? A(i.marks) : "'{}'::text[]", L(i.missed), L(i.score), L(i.passed), L(i.comments), L(i.who), L(String(+i.at.slice(14, 16)))])}
  ) v(ln, fn, ev, u, marks, missed, score, passed, cm, who, k)
  join public.cadets c on c.last_name = v.ln and c.first_name = v.fn
  join public.events e on e.name = v.ev;
end $demo$;

commit;

select 'inspections' as "table", count(*), count(*) filter (where not passed) as failed from public.inspections;
`;
writeFileSync(`${OUT}/3-inspections-update-and-demo.sql`, inspOnly);
const jobsOnly = `-- Tiger HQ: the Jobs update (org chart, taskings, RFFs), plus a demo org chart and taskings for the demo that's loaded now.
--
-- Run it once in the Supabase SQL Editor (Run).
--   1. The Jobs update (same as supabase/migrations/20261211000000_jobs.sql). Safe to re-run.
--   2. If the demo data is loaded: an org chart for the demo cadets (${JOBS.boxes} boxes) and ${JOBS.taskings} taskings and RFFs in
--      every state. Your POC and GMC test accounts get some waiting on them, and your admin account has one to
--      greenlight as cadre. Running it again replaces them. If the demo isn't loaded (your real records are),
--      this part does nothing.
-- 2-restore-real-data.sql removes these along with the rest of the demo.

begin;

${JOBS_SQL}

-- The demo org chart and taskings ----------------------------------------------------------
${JOBS.sql}

commit;

select 'org chart boxes' as "table", count(*) from public.org_positions
union all select 'taskings and RFFs', count(*) from public.taskings
union all select 'activity lines', count(*) from public.tasking_log;
`;
writeFileSync(`${OUT}/4-jobs-update-and-demo.sql`, jobsOnly);
writeFileSync(`${OUT}/1-swap-in-demo.sql`, swap);
writeFileSync(`${OUT}/2-restore-real-data.sql`, restore);
console.log(JSON.stringify({ cadets: cadets.length, events: events.length, attendance: attendance.length, pfa: pfa.length, evaluations: evaluations.length, notes: cadet_notes.length, roles: flight_roles.length, entries: entries.length, gmcUser: gmc[4].last_name, pocUser: poc[0].last_name, untaken: untaken.name, inspections: inspections.length, inspFails: inspections.filter((i) => !i.passed).length, inspAvg: Math.round(inspections.reduce((a, i) => a + i.score, 0) / inspections.length * 10) / 10, jobs: { boxes: JOBS.boxes, taskings: JOBS.taskings, log: JOBS.logLines, kb: Math.round(jobsOnly.length / 1024) }, swapKB: Math.round(swap.length / 1024), restoreKB: Math.round(restore.length / 1024) }));
