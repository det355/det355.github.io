// The math: combined rankings, attendance, PFRA and evaluation summaries.
import { mean, median, sdev, spearman, rng, by, num } from "./util.js";

// =====================================================================
// Rankings (same method as the original Detachment Rankings Board)
// =====================================================================
// rows: from cycle_results(). eligible: ids of cadets in the cycle.
// Each list is stretched to the full field before averaging: position p of a list
// with n names in a field of N cadets becomes 1 + (p - 1) * (N - 1) / (n - 1).
export function aggregate(rows, eligible, opts = {}) {
  const weight = opts.weight || "ranker";
  const elig = new Set(eligible);
  const subs = new Map();
  for (const r of rows) {
    let s = subs.get(r.submission_id);
    if (!s) { s = { id: r.submission_id, name: r.ranker_label, group: r.group_label, isMe: r.is_me, status: r.status, ent: [], notes: {} }; subs.set(r.submission_id, s); }
    if (r.note) s.notes[r.cadet_id] = r.note;
    if (r.position != null && elig.has(r.cadet_id)) s.ent.push({ cid: r.cadet_id, rv: Number(r.position) });
  }
  const all = [...subs.values()];
  const rankers = all.filter((s) => s.status === "submitted" && s.ent.length);
  const rankedIds = [...new Set(rankers.flatMap((r) => r.ent.map((e) => e.cid)))];
  const N = rankedIds.length;
  rankers.forEach((r) => {
    r.ent.sort((a, b) => a.rv - b.rv);
    r.pos = {}; r.raw = {};
    let i = 0;
    while (i < r.ent.length) {
      let j = i; while (j + 1 < r.ent.length && r.ent[j + 1].rv === r.ent[i].rv) j++;
      for (let k = i; k <= j; k++) { r.pos[r.ent[k].cid] = (i + j) / 2 + 1; r.raw[r.ent[k].cid] = r.ent[k].rv; }
      i = j + 1;
    }
    r.n = r.ent.length; r.list = r.ent.map((e) => e.cid);
  });
  const groups = [...new Set(rankers.map((r) => r.group))].sort((a, b) => rankers.filter((r) => r.group === b).length - rankers.filter((r) => r.group === a).length || a.localeCompare(b));
  rankers.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.name.localeCompare(b.name));
  rankers.forEach((r, i) => (r.key = "r" + i));
  const RK = Object.fromEntries(rankers.map((r) => [r.key, r]));

  const SC = {};
  rankedIds.forEach((id) => (SC[id] = {}));
  rankers.forEach((r) => { for (const cid in r.pos) SC[cid][r.key] = r.n > 1 ? 1 + ((r.pos[cid] - 1) * (N - 1)) / (r.n - 1) : 1; });

  const avgOf = (id, pick) => {
    const e = Object.entries(SC[id]).filter(([k]) => !pick || pick.has(k));
    if (!e.length) return null;
    if (weight === "ranker") return mean(e.map((x) => x[1]));
    const g = {};
    e.forEach(([k, v]) => (g[RK[k].group] = g[RK[k].group] || []).push(v));
    return mean(Object.values(g).map(mean));
  };
  const M = {};
  rankedIds.forEach((id) => {
    const v = Object.values(SC[id]);
    const gm = {};
    groups.forEach((g) => { const gv = Object.entries(SC[id]).filter(([k]) => RK[k].group === g).map((x) => x[1]); if (gv.length) gm[g] = mean(gv); });
    M[id] = { avg: avgOf(id), med: median(v), sd: sdev(v), min: Math.min(...v), max: Math.max(...v), n: v.length, gm };
  });
  const order = [...rankedIds].sort((a, b) => M[a].avg - M[b].avg || M[a].med - M[b].med || a.localeCompare(b));
  order.forEach((id, i) => (M[id].rank = i + 1));

  // Disagreements: one placement against the average of everyone else.
  const devs = [], DEV = {};
  rankers.forEach((r) => r.list.forEach((cid) => {
    const o = Object.entries(SC[cid]).filter(([k]) => k !== r.key).map((x) => x[1]);
    if (!o.length) return;
    const rest = mean(o);
    const d = { rk: r.key, cid, raw: r.raw[cid], s: SC[cid][r.key], rest, diff: SC[cid][r.key] - rest };
    devs.push(d); DEV[r.key + "|" + cid] = d;
  }));
  const agree = {};
  rankers.forEach((r) => { const d = devs.filter((x) => x.rk === r.key); agree[r.key] = spearman(d.map((x) => x.s), d.map((x) => x.rest)); });

  // Likely rank: re-rank 400 times drawing rankers with replacement; keep the middle 80%.
  const B = opts.boot == null ? 400 : opts.boot;
  if (rankers.length >= 2 && B > 0) {
    const out = {}; rankedIds.forEach((id) => (out[id] = []));
    const rand = rng(355);
    for (let b = 0; b < B; b++) {
      const pick = []; for (let i = 0; i < rankers.length; i++) pick.push(rankers[Math.floor(rand() * rankers.length)].key);
      const avg = {};
      rankedIds.forEach((id) => {
        let vals;
        if (weight === "ranker") vals = pick.map((k) => SC[id][k]).filter((v) => v != null);
        else { const g = {}; pick.forEach((k) => { const v = SC[id][k]; if (v != null) (g[RK[k].group] = g[RK[k].group] || []).push(v); }); vals = Object.values(g).map(mean); }
        avg[id] = vals.length ? mean(vals) : M[id].avg;
      });
      rankedIds.slice().sort((a, b) => avg[a] - avg[b] || M[a].rank - M[b].rank).forEach((id, i) => out[id].push(i + 1));
    }
    rankedIds.forEach((id) => { const a = out[id].sort((x, y) => x - y); M[id].lo = a[Math.floor(0.1 * (a.length - 1))]; M[id].hi = a[Math.ceil(0.9 * (a.length - 1))]; });
  } else rankedIds.forEach((id) => { M[id].lo = M[id].hi = M[id].rank; });

  // Thirds by position
  const a = Math.ceil(N / 3), b2 = a + Math.ceil((N - a) / 2);
  const thirdOf = {};
  order.forEach((id, i) => (thirdOf[id] = i < a ? 0 : i < b2 ? 1 : 2));

  const notes = {};
  all.forEach((s) => { for (const cid in s.notes) (notes[cid] = notes[cid] || []).push({ by: s.name, group: s.group, text: s.notes[cid], draft: s.status !== "submitted" }); });

  return { N, rankers, RK, groups, SC, M, order, devs, DEV, agree, thirdOf, notes, unranked: eligible.filter((id) => !SC[id]), drafts: all.filter((s) => s.status !== "submitted") };
}
export const THIRDS = ["Top third", "Middle third", "Bottom third"];

