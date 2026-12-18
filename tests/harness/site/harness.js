// Test page: the real site with its database client replaced by a stub that serves fake-data.js.
// The stub is a small PostgREST stand-in: reads filter, order, page and pick columns; writes (insert, update,
// upsert, delete) change the in-memory tables for this page load and return rows when .select() asks, as
// supabase-js does. A table that isn't in fake-data.js answers like a database that hasn't had its SQL update:
// PostgREST error PGRST205 ("Could not find the table"), which the app's optional tables read as "not set up yet".
// Query: ?as=admin|gmc|poc|cadre|out  ?role=<role>  ?click=<selector> (repeatable)  ?type=<selector>=<text>  ?wait=<ms>
//        ?tour=1 (show the first-visit tour)  ?duty=ACCO (the signed-in cadet takes their flight's attendance)
//        ?missing=form2s,form2_plans (answer as if those tables didn't exist)  ?now=... (see clock.js)
import DATA from "./fake-data.js";
import { sb } from "./js/lib/data.js";
const P = new URLSearchParams(location.search);
const tables = DATA.tables;
// admin, gmc and poc are the local accounts in fake-data.js; cadre signs in as the first cadre profile (Capt Rivera).
const me = DATA.me["local" + (P.get("as") || "admin")] || (P.get("as") === "cadre" ? ((tables.profiles || []).find((x) => x.role === "cadre") || {}).id : undefined);
for (const t of (P.get("missing") || "").split(",").filter(Boolean)) delete tables[t];
// ?attoff=A34 PFO picks the attendance office (Admin > Settings) by box title; a title no box has = an office that's gone.
if (P.get("attoff")) { const b = (tables.org_positions || []).find((x) => x.title === P.get("attoff")); for (const r of tables.det_settings || []) r.data = { ...r.data, attendance_office: b ? { box: b.id, title: b.title } : { box: "00000000-0000-0000-0000-000000000000", title: P.get("attoff") } }; }
if (P.get("role")) { const pr = (tables.profiles || []).find((x) => x.id === me); if (pr) pr.role = P.get("role"); }
const fail = (m) => { const d = document.createElement("div"); d.className = "harness-err"; d.textContent = m; d.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#b00020;color:#fff;font:12px monospace;padding:6px;white-space:pre-wrap"; document.body.appendChild(d); };
window.addEventListener("error", (e) => fail("error: " + e.message));
window.addEventListener("unhandledrejection", (e) => fail("rejection: " + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
const origError = console.error; console.error = (...a) => { fail("console.error: " + a.map((x) => (x && x.stack) || x).join(" ")); origError(...a); };
window.__q = [];   // "select cadets", "upsert attendance", ... in the order the page asked
window.__qd = [];  // the same calls with their filters, payload and result size, for scripts that need more
window.__db = tables;

// ?duty=<position>: the signed-in cadet holds that position in their flight's rotation this week (they swap their
// last position this week with whoever held it), and their flight is marked for this week's PT and LLAB before today.
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const myCad = () => { const pr = (tables.profiles || []).find((x) => x.id === me); return pr && (tables.cadets || []).find((c) => c.id === pr.cadet_id); };
const WS = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); })();
if (P.get("duty") && myCad()) {
  const c = myCad(), wk = (tables.flight_roles || []).filter((r) => r.week_start === WS && r.flight === c.flight);
  const mine = wk.filter((r) => r.cadet_id === c.id).pop(), theirs = wk.find((r) => r.position === P.get("duty").split(",")[0]);
  if (mine && theirs) [mine.cadet_id, mine.name, theirs.cadet_id, theirs.name] = [theirs.cadet_id, theirs.name, mine.cadet_id, mine.name];
  const TD = iso(new Date());
  const mates = tables.cadets.filter((x) => x.detachment_id === c.detachment_id && x.flight === c.flight && x.status === "active");
  tables.events.filter((e) => e.detachment_id === c.detachment_id && e.event_date >= WS && e.event_date < TD && e.kind !== "Other").forEach((e, j) => mates.forEach((m, i) => {
    if (!tables.attendance.some((a) => a.event_id === e.id && a.cadet_id === m.id)) tables.attendance.push({ event_id: e.id, cadet_id: m.id, status: (i + j) % 7 === 3 ? "late" : (i + 2 * j) % 9 === 5 ? "excused" : "present", note: null });
  }));
}

