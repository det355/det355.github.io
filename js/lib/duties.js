// Standing duties: to-dos the site makes by itself (attendance nobody has taken, a rotation with open spots, no
// OPORD for next week). Each goes to an office on the org chart, picked in Settings > To-do owners and kept in
// det_settings.data.duty_owners, so only the people in that office see it on To-do, Today and the Overview.
// Anyone on staff can still do the work; this only decides whose list it lands on.
//
// An owner is { box: org position id, title, under: true to include the offices under it }, { fltcc: true } for
// each flight's own commander, or { box: null } for all staff. An office nobody holds yet falls back to all staff,
// so nothing goes unseen.
import { S, T, isStaff, isCadre, onDuty, defaultDet, settingsFor, unitsFor, flightRow, flightPositions, cadetsActive, audLabel } from "./data.js";
import { esc, by, today, addDays, weekStart, fmtDay, parseDay, plural } from "./util.js";
import { attKey, eventApplies } from "./calc.js";
import { orgTree, orgOf, meCid } from "./jobs.js";
import { opordFor, opordsOf, eventsOf, typeOf } from "./portal.js";
import { icon } from "./icons.js";

export const DUTY_TABLES = ["events", "attendance", "inspections", "opords", "opord_events", "form2_plans", "form2_setters", "flight_roles", "flights", "cadets", "det_settings"];

export const DUTIES = [
  { key: "attendance", label: "Take attendance", what: "An event in the last week that nobody has marked.", def: { code: "A1" } },
  { key: "inspections", label: "Score inspections", what: "An LLAB this week with no uniform inspections scored.", def: { word: "Standards" } },
  { key: "roster", label: "Keep the roster current", what: "Active cadets missing an AS level or school, or GMC without a flight.", def: { code: "A1" } },
  { key: "rotations", label: "Fill the flight rotation", what: "From Wednesday: a flight with open positions next week.", def: { fltcc: true }, fltcc: true },
  { key: "opord", label: "Write next week's OPORD", what: "From Wednesday: next week has no OPORD yet.", def: { code: "A3" } },
];
const DUTY = Object.fromEntries(DUTIES.map((d) => [d.key, d]));

// "A1/3 Operations" is A1 and A3; "A4/7 Support" is A4 and A7; "A33 Current Ops" is A33.
const codesOf = (title) => { const m = String(title).match(/^([A-Z]+)(\d+(?:\/\d+)*)\b/); return m ? m[2].split("/").map((n) => m[1] + n) : []; };
// One tree per detachment until the chart reloads: owners are looked up many times on every page change.
const trees = new WeakMap();
const tree = (det) => {
  const all = T("org_positions");
  let m = trees.get(all);
  if (!m) trees.set(all, (m = new Map()));
  if (!m.has(det)) m.set(det, orgTree(orgOf(det)));
  return m.get(det);
};