// =====================================================================
// Attendance
// =====================================================================
// The five statuses staff can pick. The last three are old values the database still allows;
// 20261209000000_attendance_five.sql turns any that exist into Present or Excused.
export const ATT = {
  present: { label: "Present", short: "P", cls: "a-p" },
  late: { label: "Late", short: "Late", cls: "a-l" },
  excused: { label: "Excused", short: "Exc", cls: "a-e" },
  pending: { label: "Pending", short: "Pnd", cls: "a-pe" },
  unexcused: { label: "Unexcused", short: "Unx", cls: "a-u" },
  alt_pt: { label: "Present", short: "P", cls: "a-p" },
  made_up: { label: "Excused", short: "Exc", cls: "a-e" },
  not_required: { label: "Excused", short: "Exc", cls: "a-e" },
};
export const ATT_ORDER = ["present", "late", "excused", "pending", "unexcused"];
// Late still counts as there.
export const ATTENDED = new Set(["present", "late", "alt_pt"]);

export function eventApplies(ev, cadet) {
  return !ev.required_levels || !ev.required_levels.length || ev.required_levels.includes(cadet.as_level);
}
// Percent = attended (present or late) / (attended + unexcused). Excused and pending are left out,
// which matches the F2026 tracker's PT % and LLAB % columns.
export function attendanceStats(cadet, events, attByKey, upTo) {
  const out = { PT: { att: 0, unx: 0, exc: 0, pend: 0, missing: 0 }, LLAB: { att: 0, unx: 0, exc: 0, pend: 0, missing: 0 }, Other: { att: 0, unx: 0, exc: 0, pend: 0, missing: 0 } };
  for (const ev of events) {
    if (upTo && ev.event_date > upTo) continue;
    if (!ev.counts || !eventApplies(ev, cadet)) continue;
    const a = attByKey[ev.id + "|" + cadet.id];
    const k = out[ev.kind] || out.Other;
    if (!a) { k.missing++; continue; }
    if (ATTENDED.has(a.status)) k.att++;
    else if (a.status === "unexcused") k.unx++;
    else if (a.status === "excused" || a.status === "made_up" || a.status === "not_required") k.exc++;
    else if (a.status === "pending") k.pend++;
  }
  for (const k of Object.values(out)) { const d = k.att + k.unx; k.pct = d ? k.att / d : null; }
  return out;
}
export const attKey = (rows) => Object.fromEntries(rows.map((a) => [a.event_id + "|" + a.cadet_id, a]));

