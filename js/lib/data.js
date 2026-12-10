// Supabase connection, sign-in, and a small cache of the tables each page needs.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { CONFIG } from "../config.js";

export const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "tigerhq-auth" },
});

export const S = {
  missing: {},       // tables the database doesn't have yet (SQL update not run)
  me: null,          // my profile row
  dets: [],          // detachments I can see
  det: "all",        // detachment filter for people who cover more than one
  t: {},             // table name -> rows
  at: {},            // table name -> loaded time
};

// ---------- auth ----------
export const loginEmail = (username) => `${String(username).trim().toLowerCase()}@${CONFIG.LOGIN_DOMAIN}`;

export async function signIn(username, password) {
  const { error } = await sb.auth.signInWithPassword({ email: loginEmail(username), password });
  if (error) throw new Error(error.message === "Invalid login credentials" ? "Wrong username or password." : error.message);
  return loadMe();
}
export async function signOut() {
  await sb.auth.signOut();
  S.me = null; S.t = {}; S.at = {};
}
export async function loadMe() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { S.me = null; return null; }
  const { data, error } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
  if (error) throw error;
  S.me = data || { id: session.user.id, username: session.user.email.split("@")[0], display_name: "New account", role: "pending" };
  const d = await sb.from("detachments").select("*").order("code");
  S.dets = d.data || [];
  const saved = sessionStorage.getItem("tigerhq-det");
  S.det = S.me.all_detachments && S.dets.length > 1 ? (saved && (saved === "all" || S.dets.some((x) => String(x.id) === saved)) ? saved : "all") : String(S.me.detachment_id || (S.dets[0] && S.dets[0].id) || "all");
  return S.me;
}
export async function changePassword(pw) {
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) throw error;
}

// ---------- roles ----------
export const role = () => (S.me ? S.me.role : "pending");
export const isStaff = () => ["poc", "cadre", "admin"].includes(role());
export const isCadre = () => ["cadre", "admin"].includes(role());
export const isAdmin = () => role() === "admin";
export const canSeeSensitive = (c) => isCadre() || (c && c.tier === "GMC");
export const isMember = () => role() !== "pending";
export const ROLE_LABEL = { admin: "Admin", cadre: "Cadre", poc: "POC", gmc: "GMC", pending: "No access yet" };

// ---------- the roster row behind an account, and the groups it belongs to ----------
export const myCadet = () => (S.me && S.me.cadet_id ? T("cadets").find((c) => c.id === S.me.cadet_id) || null : null);
// Same groups as app.my_tokens() in the database: posts and links are aimed at these.
export function tokensOf(p, c) {
  if (!p) return [];
  const t = ["all", "user:" + p.id];
  if (p.role === "cadre" || p.role === "admin") t.push("cadre");
  if (c) t.push(String(c.tier).toLowerCase()); else if (p.role === "gmc" || p.role === "poc") t.push(p.role);
  if (c && c.as_level) t.push("as:" + c.as_level);
  if (c && c.flight) t.push("flt:" + c.flight);
  if (c && c.directorate) t.push("dir:" + c.directorate);
  return t;
}
export const myTokens = () => tokensOf(S.me, myCadet());
export const aimedAt = (aud, toks) => (aud && aud.length ? aud : ["all"]).some((a) => toks.includes(a));
export function audLabel(tok) {
  const [k, ...r] = String(tok).split(":"), v = r.join(":");
  if (k === "all") return "Everyone";
  if (k === "gmc" || k === "poc") return k.toUpperCase();
  if (k === "cadre") return "Cadre";
  if (k === "as") return v;
  if (k === "sq") return /sq/i.test(v) ? v : `${v} Squadron`;
  if (k === "flt") return /fl(igh)?t/i.test(v) ? v : `${v} Flight`;
  if (k === "dir") return v;
  if (k === "user") { const p = T("profiles").find((x) => x.id === v); return p ? p.display_name : S.me && S.me.id === v ? S.me.display_name : "One person"; }
  return tok;
}