// ---------------------------------------------------------------- tables
// Keys for upsert without onConflict and for duplicate checks on insert (everything else: id).
const KEY = { attendance: ["event_id", "cadet_id"], det_settings: ["detachment_id"], weekly_reports: ["detachment_id", "week_start"], signups: ["opord_event_id", "profile_id"],
  task_done: ["task_id", "profile_id"], pfa_results: ["test_id", "cadet_id"], opord_signatures: ["opord_id", "slot"], ranking_entries: ["submission_id", "cadet_id"],
  form2_setters: ["detachment_id", "profile_id"], form2_plans: ["opord_event_id"] };
const NO_ID = new Set(Object.keys(KEY));
let seq = 0;
const newId = () => "f0000000-0000-4000-8000-" + String(++seq).padStart(12, "0");
const nowIso = () => new Date().toISOString().replace("Z", "+00:00");
const same = (a, b) => a === b || (a != null && b != null && typeof a !== "object" && String(a) === String(b));
const cmp = (a, b) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : typeof a === "number" && typeof b === "number" ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
const list = (v) => (Array.isArray(v) ? v : String(v).replace(/^\(|\)$/g, "").split(",").map((x) => x.trim().replace(/^"|"$/g, "")));
const likeRx = (p, flags) => new RegExp("^" + String(p).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", flags);
const TEST = {
  eq: (x, v) => same(x, v), neq: (x, v) => !same(x, v), gt: (x, v) => x != null && cmp(x, v) > 0, gte: (x, v) => x != null && cmp(x, v) >= 0,
  lt: (x, v) => x != null && cmp(x, v) < 0, lte: (x, v) => x != null && cmp(x, v) <= 0, in: (x, v) => list(v).some((y) => same(x, y)),
  is: (x, v) => (v === null || v === "null" ? x == null : String(x) === String(v)), like: (x, v) => x != null && likeRx(v, "").test(x), ilike: (x, v) => x != null && likeRx(v, "i").test(x),
  cs: (x, v) => (Array.isArray(x) ? list(v).every((y) => x.some((z) => same(z, y))) : x != null && typeof x === "object" && Object.entries(v).every(([k, y]) => same(x[k], y))),
};
const pick = (row, cols) => {
  if (!cols || /\*/.test(cols)) return structuredClone(row);
  const out = {};
  for (const c of cols.split(",").map((x) => x.trim()).filter((x) => x && !x.includes("("))) out[c.split(":").pop()] = structuredClone(row[c.split(":")[0]]);
  return out;
};
const pgErr = (code, message, details = null) => ({ code, message, details, hint: null });
const missingErr = (t) => pgErr("PGRST205", `Could not find the table 'public.${t}' in the schema cache`);

// What the database's triggers do for the Form 2 tables (supabase/migrations/20261216000000_form2.sql).
const OLA = ["P", "C", "W", "L", "M"], CODES = OLA.flatMap((a) => [1, 2, 3, 4, 5].map((n) => a + n));
const TRIGGER = {
  form2_plans(row) {
    const bad = (row.required || []).filter((c) => !CODES.includes(c));
    if (bad.length) throw pgErr("P0001", `Unknown competency: ${bad.join(", ")}.`);
    row.required = CODES.filter((c) => (row.required || []).includes(c));
    row.updated_at = nowIso(); row.updated_by = me;
  },
  form2s(row, old) {
    if (old) for (const k of ["cadet_id", "event_id", "required", "created_at"]) row[k] = old[k];
    else {
      if (!row.event_id) throw pgErr("P0001", "A Form 2 needs its event.");
      const oe = (tables.opord_events || []).find((e) => e.event_id === row.event_id);
      const plan = oe && (tables.form2_plans || []).find((p) => p.opord_event_id === oe.id);
      row.required = plan ? [...plan.required] : [];
      const ev = (tables.events || []).find((e) => e.id === row.event_id);
      if (!row.event_label && ev) row.event_label = ev.name;
      if (!row.assess_date && ev) row.assess_date = ev.event_date;
    }
    const marks = {};
    for (const [c, v] of Object.entries(row.marks || {})) {
      if (!CODES.includes(c) || ![-1, 0, 1].includes(Number(v))) throw pgErr("P0001", `Bad mark: ${c} = ${v}.`);
      if (Number(v)) marks[c] = Number(v);
    }
    row.marks = marks;
    row.comments = Object.fromEntries(Object.entries(row.comments || {}).map(([c, t]) => [c, String(t || "").trim()]).filter(([c, t]) => t && marks[c]));
    const miss = (row.required || []).filter((c) => !marks[c]);
    if (miss.length) throw pgErr("P0001", `Score ${miss.join(", ")}: required at this event.`);
    const bare = CODES.filter((c) => marks[c] === -1 && !row.comments[c]);
    if (bare.length) throw pgErr("P0001", `Say why for the -1 on ${bare.join(", ")}.`);
    row.loc = Object.fromEntries(Object.entries(row.loc || {}).filter(([, v]) => v === "P" || v === "F"));
    const LOC = { live: "Live Honorably", lift: "Lift Others", elevate: "Elevate Performance" }, unmarked = Object.keys(LOC).filter((k) => !row.loc[k]).map((k) => LOC[k]);
    if (unmarked.length) throw pgErr("P0001", `Mark Leader of character pass or fail: ${unmarked.join(", ")}.`);
    // Part A (supabase/migrations/20261217000000_form2_part_a.sql)
    const A = [["instructor_label", "Flight Instructor Name"], ["class_flight", "Class Number/Flight Number"], ["service", "USAF or USSF"], ["class_level", "BC or BCL"], ["situation", "Situation"]];
    const empty = A.filter(([k]) => (k === "service" ? !["USAF", "USSF"].includes(row[k]) : k === "class_level" ? !["BC", "BCL"].includes(row[k]) : !String(row[k] || "").trim())).map(([, l]) => l);
    if (empty.length) throw pgErr("P0001", `Fill in Part A: ${empty.length < 2 ? empty[0] : empty.slice(0, -1).join(", ") + " and " + empty[empty.length - 1]}.`);
    row.score = OLA.reduce((s, a) => s + Math.sign(Object.entries(marks).filter(([c]) => c[0] === a).reduce((t, [, v]) => t + v, 0)), 0);
    row.updated_at = nowIso();
  },
};

function run(st) {
  const t = st.table, rows = tables[t];
  if (!rows) return { data: null, error: missingErr(t), count: null, status: 404, statusText: "Not Found" };
  const hit = (r) => st.filters.every((f) => f(r));
  const like = rows[0] || {};
  const fresh = (r) => {
    const x = { ...r };
    if (!NO_ID.has(t) && !("id" in x)) x.id = newId();
    for (const k of ["created_at", "updated_at"]) if (!(k in x) && (k in like || !rows.length)) x[k] = nowIso();
    return x;
  };
  const keyOf = (cols) => (r) => cols.map((c) => JSON.stringify(r[c] ?? null)).join("|");
  let out = [], status = 200;
  try {
    if (st.op === "select") {
      out = rows.filter(hit);
    } else if (st.op === "insert") {
      const k = keyOf(KEY[t] || ["id"]), have = new Set(rows.map(k));
      out = [].concat(st.payload).map((r) => { const x = fresh(r); TRIGGER[t]?.(x); return x; });
      for (const x of out) { if (have.has(k(x))) throw pgErr("23505", `duplicate key value violates unique constraint "${t}_pkey"`); have.add(k(x)); }
      rows.push(...out); status = 201;
    } else if (st.op === "update") {
      out = rows.filter(hit).map((r) => { const x = { ...r, ...st.payload }; if ("updated_at" in r && !("updated_at" in st.payload)) x.updated_at = nowIso(); TRIGGER[t]?.(x, r); return [r, x]; })
        .map(([r, x]) => Object.assign(r, x));
    } else if (st.op === "upsert") {
      const k = keyOf(st.onConflict ? st.onConflict.split(",").map((c) => c.trim()) : KEY[t] || ["id"]);
      for (const r of [].concat(st.payload)) {
        const old = rows.find((x) => k(x) === k(r));
        if (old && st.ignoreDup) continue;
        if (old) { const x = { ...old, ...r }; if ("updated_at" in old && !("updated_at" in r)) x.updated_at = nowIso(); TRIGGER[t]?.(x, old); out.push(Object.assign(old, x)); }
        else { const x = fresh(r); TRIGGER[t]?.(x); rows.push(x); out.push(x); }
      }
      status = 201;
    } else if (st.op === "delete") {
      out = rows.filter(hit);
      for (const r of out) rows.splice(rows.indexOf(r), 1);
      status = 204;
    }
  } catch (e) {
    if (!e || !e.code) throw e;
    return { data: null, error: e, count: null, status: 400, statusText: "Bad Request" };
  }
  if (st.op !== "select" && !st.ret) return { data: null, error: null, count: null, status, statusText: "OK" };
  if (st.orders.length) out = out.slice().sort((a, b) => { for (const [c, asc] of st.orders) { const d = cmp(a[c], b[c]); if (d) return asc ? d : -d; } return 0; });
  const count = st.count ? out.length : null;
  out = out.slice(st.from, Math.min(st.to + 1, st.from + st.limit)).map((r) => pick(r, st.cols));
  if (st.head) return { data: null, error: null, count, status, statusText: "OK" };
  if (st.single || st.maybe) {
    if (out.length > 1 || (st.single && !out.length)) return { data: null, error: pgErr("PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${out.length} rows`), count, status: 406, statusText: "Not Acceptable" };
    return { data: out[0] || null, error: null, count, status, statusText: "OK" };
  }
  return { data: out, error: null, count, status, statusText: "OK" };
}

sb.from = (table) => {
  const st = { table, op: "select", cols: "*", filters: [], orders: [], from: 0, to: Infinity, limit: Infinity, single: false, maybe: false, count: false, head: false, ret: false, payload: null, onConflict: null, ignoreDup: false, desc: [] };
  const f = (name, fn, ...a) => { st.filters.push(fn); st.desc.push([name, ...a]); return b; };
  const b = {
    select: (cols = "*", o = {}) => { if (st.op === "select") { st.cols = cols; st.count = !!(o && o.count); st.head = !!(o && o.head); } else { st.ret = true; st.cols = cols; } return b; },
    insert: (rows) => { st.op = "insert"; st.payload = rows; return b; },
    update: (patch) => { st.op = "update"; st.payload = patch; return b; },
    upsert: (rows, o = {}) => { st.op = "upsert"; st.payload = rows; st.onConflict = o.onConflict || null; st.ignoreDup = !!o.ignoreDuplicates; return b; },
    delete: () => { st.op = "delete"; return b; },
    eq: (c, v) => f("eq", (r) => TEST.eq(r[c], v), c, v), neq: (c, v) => f("neq", (r) => TEST.neq(r[c], v), c, v),
    gt: (c, v) => f("gt", (r) => TEST.gt(r[c], v), c, v), gte: (c, v) => f("gte", (r) => TEST.gte(r[c], v), c, v),
    lt: (c, v) => f("lt", (r) => TEST.lt(r[c], v), c, v), lte: (c, v) => f("lte", (r) => TEST.lte(r[c], v), c, v),
    in: (c, vs) => f("in", (r) => TEST.in(r[c], vs), c, vs), is: (c, v) => f("is", (r) => TEST.is(r[c], v), c, v),
    like: (c, v) => f("like", (r) => TEST.like(r[c], v), c, v), ilike: (c, v) => f("ilike", (r) => TEST.ilike(r[c], v), c, v),
    contains: (c, v) => f("cs", (r) => TEST.cs(r[c], v), c, v),
    match: (o) => { for (const [c, v] of Object.entries(o)) b.eq(c, v); return b; },
    not: (c, op, v) => f("not." + op, (r) => !(TEST[op] || TEST.eq)(r[c], v), c, v),
    filter: (c, op, v) => f(op, (r) => (TEST[op] || TEST.eq)(r[c], v), c, v),
    or: (s) => { st.desc.push(["or (ignored)", s]); return b; },
    order: (c, o = {}) => { st.orders.push([c, o.ascending !== false]); return b; },
    range: (a, z) => { st.from = a; st.to = z; return b; },
    limit: (n) => { st.limit = n; return b; },
    single: () => { st.single = true; return b; }, maybeSingle: () => { st.maybe = true; return b; },
    abortSignal: () => b, throwOnError: () => b, returns: () => b,
    then: (res, rej) => {
      window.__q.push(st.op + " " + table);
      let r;
      try { r = run(st); } catch (e) { return Promise.reject(e).then(res, rej); }
      window.__qd.push({ op: st.op, table, filters: st.desc, payload: st.payload, rows: Array.isArray(r.data) ? r.data.length : r.data ? 1 : 0, error: r.error && r.error.code });
      return Promise.resolve(r).then(res, rej);
    },
  };
  return b;
};

// ---------------------------------------------------------------- functions
sb.rpc = async (fn, args = {}) => {
  window.__qd.push({ op: "rpc", fn, args });
  if (fn === "my_cadet_row") { const pr = (tables.profiles || []).find((x) => x.id === me); return { data: (tables.cadets || []).filter((c) => pr && c.id === pr.cadet_id), error: null }; }
  if (fn === "signup_counts") { const ids = new Set((tables.opord_events || []).filter((e) => e.opord_id === args.p_opord).map((e) => e.id)); const m = new Map(); (tables.signups || []).filter((x) => ids.has(x.opord_event_id)).forEach((x) => { const r = m.get(x.opord_event_id) || { opord_event_id: x.opord_event_id, n: 0, mine: false }; r.n++; r.mine = r.mine || x.profile_id === me; m.set(x.opord_event_id, r); }); return { data: [...m.values()], error: null }; }
  if (fn === "cycle_results") { const subs = (tables.ranking_submissions || []).filter((x) => x.cycle_id === args.p_cycle); return { data: subs.flatMap((s) => (tables.ranking_entries || []).filter((e) => e.submission_id === s.id).map((e) => ({ submission_id: s.id, ranker_label: s.ranker_label, group_label: s.group_label, is_me: s.ranker_id === me, status: s.status, cadet_id: e.cadet_id, position: e.position, note: e.note }))), error: null }; }
  if (fn === "my_attendance_duty" || fn === "duty_roster") {
    const c = myCad();
    if (!P.get("duty") || !c || !c.flight) return { data: [], error: null };
    if (fn === "my_attendance_duty") return { data: [{ detachment_id: c.detachment_id, flight: c.flight, week_start: WS, positions: P.get("duty").split(",") }], error: null };
    return { data: tables.cadets.filter((x) => x.detachment_id === c.detachment_id && x.flight === c.flight).map(({ id, detachment_id, last_name, first_name, as_level, tier, school, flight, status }) => ({ id, detachment_id, last_name, first_name, as_level, tier, school, flight, status })), error: null };
  }
  // Like public.delete_semester, for events, schedule lines and OPORDs (?nosemdel acts as if its SQL hasn't run)
  if (fn === "delete_semester") {
    if (P.has("nosemdel")) return { data: null, error: { message: "Could not find the function public.delete_semester(p_det, p_dry, p_start) in the schema cache" } };
    const row = (tables.det_settings || []).find((x) => x.detachment_id === args.p_det), terms = ((row && row.data.terms) || []).filter((t) => t.start).sort((a, b) => (a.start < b.start ? -1 : 1));
    const t = args.p_start ? terms.find((x) => x.start === args.p_start) : null;
    if (args.p_start && !t) return { data: null, error: { message: "That semester isn't on the list any more. Reload the page." } };
    const lo = args.p_start || "0000-01-01", hi = (terms.find((x) => x.start > lo) || {}).start || "9999-12-31";
    const inR = (d) => d && d >= lo && d < hi, evs = (tables.events || []).filter((e) => e.detachment_id === args.p_det && inR(e.event_date)), ids = new Set(evs.map((e) => e.id));
    const n = { events: evs.length, attendance: (tables.attendance || []).filter((a) => ids.has(a.event_id)).length, opords: (tables.opords || []).filter((o) => o.detachment_id === args.p_det && inR(o.week_start)).length, schedule_items: (tables.schedule_items || []).filter((x) => x.detachment_id === args.p_det && inR(x.event_date)).length, name: t ? t.name : null, from: args.p_start || "-infinity", to: hi };
    if (!args.p_dry) {
      tables.events = tables.events.filter((e) => !ids.has(e.id)); tables.attendance = (tables.attendance || []).filter((a) => !ids.has(a.event_id));
      tables.opords = (tables.opords || []).filter((o) => !(o.detachment_id === args.p_det && inR(o.week_start))); tables.schedule_items = (tables.schedule_items || []).filter((x) => !(x.detachment_id === args.p_det && inR(x.event_date)));
      if (t) row.data = { ...row.data, terms: row.data.terms.filter((x) => x.start !== t.start) };
    }
    return { data: n, error: null };
  }
  return { data: null, error: { message: "test page: no database" } };
};
sb.auth.getSession = async () => ({ data: { session: P.get("as") === "out" ? null : { user: { id: me, email: "test@accounts.invalid" } } } });
sb.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() {} } } });
// Nothing leaves the page: sign-in, sign-out and password changes stay here.
sb.auth.signInWithPassword = async () => ({ data: { user: null, session: null }, error: { message: "test page: no database" } });
sb.auth.signOut = async () => ({ error: null });
sb.auth.updateUser = async () => ({ data: { user: null }, error: { message: "test page: no database" } });

// optional: ?click=<selector>&click=<selector> runs clicks after the page settles
setTimeout(async () => {
  for (const sel of P.getAll("click")) {
    let el = null;
    for (let i = 0; i < 400 && !(el = document.querySelector(sel)); i++) await new Promise((r) => setTimeout(r, 100));
    if (!el) { fail("no element for click: " + sel); break; }
    el.click();
    await new Promise((r) => setTimeout(r, 400));
  }
  for (const kv of P.getAll("type")) { const [sel, ...v] = kv.split("="); const el = document.querySelector(sel); if (el) { el.value = v.join("="); el.dispatchEvent(new Event("input", { bubbles: true })); } }
}, Number(P.get("wait") || 1500));
if (!P.get("tour")) localStorage.setItem("thq-tour:" + me, "1"); else localStorage.removeItem("thq-tour:" + me);
await import("./js/app.js");