// Below the attendance goal, as the percentage shows it: 89.6% shows as 90% and meets a 90% goal.
export const belowGoal = (v, goal) => v != null && Math.round(v * 100) < Math.round(goal * 100);

// Ladder: the action for a count of unexcused absences (highest rung at or below the count).
export function ladderAction(ladder, n) {
  if (!n) return null;
  const rungs = [...ladder].sort((a, b) => a.n - b.n);
  let hit = null;
  for (const r of rungs) if (n >= r.n) hit = r;
  return hit;
}

// =====================================================================
// PFRA
// =====================================================================
const DONE = /^(complete|completed|pass|passed|fail|failed|done)$/i;
export function pfaTotal(r) {
  if (!r) return null;
  if (r.status && !DONE.test(String(r.status).trim())) return null;
  const parts = [r.waist_pts, r.pushup_pts, r.situp_pts, r.run_pts].map(num);
  if (parts.every((v) => v != null)) return Math.round(parts.reduce((s, v) => s + v, 0) * 10) / 10;
  return num(r.total);
}
// One row per cadet: scores by test, first and latest complete, change.
export function pfaSummary(cadets, tests, results) {
  const T = [...tests].sort(by((t) => (t.test_date || "9999") + t.name));
  const map = {};
  results.forEach((r) => (map[r.test_id + "|" + r.cadet_id] = r));
  const out = {};
  cadets.forEach((c) => {
    const recs = T.map((t) => map[t.id + "|" + c.id] || null);
    const sc = recs.map(pfaTotal);
    const fi = sc.findIndex((v) => v != null);
    let li = -1; sc.forEach((v, i) => { if (v != null) li = i; });
    out[c.id] = { recs, sc, fi, li, first: fi >= 0 ? sc[fi] : null, latest: li >= 0 ? sc[li] : null, latestTest: li >= 0 ? T[li] : null, delta: li > fi && fi >= 0 ? sc[li] - sc[fi] : null };
  });
  return { tests: T, by: out };
}

// =====================================================================
// Evaluations
// =====================================================================
export const RATING = {
  green: { label: "Green", short: "G", desc: "Meets standard", cls: "r-g" },
  yellow: { label: "Yellow", short: "Y", desc: "Developing", cls: "r-y" },
  red: { label: "Red", short: "R", desc: "Does not meet standard", cls: "r-r" },
  not_observed: { label: "Not observed", short: "NO", desc: "Not observed", cls: "r-n" },
};
export const FOLLOW = { none: "No follow-up required", developmental: "Developmental follow-up recommended", significant: "Significant follow-up recommended" };

// Suggested overall color when the evaluator leaves it blank (and for imported forms):
// any red, or significant follow-up -> red; a yellow in a trait, 3+ yellows, or developmental follow-up -> yellow.
export function suggestOverall(ev, items) {
  const sc = ev.scores || {};
  const vals = Object.entries(sc).filter(([, v]) => v && v !== "not_observed");
  if (!vals.length) return null;
  if (vals.some(([, v]) => v === "red") || ev.follow_up === "significant") return "red";
  const traits = new Set((items || []).filter((i) => i.kind === "trait").map((i) => i.code));
  const yellows = vals.filter(([, v]) => v === "yellow");
  if (yellows.length >= 3 || yellows.some(([k]) => traits.has(k)) || ev.follow_up === "developmental") return "yellow";
  return "green";
}
export const overallOf = (ev, items) => ev.overall || suggestOverall(ev, items);

// Latest overall color per cadet among evaluations on or before a date (or within a window).
export function latestColors(evals, items, { from, to } = {}) {
  const out = {};
  [...evals].sort(by((e) => e.eval_date + e.created_at)).forEach((e) => {
    if (from && e.eval_date < from) return;
    if (to && e.eval_date > to) return;
    const o = overallOf(e, items);
    if (o) out[e.cadet_id] = { color: o, ev: e };
  });
  return out;
}