export function ownerOf(det, key) {
  const saved = (settingsFor(det).duty_owners || {})[key];
  if (saved && (saved.fltcc || !saved.box)) return saved;
  const t = tree(det);
  if (saved) {
    // A box that's gone (charts saved before boxes kept their ids) is found again by its title, else the default.
    if (t.nodes.has(saved.box)) return saved;
    const b = saved.title && t.flat.find((n) => n.title.toLowerCase() === saved.title.toLowerCase());
    if (b) return { ...saved, box: b.id };
  }
  const d = DUTY[key].def;
  if (d.fltcc) return { fltcc: true };
  const list = [...t.flat].sort((a, b) => a.depth - b.depth);
  const hit = list.find((n) => (d.code && codesOf(n.title).includes(d.code)) || (d.word && n.title.toLowerCase().includes(d.word.toLowerCase())));
  return { box: hit ? hit.id : null, under: true };
}
// The boxes an owner covers, and the cadets who hold them.
export function ownerBoxes(det, o) {
  if (!o || !o.box) return [];
  const t = tree(det), b = t.nodes.get(o.box);
  if (!b) return [];
  const out = [];
  const walk = (n) => { out.push(n); if (o.under) n.kids.forEach(walk); };
  walk(b);
  return out;
}
const holdersOf = (boxes) => boxes.flatMap((n) => n.holders.filter((h) => h.cadet_id));
// A flight's commander: whoever is in its box on the org chart (also written to flights.commander_id on save).
function flightCC(det, f) {
  const r = flightRow(det, f);
  const box = tree(det).flat.find((n) => n.flight === f);
  return { account: r && r.commander_id, cadets: box ? box.holders.filter((h) => h.cadet_id).map((h) => h.cadet_id) : [], label: box ? box.title : `${f} Flight commander` };
}
// Does this duty land on my list? flight: which flight, for rotations.
function mine(det, key, flight) {
  if (!isStaff()) return false;
  if (key === "attendance" && !canMarkAttendance(det)) return false; // they couldn't take it
  const o = ownerOf(det, key);
  if (o.fltcc && flight) {
    const cc = flightCC(det, flight);
    if (!cc.account && !cc.cadets.length) return true;
    return cc.account === S.me.id || cc.cadets.includes(meCid());
  }
  const hs = holdersOf(ownerBoxes(det, o));
  if (!hs.length) return true;
  return hs.some((h) => h.cadet_id === meCid());
}
// How an owner reads: "A1/3 Operations and the offices under it", "Each flight's commander", "All staff".
export function ownerLabel(det, key) {
  const o = ownerOf(det, key);
  if (o.fltcc) return "Each flight's commander";
  const b = ownerBoxes(det, { ...o, under: false })[0];
  if (!b) return "All staff";
  return b.title + (o.under && b.kids.length ? " and the offices under it" : "");
}
export const ownerPeople = (det, key) => holdersOf(ownerBoxes(det, ownerOf(det, key)));

// Who may change attendance: det_settings.data.attendance_office = { box, title } (Admin > Settings). The cadet in
// that office and everyone above it on the chart can, and cadre and admins always can. No office picked = every
// POC, as before. The database checks the same rule (app.attendance_ok); this decides what the pages offer.
export function attendanceOffice(det) {
  const saved = settingsFor(det).attendance_office;
  if (!saved || !saved.box) return null;
  const t = tree(det), key = (x) => String(x || "").trim().toLowerCase();
  const node = t.nodes.get(saved.box) || (saved.title && t.flat.find((n) => key(n.title) === key(saved.title))) || null;
  return { ...saved, node };
}
// The office and the boxes above it, nearest first. Empty when no office is picked or it's gone from the chart.
export function attendanceChain(det) {
  const o = attendanceOffice(det), out = [];
  for (let n = o && o.node; n; n = n.parent) out.push(n);
  return out;
}
export function canMarkAttendance(det = defaultDet()) {
  if (isCadre()) return true;
  if (!isStaff()) return false;
  if (!attendanceOffice(det)) return true;
  const me = meCid();
  return !!me && attendanceChain(det).some((n) => n.holders.some((h) => h.cadet_id === me));
}
// The flights this account commands (flights.commander_id, written from the chart's Flight/CC boxes): their cadets'
// attendance stays theirs whoever the attendance office is (app.commands_flight in the database).
export const myFlights = (det = defaultDet()) => (isStaff() && S.me ? T("flights").filter((f) => f.detachment_id === det && f.commander_id === S.me.id).map((f) => f.name) : []);
export const canMarkCadet = (c) => canMarkAttendance(c.detachment_id) || (!!c.flight && myFlights(c.detachment_id).includes(c.flight));
// "A11 Attendance, the offices above it, cadre and admins": for the note staff who can't change attendance see.
export function attendanceWho(det = defaultDet()) {
  const o = attendanceOffice(det);
  if (!o) return "";
  return o.node ? `${o.node.title}${o.node.parent ? ", the offices above it," : ","} cadre and admins` : "cadre and admins (the office picked in Admin › Settings is gone from the org chart)";
}

