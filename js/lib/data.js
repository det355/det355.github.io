// Supabase connection, sign-in, and a small cache of the tables each page needs.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";
import { CONFIG } from "../config.js";
import { esc } from "./util.js";

// The test database (CONFIG.TEST_*): this browser uses it once switched on (Admin > Settings, or ?test=1 after the
// address; ?test=0 or the bar's button switches back). Its sign-in is kept apart from the real site's.
const DB_KEY = "tigerhq-db";
export const TEST_READY = !!(CONFIG.TEST_SUPABASE_URL && CONFIG.TEST_SUPABASE_KEY);
const keepDb = (test) => { try { test ? localStorage.setItem(DB_KEY, "test") : localStorage.removeItem(DB_KEY); } catch { /* private mode */ } };
if (typeof location !== "undefined" && /[?&]test=/.test(location.search || "")) {
  const u = new URLSearchParams(location.search), q = u.get("test");
  if (q !== null) { keepDb(q === "1" && TEST_READY); u.delete("test"); history.replaceState(null, "", location.pathname + (String(u) ? "?" + u : "") + location.hash); }
}
export const TEST_MODE = TEST_READY && (() => { try { return localStorage.getItem(DB_KEY) === "test"; } catch { return false; } })();
export function setTestMode(on) { keepDb(on && TEST_READY); location.hash = "#/"; location.reload(); }

export const sb = TEST_MODE
  ? createClient(CONFIG.TEST_SUPABASE_URL, CONFIG.TEST_SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "tigerhq-auth-test" } })
  : createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "tigerhq-auth" } });

