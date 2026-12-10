// Access-rule tests against a LOCAL Supabase (never a real project: it creates and deletes test data).
//   supabase start && supabase db reset
//   SB_URL=http://127.0.0.1:54321 SB_KEY=<local anon key> node tests/rls-test.mjs
// The first admin is created by the test through psql in the local db container.
import { execFileSync } from "node:child_process";

const URL = process.env.SB_URL || "http://127.0.0.1:54321";
const KEY = process.env.SB_KEY;
const DB = process.env.SB_DB_CONTAINER || "supabase_db_tiger-hq";
if (!KEY || !/127\.0\.0\.1|localhost/.test(URL)) { console.error("Run against local Supabase only, with SB_KEY set."); process.exit(2); }

const psql = (sql) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-tA", "-c", sql], { encoding: "utf8" }).trim();
let pass = 0, fail = 0;
const t = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ok   " + name); } else { fail++; console.log("  FAIL " + name + (extra ? "  -> " + extra : "")); } };

async function login(u, p) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ email: `${u}@accounts.invalid`, password: p }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`login ${u}: ${j.error_description || j.msg || r.status}`);
  return j.access_token;
}
function client(token) {
  const h = { apikey: KEY, "content-type": "application/json", Authorization: `Bearer ${token || KEY}` };
  const req = async (method, path, body, prefer) => {
    const r = await fetch(`${URL}/rest/v1/${path}`, { method, headers: { ...h, Prefer: prefer || "return=representation" }, body: body ? JSON.stringify(body) : undefined });
    const txt = await r.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
    return { ok: r.ok, status: r.status, data };
  };
  return {
    get: (p) => req("GET", p), post: (p, b) => req("POST", p, b), patch: (p, b) => req("PATCH", p, b), del: (p) => req("DELETE", p),
    rpc: (fn, args) => req("POST", `rpc/${fn}`, args),
  };
}

console.log("Resetting test data");
psql(`delete from auth.users; delete from public.detachments where code <> '355'; insert into public.detachments(code,name) values ('999','Test Det 999');`);
const D1 = Number(psql(`select id from public.detachments where code='355'`));
const D2 = Number(psql(`select id from public.detachments where code='999'`));
psql(`select public.bootstrap_admin('admin1','Admin One','adminpass1')`);

console.log("Accounts");
const anon = client(null);
const anonBoot = await anon.rpc("bootstrap_admin", { p_username: "x1x", p_display_name: "x", p_password: "xxxxxxxxx" });
t("signed-out visitor cannot call bootstrap_admin", !anonBoot.ok);
t("signed-out visitor reads no cadets", !(await anon.get("cadets?select=id")).ok || (await anon.get("cadets?select=id")).data.length === 0);
let bad = false; try { await login("admin1", "wrongpass"); } catch { bad = true; }
t("wrong password is refused", bad);
const A = client(await login("admin1", "adminpass1"));
const mk = async (u, role, det, all = false, group = null) => {
  const r = await A.rpc("admin_create_user", { p_username: u, p_display_name: u.toUpperCase(), p_password: u + "pass1", p_role: role, p_detachment: det, p_all_detachments: all, p_group: group });
  if (!r.ok) throw new Error(`create ${u}: ${JSON.stringify(r.data)}`);
  return r.data;
};
const ids = {
  cadre1: await mk("cadre1", "cadre", D1, false, "Cadre"),
  poc1: await mk("poc1", "poc", D1, false, "A3/A1"),
  poc1b: await mk("poc1b", "poc", D1, false, "A2/A5"),
  poc2: await mk("poc2", "poc", D2, false, "A3/A1"),
  pend: await mk("pend1", "pending", D1),
  cc: await mk("commander", "cadre", D1, true, "Cadre"),
  adm2: await mk("admin2", "admin", D2),
};
t("admin creates accounts", Object.values(ids).every(Boolean));
const dup = await A.rpc("admin_create_user", { p_username: "poc1", p_display_name: "x", p_password: "whatever123", p_role: "poc", p_detachment: D1 });
t("duplicate username is refused", !dup.ok);
const short = await A.rpc("admin_create_user", { p_username: "shorty", p_display_name: "x", p_password: "short", p_role: "poc", p_detachment: D1 });
t("short password is refused", !short.ok);