const has = (...n) => n.every((x) => S.t[x]);
const fromWed = () => { const d = parseDay(today()).getDay(); return d === 0 || d >= 3; };

// Events in the last week that nobody has taken attendance for (everyone on staff can see these counted).
export function unmarked(det = defaultDet()) {
  if (!isStaff() || !has("events", "attendance")) return [];
  const now = today(), from = addDays(now, -7);
  const marked = new Set(T("attendance").map((a) => a.event_id));
  return T("events").filter((e) => e.detachment_id === det && e.event_date >= from && e.event_date <= now && !marked.has(e.id)).sort(by((e) => e.event_date));
}

const row = (ic, href, title, meta, btn) => `<div class="wo-r"><span class="wo-i">${icon(ic)}</span>
  <div class="wo-b"><a class="wo-t" href="${href}">${title}</a><span class="wo-m">${meta}</span></div>
  <div class="wo-a"><a class="btn small" href="${href}">${btn}</a></div></div>`;
const forWho = (det, key) => { const l = ownerLabel(det, key); return l === "All staff" ? "" : ` · for ${esc(l.replace(" and the offices under it", ""))}`; };

// ---------- a flight's own attendance ----------
// The cadets in a flight's rotation as ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL take its attendance at that week's
// events. T("duty") is the weeks and flights the database says that covers; T("duty_roster") is those flights.
const inWeek = (d, date) => date >= d.week_start && date <= addDays(d.week_start, 6);
const dutyFlights = (ev) => T("duty").filter((d) => d.detachment_id === ev.detachment_id && inWeek(d, ev.event_date)).map((d) => d.flight);
export const dutyEvents = () => T("events").filter((e) => dutyFlights(e).length).sort(by((e) => e.event_date + e.name));
export const dutyCadets = (ev) => { const fl = dutyFlights(ev); return T("duty_roster").filter((c) => c.detachment_id === ev.detachment_id && fl.includes(c.flight) && eventApplies(ev, c)); };
// "Bravo Flight", or "Your flights" in the rare week someone covers two.
export const dutyName = () => { const f = [...new Set(T("duty").map((d) => d.flight))]; return f.length === 1 ? audLabel("flt:" + f[0]) : "Your flights"; };
export const dutyNameOf = (ev) => dutyFlights(ev).map((f) => audLabel("flt:" + f)).join(", ");

// Each event so far this week with someone in the flight not marked yet.
function flightAttendance() {
  if (!onDuty() || !has("events", "attendance", "duty_roster")) return [];
  const now = today(), A = attKey(T("attendance"));
  return dutyEvents().filter((e) => e.event_date <= now).flatMap((e) => {
    const cs = dutyCadets(e).filter((c) => c.status === "active"), left = cs.filter((c) => !A[e.id + "|" + c.id]).length;
    if (!left) return [];
    const href = `#/attendance/event/${e.id}`;
    return [{ key: "attendance", rank: 1, late: false, due: e.event_date, text: `Take attendance for ${e.name}`, href,
      html: row("att", href, `Take attendance: ${esc(e.name)}`, `${esc(fmtDay(e.event_date))} · ${esc(dutyNameOf(e))} · ${left === cs.length ? "nobody marked yet" : `${left} of ${cs.length} not marked`}`, "Take it") }];
  });
}