// ---------- detachment filter ----------
export const multiDet = () => !!(S.me && S.me.all_detachments && S.dets.length > 1);
export const setDet = (v) => { S.det = String(v); sessionStorage.setItem("tigerhq-det", S.det); };
export const inDet = (detId) => S.det === "all" || String(detId) === S.det;
export const defaultDet = () => (S.det !== "all" ? Number(S.det) : S.me.detachment_id || (S.dets[0] && S.dets[0].id));
export const detName = (id) => { const d = S.dets.find((x) => x.id === id); return d ? `Det ${d.code}` : ""; };

// ---------- loading ----------
async function selectAll(table, order, build) {
  const out = []; const size = 1000;
  for (let from = 0; ; from += size) {
    let q = sb.from(table).select("*");
    if (build) q = build(q);
    for (const o of order) q = q.order(o, { ascending: true });
    const { data, error } = await q.range(from, from + size - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < size) break;
  }
  return out;
}

const TABLES = {
  // Cadets without staff access get only their own row (without the staff notes on it).
  cadets: () => (isStaff() ? selectAll("cadets", ["last_name", "first_name", "id"]) : sb.rpc("my_cadet_row").then((r) => (r.error ? [] : r.data))),
  events: () => selectAll("events", ["event_date", "name", "id"]),
  attendance: () => selectAll("attendance", ["event_id", "cadet_id"]),
  pfa_tests: () => selectAll("pfa_tests", ["test_date", "name", "id"]),
  pfa_results: () => selectAll("pfa_results", ["test_id", "cadet_id"]),
  eval_items: () => selectAll("eval_items", ["sort", "id"]),
  evaluations: () => selectAll("evaluations", ["eval_date", "created_at", "id"]),
  cadet_notes: () => selectAll("cadet_notes", ["created_at", "id"]),
  discipline: () => selectAll("discipline", ["incident_date", "created_at", "id"]),
  weekly_reports: () => selectAll("weekly_reports", ["week_start", "detachment_id"]),
  ranking_cycles: () => selectAll("ranking_cycles", ["created_at", "id"]),
  ranking_submissions: () => selectAll("ranking_submissions", ["updated_at", "id"]),
  profiles: () => selectAll("profiles", ["display_name", "id"]),
  det_settings: () => selectAll("det_settings", ["detachment_id"]),
  // Added by the 2026-12-08 SQL update; until that runs, pages get an empty list instead of an error.
  schedule_items: () => selectAll("schedule_items", ["event_date", "opord", "created_at"]).then((r) => { S.missing.schedule_items = false; return r; }, (e) => {
    if (e.code === "PGRST205" || e.code === "42P01" || /schedule_items/.test(e.message || "")) { S.missing.schedule_items = true; return []; }
    throw e;
  }),
  // Added by the portal SQL update (opords, tasks, resources, sign-ups, flight roles).
  opords: soft("opords", ["week_start", "id"]),
  opord_events: soft("opord_events", ["opord_id", "sort", "created_at"]),
  signups: soft("signups", ["opord_event_id", "created_at"]),
  tasks: soft("tasks", ["created_at", "id"]),
  task_done: soft("task_done", ["task_id", "profile_id"]),
  resources: soft("resources", ["category", "sort", "title"]),
  flight_roles: soft("flight_roles", ["week_start", "flight", "position", "slot"]),
  // Added by the flights SQL update (each flight's commander and positions).
  // Added by the inspections SQL update.
  inspections: () => selectAll("inspections", ["inspection_date", "created_at", "id"]).then((r) => { S.missing.inspections = false; return r; }, (e) => {
    if (e.code === "PGRST205" || e.code === "42P01" || e.message?.includes("'public.inspections'")) { S.missing.inspections = true; return []; }
    throw e;
  }),
  flights: () => selectAll("flights", ["detachment_id", "name"]).then((r) => { S.missing.flights = false; return r; }, (e) => {
    if (e.code === "PGRST205" || e.code === "42P01" || e.message?.includes("'public.flights'")) { S.missing.flights = true; return []; }
    throw e;
  }),
  // Added by the Jobs SQL update (org chart, taskings).
  org_positions: jobsTable("org_positions", ["detachment_id", "sort", "id"]),
  taskings: jobsTable("taskings", ["created_at", "id"]),
  tasking_log: jobsTable("tasking_log", ["at", "id"]),
};
function jobsTable(name, order) {
  return () => selectAll(name, order).then((r) => { S.missing.jobs = false; return r; }, (e) => {
    if (e.code === "PGRST205" || e.code === "42P01" || e.message?.includes(`'public.${name}'`)) { S.missing.jobs = true; return []; }
    throw e;
  });
}
function soft(name, order) {
  return () => selectAll(name, order).then((r) => { S.missing.portal = false; return r; }, (e) => {
    if (e.code === "PGRST205" || e.code === "42P01" || e.message?.includes(`'public.${name}'`)) { S.missing.portal = true; return []; }
    throw e;
  });
}