const C1 = client(await login("cadre1", "cadre1pass1"));
const P1 = client(await login("poc1", "poc1pass1"));
const P1b = client(await login("poc1b", "poc1bpass1"));
const P2 = client(await login("poc2", "poc2pass1"));
const PEND = client(await login("pend1", "pend1pass1"));
const CC = client(await login("commander", "commanderpass1"));
const A2 = client(await login("admin2", "admin2pass1"));

const mkc = async (cl, last, tier, det) => (await cl.post("cadets", { last_name: last, first_name: "T", tier, as_level: tier === "POC" ? "AS300" : "AS200", detachment_id: det }));
const g1 = (await mkc(A, "Gmcone", "GMC", D1)).data[0].id;
const g1b = (await mkc(A, "Gmctwo", "GMC", D1)).data[0].id;
const p1 = (await mkc(A, "Pocone", "POC", D1)).data[0].id;
const g2 = (await mkc(A, "Othergmc", "GMC", D2)).data[0].id;

console.log("Roster");
const seeP1 = (await P1.get("cadets?select=id")).data.map((r) => r.id);
t("POC sees GMC and POC in own detachment", seeP1.includes(g1) && seeP1.includes(p1));
t("POC does not see the other detachment", !seeP1.includes(g2));
t("POC in det 999 does not see det 355", !(await P2.get("cadets?select=id")).data.map((r) => r.id).includes(g1));
const seeCC = (await CC.get("cadets?select=id")).data.map((r) => r.id);
t("commander (all detachments) sees both", seeCC.includes(g1) && seeCC.includes(g2));
t("pending account sees no cadets", (await PEND.get("cadets?select=id")).data.length === 0);
t("POC cannot add a POC cadet", !(await mkc(P1, "Sneaky", "POC", D1)).ok);
t("POC can add a GMC cadet", (await mkc(P1, "Newgmc", "GMC", D1)).ok);
t("POC cannot edit a POC cadet", !(await P1.patch(`cadets?id=eq.${p1}`, { school: "X" })).ok);
t("POC cannot move a GMC cadet to POC", !(await P1.patch(`cadets?id=eq.${g1}`, { tier: "POC" })).ok);
t("POC can edit a GMC cadet", (await P1.patch(`cadets?id=eq.${g1}`, { school: "NEU" })).data?.length === 1);
t("POC cannot add a cadet to another detachment", !(await mkc(P1, "Wrongdet", "GMC", D2)).ok);
const pdel = await P1.del(`cadets?id=eq.${g1b}`);
t("POC cannot delete cadets", !pdel.ok || (pdel.data || []).length === 0);

console.log("Profiles");
// Refused, or nothing changed.
const none = (r) => !r.ok || !(r.data || []).length;
t("user cannot make themselves admin", none(await P1.patch(`profiles?id=eq.${ids.poc1}`, { role: "admin" })));
t("user cannot switch detachment", none(await P1.patch(`profiles?id=eq.${ids.poc1}`, { all_detachments: true })));
t("user cannot rename themselves", none(await P1.patch(`profiles?id=eq.${ids.poc1}`, { display_name: "Lt Col Rivera" })));
t("admin renames an account", (await A.patch(`profiles?id=eq.${ids.poc1}`, { display_name: "Poc One" })).data?.length === 1);
await A.patch(`profiles?id=eq.${ids.cadre1}`, { display_name: "Cadre One" });
t("POC cannot create accounts", !(await P1.rpc("admin_create_user", { p_username: "evil1", p_display_name: "x", p_password: "evilpass1", p_role: "admin", p_detachment: D1 })).ok);
t("POC cannot reset passwords", !(await P1.rpc("admin_set_password", { p_user: ids.cadre1, p_password: "hijacked123" })).ok);
t("admin can change a role", (await A.patch(`profiles?id=eq.${ids.pend}`, { role: "poc" })).data?.length === 1);
await A.patch(`profiles?id=eq.${ids.pend}`, { role: "pending" });
t("admin resets a password", (await A.rpc("admin_set_password", { p_user: ids.poc1b, p_password: "newpass123" })).ok);
let relog = false; try { await login("poc1b", "newpass123"); relog = true; } catch {}
t("new password works", relog);
t("one-detachment admin cannot reset an account elsewhere", !(await A2.rpc("admin_set_password", { p_user: ids.poc1, p_password: "hijacked123" })).ok);
t("one-detachment admin cannot make accounts elsewhere", !(await A2.rpc("admin_create_user", { p_username: "evil2", p_display_name: "x", p_password: "evilpass1", p_role: "admin", p_detachment: D1 })).ok);
t("one-detachment admin cannot make an all-detachments account", !(await A2.rpc("admin_create_user", { p_username: "evil3", p_display_name: "x", p_password: "evilpass1", p_role: "admin", p_detachment: D2, p_all_detachments: true })).ok);
t("one-detachment admin cannot edit accounts elsewhere", none(await A2.patch(`profiles?id=eq.${ids.poc1}`, { display_name: "Hijacked" })));
t("one-detachment admin resets a password at home", (await A2.rpc("admin_set_password", { p_user: ids.poc2, p_password: "newpass456" })).ok);