export const S = {
  missing: {},       // tables and functions the database doesn't have yet (SQL update not run)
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
// A failed sign-out call (offline) would keep the session for the next reload, so drop it on this device anyway.
export async function signOut() {
  const { error } = await sb.auth.signOut();
  if (error) await sb.auth.signOut({ scope: "local" });
  resetCache();
}
export async function loadMe() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { S.me = null; return null; }
  const { data, error } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
  if (error) throw error;
  // Both reads must work before S.me is set, so a failed one doesn't leave a half-loaded account behind.
  const d = await sb.from("detachments").select("*").order("code");
  if (d.error) throw d.error;
  S.me = data || { id: session.user.id, username: session.user.email.split("@")[0], display_name: "New account", role: "pending" };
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
// A turned-off account ("Can sign in" unticked) has no role, the same as app.my_role() in the database.
export const role = () => (S.me && S.me.active !== false ? S.me.role : "pending");
export const isStaff = () => ["poc", "cadre", "admin"].includes(role());
export const isCadre = () => ["cadre", "admin"].includes(role());
export const isAdmin = () => role() === "admin";
export const canSeeSensitive = (c) => isCadre() || (c && c.tier === "GMC");
export const isMember = () => role() !== "pending";
// A cadet taking their flight's attendance this week, as its ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL. (The database
// decides, from the rotation.) POC, cadre and admins take everyone's attendance, so this is for GMC accounts.
export const onDuty = () => !isStaff() && T("duty").length > 0;
export const ROLE_LABEL = { admin: "Admin", cadre: "Cadre", poc: "POC", gmc: "GMC", pending: "No access yet" };

// ---------- the roster row behind an account, and the groups it belongs to ----------
export const myCadet = () => (S.me && S.me.cadet_id ? T("cadets").find((c) => c.id === S.me.cadet_id) || null : null);
// Same groups as app.my_tokens() in the database: posts and links are aimed at these.
export function tokensOf(p, c) {
  if (!p || p.active === false) return [];
  const t = ["all", "user:" + p.id];
  if (p.role === "cadre" || p.role === "admin") t.push("cadre");
  if (c) t.push(String(c.tier).toLowerCase()); else if (p.role === "gmc" || p.role === "poc") t.push(p.role);
  if (c && c.as_level) t.push("as:" + c.as_level);
  if (c && c.squadron) t.push("sq:" + c.squadron);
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
// The database sends at most 1000 rows at a time. A longer table (attendance grows every week) is read
// in pages, all at once after the first says how many rows there are.
async function selectAll(table, order) {
  const size = 1000;
  const page = (i, count) => {
    let q = sb.from(table).select("*", count ? { count: "exact" } : {});
    for (const o of order) q = q.order(o, { ascending: true });
    return q.range(i * size, i * size + size - 1).then((r) => { if (r.error) throw r.error; return r; });
  };
  const first = await page(0, true), out = first.data;
  if (out.length < size) return out;
  let n = Math.max(2, Math.ceil((first.count || 0) / size));
  for (const r of await Promise.all(Array.from({ length: n - 1 }, (_, i) => page(i + 1)))) out.push(...r.data);
  while (out.length === n * size) out.push(...(await page(n++)).data); // rows added since the count
  return out;
}
// A table added by a later SQL update: until that runs, pages get an empty list (and S.missing[flag]) instead of an error.
const optional = (name, order, flag = name) => () => selectAll(name, order).then((r) => { S.missing[flag] = false; return r; }, (e) => {
  if (e.code === "PGRST205" || e.code === "42P01" || e.message?.includes(`'public.${name}'`)) { S.missing[flag] = true; return []; }
  throw e;
});
// Rows from a database function. A failed call throws, so a page shows it couldn't load instead of an empty list;
// a function added by a later SQL update gives an empty list (and S.missing[flag]) until that runs, like optional().
export const rpcRows = (name, args, flag = name) => sb.rpc(name, args).then(({ data, error: e }) => {
  if (!e) { S.missing[flag] = false; return data ?? []; }
  if (e.code === "PGRST202" || e.code === "42883") { S.missing[flag] = true; return []; }
  throw e;
});

const TABLES = {
  // Cadets without staff access get only their own row (without the staff notes on it).
  cadets: () => (isStaff() ? selectAll("cadets", ["last_name", "first_name", "id"]) : rpcRows("my_cadet_row")),
  // A cadet taking their flight's attendance gets the weeks and flights it covers, and those flights' roster.
  duty: () => (isStaff() ? Promise.resolve([]) : rpcRows("my_attendance_duty")),
  duty_roster: () => rpcRows("duty_roster"),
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
  // Added by later SQL updates: the master schedule; the portal (OPORDs, tasks, resources, sign-ups, flight roles);
  // inspections; flights (each flight's commander and positions); Jobs (org chart, taskings); Form 2s.
  schedule_items: optional("schedule_items", ["event_date", "opord", "created_at"]),
  opords: optional("opords", ["week_start", "id"], "portal"),
  opord_events: optional("opord_events", ["opord_id", "sort", "created_at"], "portal"),
  signups: optional("signups", ["opord_event_id", "created_at"], "portal"),
  opord_signatures: optional("opord_signatures", ["opord_id", "slot"], "opordsig"),
  tasks: optional("tasks", ["created_at", "id"], "portal"),
  task_done: optional("task_done", ["task_id", "profile_id"], "portal"),
  resources: optional("resources", ["category", "sort", "title"], "portal"),
  flight_roles: optional("flight_roles", ["week_start", "flight", "position", "slot"], "portal"),
  inspections: optional("inspections", ["inspection_date", "created_at", "id"]),
  flights: optional("flights", ["detachment_id", "name"]),
  org_positions: optional("org_positions", ["detachment_id", "sort", "id"], "jobs"),
  taskings: optional("taskings", ["created_at", "id"], "jobs"),
  tasking_log: optional("tasking_log", ["at", "id"], "jobs"),
  // Form 2s: each one filed, each OPORD event's setup, and who may set events up.
  form2s: optional("form2s", ["assess_date", "created_at", "id"], "form2"),
  form2_plans: optional("form2_plans", ["opord_event_id"], "form2"),
  form2_setters: optional("form2_setters", ["detachment_id", "profile_id"], "form2"),
};

// Each table is read once and kept for 45 seconds. stale() after a save makes the next need() read it again, and
// a read that started before the save doesn't overwrite the newer one. Signing out drops everything, reads
// still on their way included, so the next person never sees the last one's rows.
const inflight = {};
let epoch = 0;
export async function need(...names) {
  const now = Date.now();
  await Promise.all(names.map((n) => (S.t[n] && now - (S.at[n] || 0) < 45000 ? null : (inflight[n] ||= read(n)))));
}
function read(n) {
  const e = epoch;
  const p = TABLES[n]().then((rows) => {
    if (e !== epoch) return;
    const current = inflight[n] === p;
    if (current || !S.t[n]) { S.t[n] = rows; S.at[n] = current ? Date.now() : 0; }
  }, (x) => { if (x && typeof x === "object") x.table ??= n; throw x; }).finally(() => { if (inflight[n] === p) delete inflight[n]; });
  return p;
}
export const stale = (...names) => names.forEach((n) => { delete S.at[n]; delete inflight[n]; });
export function resetCache() {
  epoch++;
  S.me = null; S.t = {}; S.at = {};
  for (const n in inflight) delete inflight[n];
}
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
// The database turned a request away because the sign-in has run out (or was ended somewhere else).
export const authLost = (e) => /^PGRST30\d$/.test(e?.code || "") || /\bJWT\b/.test(e?.message || "");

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
// Detachment settings are one stored block: read it fresh, change it and write it back, so a save here
// doesn't undo one made meanwhile in another tab or by another admin.
export async function saveSettings(det, change) {
  const row = ok(await sb.from("det_settings").select("data").eq("detachment_id", det).maybeSingle());
  ok(await sb.from("det_settings").upsert({ detachment_id: det, data: change(row?.data || {}) }, { onConflict: "detachment_id" }));
  stale("det_settings"); await need("det_settings");
}
export function settingsFor(detId) {
  const row = T("det_settings").find((s) => s.detachment_id === detId);
  return { ...DEFAULT_SETTINGS, ...(row ? row.data : {}) };
}

// Flights and directorates come from the org chart: a flight is a box marked as one ("Alpha Flight/CC" or #flight),
// a directorate is a box at the directorate level (the first level where two or more boxes have boxes under them).
// Before there's a chart, they come from det_settings.data.units and the roster. The standard flight positions are
// in det_settings.data.units.positions (Admin > Settings).
export const DEFAULT_POSITIONS = [["Flt/PTL", 2], ["Flt/CC", 1], ["Flt/CD", 1], ["AO", 1], ["Guidon Bearer", 1], ["ACCO", 1], ["DACCO", 1], ["Lead STANDO", 1], ["STANDO", 3], ["CHANT-O", 1]].map(([name, slots]) => ({ name, slots }));
export function chartUnits(detId) {
  const boxes = T("org_positions").filter((p) => p.detachment_id === detId).sort((a, b) => a.sort - b.sort);
  const byId = new Map(boxes.map((b) => [b.id, b])), dep = new Map();
  const depth = (b) => {
    if (!dep.has(b.id)) { let d = 0; for (let x = b; x.parent_id && byId.has(x.parent_id) && d < 20; x = byId.get(x.parent_id)) d++; dep.set(b.id, d); }
    return dep.get(b.id);
  };
  const kids = new Set(boxes.map((b) => b.parent_id).filter(Boolean)), parents = {};
  boxes.forEach((b) => { if (kids.has(b.id)) parents[depth(b)] = (parents[depth(b)] || 0) + 1; });
  let lvl = 1;
  for (let d = 0; d < 10; d++) if (parents[d] >= 2) { lvl = d; break; }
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
export const canRunFlight = (detId, name) => isCadre() || (S.missing.flights ? isStaff() : isStaff() && flightRow(detId, name)?.commander_id === S.me.id);

// Cadet status as people read it. "inactive" means away for the semester (study abroad, co-op, ...).
export const STATUS_LABEL = { active: "Active", inactive: "Away this semester", dropped: "Dropped" };
export const AWAY_REASONS = ["Study abroad", "Co-op", "Medical", "Leave of absence", "Internship", "Other"];
export const statusTag = (c) => (c.status === "active" ? "" : `<span class="tag ${c.status === "dropped" ? "bad" : "away"}" title="${c.status === "inactive" ? "Away this semester" : "Dropped"}">${c.status === "inactive" ? `Away${c.away_reason ? ": " + esc(c.away_reason) : ""}` : "Dropped"}</span>`);

// ---------- semesters ----------
// det_settings.data.terms = [{ name, start: "YYYY-MM-DD" }]. A date belongs to the last semester that started on
// or before it. Attendance percentages, the unexcused ladder and week numbers count within one semester only.
export const guessTerm = (d) => { const m = +d.slice(5, 7), y = d.slice(0, 4); return (m >= 8 ? "Fall " : m >= 6 ? "Summer " : "Spring ") + y; };
// Pages ask for a detachment's semesters once per event or cadet, so the answer is kept until the events or
// the semester list change.
const termMemo = new WeakMap();
export function termsFor(detId) {
  const evs = T("events"), raw = settingsFor(detId).terms || [];
  const key = `${detId}|${evs.length}|${JSON.stringify(raw)}`;
  let m = termMemo.get(evs);
  if (!m) termMemo.set(evs, (m = new Map()));
  if (!m.has(key)) {
    const ts = raw.filter((t) => t && t.start).sort((a, b) => (a.start < b.start ? -1 : 1));
    const first = evs.reduce((f, e) => (e.detachment_id === detId && (!f || e.event_date < f) ? e.event_date : f), "");
    // Events from before the first recorded semester count as one earlier semester, named from its first event.
    if (!ts.length || (first && first < ts[0].start)) ts.unshift({ name: first ? guessTerm(first) : "This semester", start: "", first, implicit: true });
    m.set(key, ts);
  }
  return m.get(key);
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