const inflight = {};
export async function need(...names) {
  const now = Date.now();
  await Promise.all(names.map(async (n) => {
    if (S.t[n] && now - (S.at[n] || 0) < 45000) return;
    if (!inflight[n]) inflight[n] = TABLES[n]().then((rows) => { S.t[n] = rows; S.at[n] = Date.now(); }).finally(() => delete inflight[n]);
    await inflight[n];
  }));
}
export const stale = (...names) => names.forEach((n) => delete S.at[n]);
export const T = (n) => S.t[n] || [];

// Shortcuts most pages use
export const cadetsAll = () => T("cadets").filter((c) => inDet(c.detachment_id));
export const cadetsActive = () => cadetsAll().filter((c) => c.status === "active");
export const cadetById = () => Object.fromEntries(T("cadets").map((c) => [c.id, c]));

// Throws a readable error from a Supabase response.
export function ok(res) {
  if (res.error) {
    const m = res.error.message || String(res.error);
    throw new Error(/row-level security|permission denied/i.test(m) ? "You don't have permission to change that." : m);
  }
  return res.data;
}

// ---------- per-detachment settings ----------
export const DEFAULT_SETTINGS = {
  pfa_pass: 85,     // same starting cutoffs as the original rankings board
  pfa_top: 95,
  ladder_pt: [
    { n: 1, action: "No action" },
    { n: 2, action: "Verbal counseling" },
    { n: 3, action: "Verbal counseling + CW/CC notification" },
    { n: 4, action: "Cadet-level LOC + CW/CC notification to the OFC" },
    { n: 5, action: "LOC from OFC" },
    { n: 6, action: "LLAB failure" },
  ],
  ladder_llab: [
    { n: 1, action: "CW/CC notification to the OFC" },
    { n: 2, action: "LOC from OFC" },
    { n: 3, action: "LLAB failure" },
  ],
  attendance_goal: 0.9,
  insp_pass: 80,    // inspection pass mark (out of 100); both knowledge questions wrong also fails
};
export function settingsFor(detId) {
  const row = T("det_settings").find((s) => s.detachment_id === detId);
  return { ...DEFAULT_SETTINGS, ...(row ? row.data : {}) };
}
export const curSettings = () => settingsFor(defaultDet());