console.log("Sensitive data (evaluations, notes, discipline)");
const ev = (cid, extra = {}) => ({ cadet_id: cid, evaluator_label: "t", eval_date: "2026-10-01", scores: { "7.1": "green" }, ...extra });
t("cadre evaluates a POC cadet", (await C1.post("evaluations", ev(p1))).ok);
t("POC evaluates a GMC cadet", (await P1.post("evaluations", ev(g1))).ok);
t("POC cannot evaluate a POC cadet", !(await P1.post("evaluations", ev(p1))).ok);
const pe = (await P1.get("evaluations?select=cadet_id")).data.map((r) => r.cadet_id);
t("POC sees GMC evaluations only", pe.includes(g1) && !pe.includes(p1));
const ce = (await C1.get("evaluations?select=cadet_id")).data.map((r) => r.cadet_id);
t("cadre sees all evaluations", ce.includes(g1) && ce.includes(p1));
t("POC cannot write discipline on a POC cadet", !(await P1.post("discipline", { cadet_id: p1, reason: "x", action: "y" })).ok);
t("POC writes discipline on a GMC cadet", (await P1.post("discipline", { cadet_id: g1, reason: "Failed knowledge", action: "Verbal" })).ok);
t("POC cannot file discipline under someone else", !(await P1.post("discipline", { cadet_id: g1, reason: "x", action: "y", entered_by: ids.cadre1 })).ok);
t("POC cannot read POC notes", (await C1.post("cadet_notes", { cadet_id: p1, source: "cadre", body: "secret" })).ok && (await P1.get(`cadet_notes?cadet_id=eq.${p1}`)).data.length === 0);
t("other-detachment POC sees none of it", (await P2.get("evaluations?select=id")).data.length === 0 && (await P2.get("discipline?select=id")).data.length === 0);

console.log("Attendance and PFRA (all staff)");
const evt = (await P1.post("events", { detachment_id: D1, name: "PT 1.1", kind: "PT", event_date: "2026-09-09" })).data[0].id;
t("POC marks a POC cadet's attendance", (await P1.post("attendance", { event_id: evt, cadet_id: p1, status: "present" })).ok);
t("POC marks a GMC cadet unexcused", (await P1.post("attendance", { event_id: evt, cadet_id: g1, status: "unexcused" })).ok);
t("POC cannot mark another detachment's cadet", !(await P1.post("attendance", { event_id: evt, cadet_id: g2, status: "present" })).ok);
t("pending sees no attendance", (await PEND.get("attendance?select=cadet_id")).data.length === 0);
const tst = (await P1.post("pfa_tests", { detachment_id: D1, name: "DPFA 1", test_date: "2026-09-15" })).data[0].id;
t("POC enters a PFRA score for a POC cadet", (await P1.post("pfa_results", { test_id: tst, cadet_id: p1, total: 91.5 })).ok);