// Every standing duty that lands on my list: { key, rank, due, late, text, href, html }.
export function myDuties(det = defaultDet()) {
  if (!isStaff()) return flightAttendance();
  const out = [], now = today();
  const add = (key, x) => out.push({ key, rank: 1, late: false, ...x });

  if (mine(det, "attendance")) for (const e of unmarked(det)) {
    const href = `#/attendance/event/${e.id}`;
    add("attendance", { due: e.event_date, text: `Take attendance for ${e.name}`, href, html: row("att", href, `Take attendance: ${esc(e.name)}`, `${esc(fmtDay(e.event_date))} · nobody has marked it yet${forWho(det, "attendance")}`, "Take it") });
  }

  if (!S.missing.inspections && has("events", "inspections") && mine(det, "inspections")) {
    const ws = weekStart(now), done = new Set(T("inspections").map((i) => i.event_id || i.inspection_date));
    for (const e of T("events").filter((x) => x.detachment_id === det && x.kind === "LLAB" && x.event_date >= ws && x.event_date <= now && !done.has(x.id) && !done.has(x.event_date))) {
      add("inspections", { due: e.event_date, text: `Score inspections for ${e.name}`, href: "#/inspections", html: row("insp", "#/inspections", `Score inspections: ${esc(e.name)}`, `${esc(fmtDay(e.event_date))} · none scored yet${forWho(det, "inspections")}`, "Score") });
    }
  }

  // An LLAB in the coming week (on a draft OPORD too) with no Form 2 competencies set. This one isn't picked in
  // Settings: it goes to the people cadre chose to set Form 2s up, or to cadre and admins while nobody is chosen.
  if (!S.missing.form2 && has("opords", "opord_events", "form2_plans", "form2_setters")) {
    const chosen = T("form2_setters").filter((s) => s.detachment_id === det);
    if (chosen.length ? chosen.some((s) => s.profile_id === S.me.id) : isCadre()) {
      const set = new Set(T("form2_plans").map((p) => p.opord_event_id)), end = addDays(now, 7);
      for (const e of opordsOf(det).flatMap(eventsOf).filter((x) => typeOf(x) === "LLAB" && x.event_date >= now && x.event_date <= end && !set.has(x.id))) {
        add("form2", { due: e.event_date, text: `Set the Form 2 competencies for ${e.name}`, href: "#/form2/setup", html: row("check", "#/form2/setup", `Set the Form 2 competencies: ${esc(e.name)}`, `${esc(fmtDay(e.event_date))} · every Form 2 there has to score them`, "Set them") });
      }
    }
  }

  if (has("cadets") && mine(det, "roster")) {
    const act = cadetsActive().filter((c) => c.detachment_id === det);
    const gaps = [
      [act.filter((c) => !c.as_level).length, "no AS level"],
      [act.filter((c) => !c.school).length, "no school"],
      [act.filter((c) => c.tier === "GMC" && !c.flight).length, "no flight"],
    ].filter(([n]) => n);
    if (gaps.length) {
      const n = act.filter((c) => !c.as_level || !c.school || (c.tier === "GMC" && !c.flight)).length;
      add("roster", { rank: 2, due: "", text: `Update the roster (${plural(n, "cadet")})`, href: "#/roster", html: row("users", "#/roster", "Update the roster", `${gaps.map(([k, w]) => `${k} with ${w}`).join(", ")}${forWho(det, "roster")}`, "Open") });
    }
  }

  if (fromWed()) {
    const next = addDays(weekStart(now), 7);
    if (!S.missing.portal && has("flight_roles", "flights")) for (const f of unitsFor(det).flights) {
      if (!mine(det, "rotations", f)) continue;
      const slots = flightPositions(det, f).reduce((a, p) => a + Math.max(1, p.slots || 1), 0);
      const filled = T("flight_roles").filter((x) => x.detachment_id === det && x.week_start === next && x.flight === f && x.cadet_id).length;
      if (filled >= slots) continue;
      const href = `#/flights?view=grid&f=${encodeURIComponent(f)}`;
      add("rotations", { due: next, text: `Fill ${f} Flight's rotation`, href, html: row("wing", href, `Fill ${esc(f)} Flight's rotation`, `Week of ${esc(fmtDay(next))} · ${slots - filled} of ${slots} open`, "Fill it") });
    }
    if (!S.missing.portal && has("opords") && !opordFor(det, next) && mine(det, "opord")) {
      const href = `#/opord/new?week=${next}`;
      add("opord", { due: next, text: `Write the OPORD for ${fmtDay(next)}`, href, html: row("cal", href, `Write the OPORD for the week of ${esc(fmtDay(next))}`, `No OPORD for next week yet${forWho(det, "opord")}`, "Write it") });
    }
  }
  return out;
}