// Flights and directorates come from the org chart: a flight is a box marked as one ("Alpha Flight/CC" or #flight),
// a directorate is a box at the directorate level (the first level where two or more boxes have boxes under them).
// Before there's a chart, they come from det_settings.data.units and the roster. The standard flight positions are
// in det_settings.data.units.positions (Admin > Settings).
export const DEFAULT_POSITIONS = [["Flt/PTL", 2], ["Flt/CC", 1], ["Flt/CD", 1], ["AO", 1], ["Guidon Bearer", 1], ["ACCO", 1], ["DACCO", 1], ["Lead STANDO", 1], ["STANDO", 3], ["CHANT-O", 1]].map(([name, slots]) => ({ name, slots }));
export function chartUnits(detId) {
  const boxes = T("org_positions").filter((p) => p.detachment_id === detId).sort((a, b) => a.sort - b.sort);
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const depth = (b) => { let d = 0; for (let x = b; x && x.parent_id && byId.has(x.parent_id) && d < 20; x = byId.get(x.parent_id)) d++; return d; };
  const kids = new Set(boxes.map((b) => b.parent_id).filter(Boolean));
  let lvl = 1;
  for (let d = 0; d < 10; d++) if (boxes.filter((b) => depth(b) === d && kids.has(b.id)).length >= 2) { lvl = d; break; }
  return {
    flights: [...new Set(boxes.map((b) => b.flight).filter(Boolean))],
    directorates: boxes.filter((b) => depth(b) === lvl).map((b) => b.title),
    // the directorate a box sits in (null above the directorate level)
    dirOf: (b) => { let x = b; while (x && depth(x) > lvl) x = byId.get(x.parent_id); return x && depth(x) === lvl ? x.title : null; },
    boxes,
  };
}
export function unitsFor(detId) {
  const u = settingsFor(detId).units || {};
  const ch = chartUnits(detId);
  const cs = T("cadets").filter((c) => c.detachment_id === detId);
  const from = (k) => [...new Set(cs.map((c) => c[k]).filter(Boolean))].sort();
  const fl = T("flights").filter((f) => f.detachment_id === detId).map((f) => f.name);
  return {
    flights: ch.flights.length ? ch.flights : u.flights || [...new Set([...from("flight"), ...fl])].sort(),
    directorates: ch.directorates.length ? ch.directorates : u.directorates || from("directorate"),
    positions: u.positions || DEFAULT_POSITIONS,
    fromChart: ch.flights.length > 0,
  };
}
// A flight's own row (commander, positions), its positions (falling back to the detachment's list),
// and whether the signed-in account may change its rotation: its commander, or cadre/admin.
// Before the flights SQL update runs, any staff account may, as before.
export const flightRow = (detId, name) => T("flights").find((f) => f.detachment_id === detId && f.name === name) || null;
export const flightPositions = (detId, name) => { const r = flightRow(detId, name); return r && Array.isArray(r.positions) && r.positions.length ? r.positions : unitsFor(detId).positions; };
export const canRunFlight = (detId, name) => isCadre() || (S.missing.flights ? isStaff() : isStaff() && !!flightRow(detId, name) && flightRow(detId, name).commander_id === S.me.id);

// Cadet status as people read it. "inactive" means away for the semester (study abroad, co-op, ...).
export const STATUS_LABEL = { active: "Active", inactive: "Away this semester", dropped: "Dropped" };
export const AWAY_REASONS = ["Study abroad", "Co-op", "Medical", "Leave of absence", "Internship", "Other"];
export const statusTag = (c) => (c.status === "active" ? "" : `<span class="tag ${c.status === "dropped" ? "bad" : "away"}" title="${c.status === "inactive" ? "Away this semester" : "Dropped"}">${c.status === "inactive" ? `Away${c.away_reason ? ": " + escTag(c.away_reason) : ""}` : "Dropped"}</span>`);
const escTag = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// ---------- semesters ----------
// det_settings.data.terms = [{ name, start: "YYYY-MM-DD" }]. A date belongs to the last semester that started on
// or before it. Attendance percentages, the unexcused ladder and week numbers count within one semester only.
export const guessTerm = (d) => { const m = +d.slice(5, 7), y = d.slice(0, 4); return (m >= 8 ? "Fall " : m >= 6 ? "Summer " : "Spring ") + y; };
export function termsFor(detId) {
  const ts = [...(settingsFor(detId).terms || [])].filter((t) => t && t.start).sort((a, b) => (a.start < b.start ? -1 : 1));
  const first = T("events").filter((e) => e.detachment_id === detId).reduce((m, e) => (!m || e.event_date < m ? e.event_date : m), "");
  // Events from before the first recorded semester count as one earlier semester, named from its first event.
  if (!ts.length || (first && first < ts[0].start)) ts.unshift({ name: first ? guessTerm(first) : "This semester", start: "", first, implicit: true });
  return ts;
}
export function termOf(detId, date) {
  const ts = termsFor(detId);
  let t = ts[0];
  for (const x of ts) if (x.start <= date) t = x;
  return t;
}
// Keep only the events in the same semester (of their own detachment) as the given date.
export function sameTerm(evs, date) {
  const cache = {};
  const key = (det, d) => { const ts = (cache[det] ||= termsFor(det)); let k = ts[0].start; for (const x of ts) if (x.start <= d) k = x.start; return k; };
  return evs.filter((e) => key(e.detachment_id, e.event_date) === key(e.detachment_id, date));
}