console.log("Rankings");
t("a POC cycle that POC could rank is rejected", !(await C1.post("ranking_cycles", { name: "bad", population: "POC", rankers: "staff", detachment_id: D1 })).ok);
t("POC cannot create cycles", !(await P1.post("ranking_cycles", { name: "x", population: "GMC", detachment_id: D1 })).ok);
const pocCy = (await C1.post("ranking_cycles", { name: "POC cycle", population: "POC", rankers: "cadre", detachment_id: D1 })).data[0].id;
const gmcCy = (await C1.post("ranking_cycles", { name: "GMC cycle", population: "GMC", rankers: "staff", show_individual: false, detachment_id: D1 })).data[0].id;
t("POC cannot see the POC cycle", (await P1.get(`ranking_cycles?id=eq.${pocCy}`)).data.length === 0);
t("POC cannot read POC cycle results", !(await P1.rpc("cycle_results", { p_cycle: pocCy })).ok);
t("POC cannot submit to the POC cycle", !(await P1.post("ranking_submissions", { cycle_id: pocCy, ranker_id: ids.poc1, ranker_label: "p", group_label: "g" })).ok);
const sub = async (cl, uid, label, group, order) => {
  const s = (await cl.post("ranking_submissions", { cycle_id: gmcCy, ranker_id: uid, ranker_label: label, group_label: group, status: "submitted", submitted_at: new Date().toISOString() })).data[0];
  const r = await cl.post("ranking_entries", order.map((cid, i) => ({ submission_id: s.id, cadet_id: cid, position: i + 1, note: "note by " + label })));
  return { s, ok: r.ok, err: r.data };
};
const s1 = await sub(P1, ids.poc1, "Fake Name", "Z", [g1, g1b]);
t("POC submits a GMC ranking", s1.ok, JSON.stringify(s1.err));
t("a list is named and grouped from its ranker's account", s1.s.ranker_label === "Poc One" && s1.s.group_label === "A3/A1", JSON.stringify(s1.s));
const s2 = await sub(C1, ids.cadre1, "Cadre One", "Cadre", [g1b, g1]);
t("cadre submits a GMC ranking", s2.ok);
t("POC cannot submit as someone else", !(await P1b.post("ranking_submissions", { cycle_id: gmcCy, ranker_id: ids.cadre1, ranker_label: "x", group_label: "x" })).ok);
t("POC cannot slip a POC cadet into a GMC list", !(await P1.post("ranking_entries", [{ submission_id: s1.s.id, cadet_id: p1, position: 3 }])).ok);
t("POC cannot read another person's entries directly", (await P1b.get(`ranking_entries?submission_id=eq.${s2.s.id}`)).data.length === 0);
t("POC cannot edit another person's list", ((await P1b.patch(`ranking_entries?submission_id=eq.${s2.s.id}`, { position: 99 })).data || []).length === 0);
const rP = (await P1b.rpc("cycle_results", { p_cycle: gmcCy })).data;
t("hidden cycle: POC sees combined data", Array.isArray(rP) && rP.length === 4);
t("hidden cycle: POC sees 'Ranker n' instead of names", rP.every((r) => /^Ranker \d+$/.test(r.ranker_label)), JSON.stringify(rP.map((r) => r.ranker_label)));
t("hidden cycle: no list ids or notes from other people", rP.every((r) => r.note === null && r.submission_id !== s1.s.id && r.submission_id !== s2.s.id));
const rOwn = (await P1.rpc("cycle_results", { p_cycle: gmcCy })).data;
t("hidden cycle: you still see your own name", rOwn.some((r) => r.ranker_label === "Poc One" && r.is_me));
const rC = (await C1.rpc("cycle_results", { p_cycle: gmcCy })).data;
t("cadre sees real names", rC.some((r) => r.ranker_label === "Cadre One") && rC.some((r) => r.ranker_label === "Poc One"));
await C1.patch(`ranking_cycles?id=eq.${gmcCy}`, { status: "closed" });
t("closed cycle: lists are locked", ((await P1.patch(`ranking_entries?submission_id=eq.${s1.s.id}`, { position: 5 })).data || []).length === 0);
t("closed cycle: a list can't be deleted", none(await P1.del(`ranking_submissions?id=eq.${s1.s.id}`)));
t("other detachment cannot see the cycle", (await P2.get("ranking_cycles?select=id")).data.length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
