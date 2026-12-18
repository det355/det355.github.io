// Import existing spreadsheets: attendance tracker, PFA scores, ranking CSVs, LLAB form responses, roster.
import { sb, S, need, stale, T, ok, isCadre, defaultDet, multiDet, canSeeSensitive } from "../lib/data.js";
import { esc, toast, parseCSV, hkey, cleanName, splitName, matchCadet, toISODate, num, normAS, tierFor, plural, uniq, listAnd } from "../lib/util.js";
import { pageHead, readWorkbook } from "../lib/ui.js";
import { canMarkAttendance, attendanceWho } from "../lib/duties.js";
import { eligible } from "./rankings.js";

const KINDS = [
  ["tracker", "Attendance tracker", "The F2026 Attendance Tracker workbook (.xlsx): cadets grouped under school names, an EVENT row and a DATE row. Adds missing cadets with their school, every event, and every mark."],
  ["pfa", "PFRA scores", "The PFA scores template (.csv or .xlsx): test, date, last_name, first_name, as_level, reps, points. Adds tests and scores, fills in AS levels and first names, and adds missing cadets."],
  ["rankings", "Ranking lists", "One or more rankings template CSVs (ranker, group, rank, cadet, notes). Each list goes into a ranking cycle as an imported list. Rows with notes but no rank become cadet notes."],
  ["evals", "LLAB evaluation form", "GMC LLAB Performance Evaluation (Responses) from Google Forms (.xlsx or .csv)."],
  ["roster", "Roster", "Any CSV or sheet with last_name and first_name columns, and optionally as_level, school, flight, status."],
];
const TABLES = ["cadets", "events", "attendance", "org_positions", "det_settings", "pfa_tests", "pfa_results", "ranking_cycles", "ranking_submissions", "evaluations", "eval_items", "cadet_notes"];
let kind = "tracker";
// What the Import button writes, e.g. "312 marks, 3 new events and 2 new cadets": the first count always, the rest when there are any.
const writes = (first, ...more) => listAnd([first, ...more.filter(([n]) => n).map(([n, s]) => plural(n, s))]);

export async function render(el) {
  await need(...TABLES);
  let files = [], seq = 0;
  // Reads the chosen file(s) into a preview. Runs again when the detachment changes.
  const parse = async () => {
    const prev = el.querySelector("#prev"), my = ++seq;
    if (!files.length) return;
    prev.innerHTML = `<p class="mut">Reading…</p>`;
    try {
      await need(...TABLES);
      const det = multiDet() ? Number(el.querySelector("#det").value) : defaultDet();
      const plan = await PARSERS[kind](files, det);
      if (my === seq) preview(prev, plan, () => { files = []; el.querySelector("#file").value = ""; });
    } catch (x) { console.error(x); if (my === seq) prev.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  };
  const draw = () => {
    el.innerHTML = pageHead("Import", "Bring in the spreadsheets you already keep. Nothing saves until you check the preview and press Import.", "",
    "<p>Importing the same file twice updates marks and scores instead of doubling them.</p>") +
      `<div class="grid2" style="grid-template-columns:minmax(0,320px) minmax(0,1fr)"><div class="panel">${KINDS.map(([k, l, d]) => `<label class="check" style="display:flex;align-items:flex-start;margin:0 0 14px"><input type="radio" name="kind" value="${k}"${k === kind ? " checked" : ""} style="margin-top:4px"><span><b>${l}</b><br><span class="mut small">${d}</span></span></label>`).join("")}
        <p class="note">Suggested order the first time: attendance tracker, then PFRA (it sets AS levels, which decide GMC or POC), then rankings and evaluations.</p></div>
        <div class="panel"><div class="toolbar"><input type="file" id="file" ${kind === "rankings" ? "multiple" : ""} accept=".csv,.xlsx,.xls,.tsv"></div>
        ${multiDet() ? `<label class="f" style="max-width:240px;margin-bottom:12px">Into detachment<select id="det">${S.dets.map((d) => `<option value="${d.id}"${d.id === defaultDet() ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select></label>` : ""}
        <div id="prev"><p class="mut">Choose a file to see what will be imported.</p></div></div></div>`;
    el.querySelectorAll("input[name=kind]").forEach((r) => (r.onchange = () => { kind = r.value; files = []; seq++; draw(); }));
    el.querySelector("#file").onchange = (e) => { files = [...e.target.files]; parse(); };
    el.querySelector("#det")?.addEventListener("change", parse);
  };
  draw();
}

// ---------- file reading ----------
async function readRows(file) {
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return [{ name: file.name, rows: parseCSV(await file.text()) }];
  const { X, wb } = await readWorkbook(file);
  return wb.SheetNames.map((n) => ({ name: n, rows: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }).map((r) => r.map((v) => (v instanceof Date ? v : v == null ? "" : v))) }));
}
// The first sheet without "#" comment rows. Its first row is the header.
async function sheet(file) {
  const rows = (await readRows(file))[0].rows.filter((r) => !str(r[0]).startsWith("#"));
  if (!rows.length) throw new Error(`${file.name} is empty.`);
  return rows;
}
const str = (v) => (v instanceof Date ? toISODate(v) : String(v == null ? "" : v)).trim();
const findCol = (head, names) => { const hk = head.map(hkey); return hk.findIndex((h) => names.includes(h)); };
const cadetsIn = (det) => T("cadets").filter((c) => c.detachment_id === det);
// A run time typed as 12:34 in Excel becomes a time cell (12 h 34 min): read it back as minutes and seconds.
function runTime(v) {
  if (!(v instanceof Date)) return str(v) || null;
  const t = Math.round(v.getHours() * 3600 + v.getMinutes() * 60 + v.getSeconds() + v.getMilliseconds() / 1000);
  const [a, b] = t < 3600 || t % 60 ? [Math.floor(t / 60), t % 60] : [Math.floor(t / 3600), (t / 60) % 60];
  return `${a}:${String(b).padStart(2, "0")}`;
}
// Only cadre can change a POC cadet or move one into POC; the database refuses anyone else.
const cadreOnly = (c, tier = c.tier) => !isCadre() && (c.tier !== "GMC" || tier !== "GMC");

// Matches names to the detachment's cadets and collects the new ones to add.
// find() gives the cadet, null for a new name, or false when the name fits more than one cadet (that row is skipped and listed).
function resolver(det) {
  const pool = cadetsIn(det), created = [], unsure = new Set(), fuzzy = new Set();
  return {
    pool, created,
    find(raw, opt = {}) {
      const m = matchCadet(raw, pool, opt);
      if (m.cadet) {
        if (m.how !== "exact") fuzzy.add(`${raw.trim()} → ${m.cadet.last_name}${m.cadet.first_name ? ", " + m.cadet.first_name : ""}`);
        return m.cadet;
      }
      if (m.candidates.length) { unsure.add(raw.trim()); return false; }
      return null;
    },
    add(c) { const n = { ...c, _new: true, id: "new:" + created.length, detachment_id: det }; created.push(n); pool.push(n); return n; },
    report: () => ({ unsure: [...unsure], fuzzy: [...fuzzy] }),
  };
}

// ---------- parsers: each returns {summary, run()} and what the preview should list ----------
const PARSERS = {
  async tracker(files, det) {
    if (!canMarkAttendance(det)) throw new Error(`Only ${attendanceWho(det)} can change attendance, so the tracker can't be imported from your account.`);
    const sheets = await readRows(files[0]);
    const sh = sheets.find((s) => s.rows.some((r) => str(r[0]).toUpperCase() === "EVENT")) || sheets[0];
    const R = sh.rows;
    const ei = R.findIndex((r) => str(r[0]).toUpperCase() === "EVENT");
    if (ei < 0) throw new Error("Couldn't find the EVENT row. Is this the attendance tracker?");
    const di = R.findIndex((r, i) => i > ei && str(r[0]).toUpperCase() === "DATE");
    const cols = [];
    R[ei].forEach((v, j) => { if (j > 0 && str(v) && !/%$/.test(str(v))) cols.push({ j, name: str(v).replace(/\s+/g, " "), date: di >= 0 ? toISODate(R[di][j]) : null }); });
    const evCols = cols.filter((c) => c.date);
    const res = resolver(det), fill = {}, left = [];
    const MAP = { present: "present", late: "late", "alt pt": "present", excused: "excused", "excused (made up)": "excused", "made up": "excused", unexcused: "unexcused", pending: "pending" };
    let school = null; const marks = [], seen = [];
    for (let i = (di >= 0 ? di : ei) + 1; i < R.length; i++) {
      const name = str(R[i][0]); if (!name) continue;
      const vals = evCols.map((c) => str(R[i][c.j]).toLowerCase());
      if (!vals.some(Boolean) && !name.includes(",")) { school = name; continue; }
      if (/^(present|unexcused|excused|pending)/i.test(name)) continue;
      let { last, first } = splitName(name);
      if (!name.includes(",") && name.includes(" ")) { const p = cleanName(name).split(/\s+/); last = p[0]; first = p.slice(1).join(" "); }
      let c = res.find(`${last}, ${first}`, { first });
      if (c === false) continue;
      if (!c) c = res.add({ last_name: cleanName(last), first_name: first, school, tier: "GMC" });
      else if (!c._new && !c.school && school) { if (cadreOnly(c)) left.push(c); else (fill[school] ||= []).push(c.id); }
      seen.push(c);
      evCols.forEach((col, k) => { const st = MAP[vals[k]]; if (st) marks.push({ col, c, status: st }); });
    }
    const exist = T("events").filter((e) => e.detachment_id === det);
    const kindOf = (n) => (/llab|flx/i.test(n) ? "LLAB" : /\bpt\b|pt\s*\d|pfra|dpfa|curtis/i.test(n) ? "PT" : "Other");
    const newEvents = evCols.filter((c) => !exist.some((e) => e.name.toLowerCase() === c.name.toLowerCase() && e.event_date === c.date));
    const count = new Map();
    marks.forEach((m) => count.set(m.col, (count.get(m.col) || 0) + 1));
    // One mark per cadet and event, as run() saves them.
    const nMarks = new Set(marks.map((m) => m.col.name.toLowerCase() + "|" + m.col.date + "|" + m.c.id)).size;
    return {
      summary: [`${plural(seen.length, "cadet")} found (${res.created.length} new, added with their school)`, `${plural(evCols.length, "event")} (${newEvents.length} new)`, `${plural(nMarks, "attendance mark")}`],
      writes: writes(plural(nMarks, "mark"), [newEvents.length, "new event"], [res.created.length, "new cadet"]),
      newCadets: res.created, ...res.report(), left,
      table: [["Event", "Date", "Type", "Marks"], ...evCols.map((c) => [c.name, c.date, kindOf(c.name), count.get(c) || 0])],
      async run(log) {
        const ids = await createCadets(res.created, log);
        for (const [school, list] of Object.entries(fill)) ok(await sb.from("cadets").update({ school }).in("id", list));
        const evId = {};
        exist.forEach((e) => (evId[e.name.toLowerCase() + "|" + e.event_date] = e.id));
        if (newEvents.length) {
          const ins = ok(await sb.from("events").insert(newEvents.map((c) => ({ detachment_id: det, name: c.name, kind: kindOf(c.name), event_date: c.date }))).select());
          ins.forEach((e) => (evId[e.name.toLowerCase() + "|" + e.event_date] = e.id));
        }
        log(`Events ready.`);
        const rows = Object.values(Object.fromEntries(marks.map((m) => { const r = { event_id: evId[m.col.name.toLowerCase() + "|" + m.col.date], cadet_id: ids(m.c), status: m.status, updated_by: S.me.id }; return [r.event_id + "|" + r.cadet_id, r]; })));
        for (let i = 0; i < rows.length; i += 500) ok(await sb.from("attendance").upsert(rows.slice(i, i + 500), { onConflict: "event_id,cadet_id" }));
        log(`${plural(rows.length, "mark")} saved.`);
      },
    };
  },

  async pfa(files, det) {
    const rows = await sheet(files[0]);
    const head = rows[0];
    const col = (n) => findCol(head, n);
    const ix = { test: col(["test", "test_name"]), date: col(["date", "test_date"]), last: col(["last_name", "last", "cadet", "name"]), first: col(["first_name", "first"]), as: col(["as_level", "as"]), push: col(["pushup_reps", "pushups", "push_ups"]), sit: col(["situp_reps", "situps", "sit_ups"]), run: col(["run_time", "run"]), wth: col(["waist_height_pts", "wthr_pts", "wth_pts", "waist_pts"]), pp: col(["pushup_pts", "push_pts"]), sp: col(["situp_pts", "sit_pts"]), rp: col(["run_pts"]), total: col(["total_pts", "total", "score", "composite"]), status: col(["status"]), notes: col(["notes", "note"]) };
    if (ix.test < 0 || ix.last < 0) throw new Error("Needs at least test and last_name columns.");
    const g = (r, i) => (i < 0 ? "" : str(r[i]));
    const res = resolver(det), left = [];
    let lt = "", ld = ""; const recs = [], updates = new Map();
    rows.slice(1).forEach((r) => {
      let t = g(r, ix.test), d = g(r, ix.date);
      if (!t) { t = lt; if (!d) d = ld; } else if (!d && t === lt) d = ld;
      lt = t; ld = d;
      const last = cleanName(g(r, ix.last)); if (!last || !t) return;
      const first = g(r, ix.first), as = normAS(g(r, ix.as));
      let c = res.find(last, { first, as_level: as });
      if (c === false) return;
      if (!c) c = res.add({ last_name: last, first_name: first, as_level: as, tier: tierFor(as) });
      else if (!c._new && ((as && c.as_level !== as) || (first && !c.first_name))) {
        // GMC or POC follows the AS level only when the AS level changes, so a tier cadre set by hand stays.
        const u = { as_level: as || c.as_level, first_name: c.first_name || first, tier: as && as !== c.as_level ? tierFor(as) : c.tier };
        if (cadreOnly(c, u.tier)) left.push(c); else updates.set(c.id, { c, u });
      }
      recs.push({ test: t, date: toISODate(d), c, row: { status: g(r, ix.status) || "Complete", pushups: num(g(r, ix.push)), situps: num(g(r, ix.sit)), run_time: runTime(ix.run < 0 ? "" : r[ix.run]), waist_pts: num(g(r, ix.wth)), pushup_pts: num(g(r, ix.pp)), situp_pts: num(g(r, ix.sp)), run_pts: num(g(r, ix.rp)), total: num(g(r, ix.total)), note: g(r, ix.notes) || null } });
    });
    const tests = uniq(recs.map((x) => x.test + "|" + (x.date || "")));
    const moved = [...updates.values()].filter(({ c, u }) => c.tier !== u.tier).length;
    const nScores = new Set(recs.map((x) => x.test + "|" + (x.date || "") + "|" + x.c.id)).size;
    return {
      writes: writes(plural(nScores, "score"), [res.created.length, "new cadet"], [updates.size, "cadet update"]),
      summary: [`${plural(tests.length, "test")}: ${tests.map((t) => t.split("|")[0]).join(", ")}`, `${plural(nScores, "score")}`, `${res.created.length} new cadets`, `${updates.size} existing cadets get an AS level or first name${moved ? ` (${moved} move between GMC and POC)` : ""}`],
      newCadets: res.created, ...res.report(), left,
      async run(log) {
        const ids = await createCadets(res.created, log);
        for (const [id, { u }] of updates) ok(await sb.from("cadets").update(u).eq("id", id));
        if (updates.size) log(`${updates.size} cadets updated.`);
        const exist = T("pfa_tests").filter((t) => t.detachment_id === det);
        const tid = {};
        for (const k of tests) {
          const [name, date] = k.split("|");
          let t = exist.find((x) => x.name === name && (x.test_date || "") === date);
          if (!t) t = ok(await sb.from("pfa_tests").insert({ detachment_id: det, name, test_date: date || null, official: /pfra/i.test(name) && !/dpf/i.test(name) }).select().single());
          tid[k] = t.id;
        }
        const rows = recs.map((x) => ({ test_id: tid[x.test + "|" + (x.date || "")], cadet_id: ids(x.c), ...x.row, updated_by: S.me.id }));
        const dedup = Object.values(Object.fromEntries(rows.map((r) => [r.test_id + r.cadet_id, r])));
        for (let i = 0; i < dedup.length; i += 500) ok(await sb.from("pfa_results").upsert(dedup.slice(i, i + 500), { onConflict: "test_id,cadet_id" }));
        log(`${plural(dedup.length, "score")} saved.`);
      },
    };
  },

  async rankings(files, det) {
    const lists = [], unmatched = new Set();
    const cycles = T("ranking_cycles").filter((c) => !c.detachment_id || c.detachment_id === det);
    for (const f of files) {
      const rows = await sheet(f);
      const head = rows[0];
      const ix = { ranker: findCol(head, ["ranker", "ranked_by", "evaluator", "author"]), group: findCol(head, ["group", "submission", "directorate"]), rank: findCol(head, ["rank", "position", "place"]), cadet: findCol(head, ["cadet", "cadet_last_name", "cadet_name", "name"]), notes: findCol(head, ["notes", "note", "comments", "comment", "feedback", "observations"]) };
      if (ix.cadet < 0) throw new Error(`${f.name}: no cadet column.`);
      let lr = "", lg = ""; const base = f.name.replace(/\.[^.]+$/, "").replace(/^rankings_/, "");
      rows.slice(1).forEach((r) => {
        const own = ix.ranker >= 0 ? str(r[ix.ranker]) : ""; const rk = own || lr || base;
        let gr = ix.group >= 0 ? str(r[ix.group]) : ""; if (!gr) gr = rk === lr && lg ? lg : rk; lr = rk; lg = gr;
        const name = str(r[ix.cadet]); if (!name) return;
        const pos = ix.rank >= 0 ? num(r[ix.rank]) : null, note = ix.notes >= 0 ? str(r[ix.notes]) : "";
        const key = rk + "|" + gr;
        let L = lists.find((x) => x.key === key); if (!L) { L = { key, ranker: cleanName(rk), group: gr, rows: [] }; lists.push(L); }
        L.rows.push({ name, pos, note });
      });
    }
    const hasRank = (L) => L.rows.some((r) => r.pos != null);
    const ranked = lists.filter(hasRank), noteOnly = lists.filter((L) => !hasRank(L));
    return {
      summary: [`${plural(ranked.length, "ranked list")}: ${ranked.map((L) => `${L.ranker} (${L.rows.filter((r) => r.pos != null).length})`).join(", ")}`, `${noteOnly.length ? plural(noteOnly.reduce((a, L) => a + L.rows.length, 0), "note") + " without a rank (" + noteOnly.map((L) => L.ranker).join(", ") + ")" : "No notes-only files"}`],
      // The database only takes imported lists from cadre.
      blocked: !ranked.length ? "" : !isCadre() ? "Only cadre can import ranked lists. Files of notes without ranks you can still import." : !cycles.length ? "Create a ranking cycle on the Rankings page first, then come back." : "",
      extra: ranked.length && cycles.length ? `<label class="f" style="max-width:420px;margin:10px 0">Ranking cycle<select id="cyc">${cycles.map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.population)})</option>`).join("")}</select></label>` : "",
      async run(log, root) {
        const cy = ranked.length ? T("ranking_cycles").find((c) => c.id === root.querySelector("#cyc").value) : null;
        const pool = cy && (eligible(cy).length ? T("cadets").filter((c) => c.tier === cy.population && (!cy.detachment_id || c.detachment_id === cy.detachment_id)) : cadetsIn(det));
        for (const L of ranked) {
          const old = T("ranking_submissions").find((s) => s.cycle_id === cy.id && !s.ranker_id && s.ranker_label === L.ranker && s.group_label === L.group);
          if (old) ok(await sb.from("ranking_submissions").delete().eq("id", old.id));
          const s = ok(await sb.from("ranking_submissions").insert({ cycle_id: cy.id, ranker_id: null, ranker_label: L.ranker, group_label: L.group, status: "submitted", submitted_at: new Date().toISOString() }).select().single());
          const ents = {}; const miss = [];
          L.rows.forEach((r) => { const c = matchCadet(r.name, pool).cadet; if (!c) { miss.push(r.name); return; } if (!ents[c.id] || (ents[c.id].position == null && r.pos != null)) ents[c.id] = { submission_id: s.id, cadet_id: c.id, position: r.pos, note: r.note || null }; });
          if (Object.keys(ents).length) ok(await sb.from("ranking_entries").insert(Object.values(ents)));
          log(`${L.ranker}: ${Object.keys(ents).length} cadets${miss.length ? `; not matched: ${miss.join(", ")}` : ""}`);
        }
        const all = cadetsIn(det).filter(canSeeSensitive);
        const existing = new Set(T("cadet_notes").map((n) => n.cadet_id + "|" + n.source + "|" + n.body));
        const nrows = [];
        noteOnly.forEach((L) => L.rows.forEach((r) => { const c = matchCadet(r.name, all).cadet; if (!c || !r.note) { if (!c) unmatched.add(r.name); return; } const k = c.id + "|" + L.ranker + "|" + r.note; if (!existing.has(k)) { existing.add(k); nrows.push({ cadet_id: c.id, source: L.ranker, body: r.note, author_id: S.me.id }); } }));
        if (nrows.length) ok(await sb.from("cadet_notes").insert(nrows));
        log(`${plural(nrows.length, "note")} added${unmatched.size ? `; not matched: ${[...unmatched].join(", ")}` : ""}.`);
      },
    };
  },

  async evals(files, det) {
    const R = await sheet(files[0]);
    const head = R[0].map(str);
    const find = (re) => head.findIndex((h) => re.test(h));
    const items = T("eval_items");
    const ix = { ev: find(/^evaluator/i), date: find(/^date$/i), event: find(/llab|training event/i), sq: find(/^squadron/i), cadet: find(/cadet being evaluated/i), cls: find(/classification/i), sobs: find(/primary sob/i), well: find(/particularly well/i), focus: find(/focus on developing/i), fu: find(/follow-up/i), add: find(/additional comments/i), ts: find(/timestamp/i) };
    if (ix.cadet < 0) throw new Error("Couldn't find 'Cadet Being Evaluated'. Is this the form responses sheet?");
    const scoreCols = [];
    head.forEach((h, j) => {
      const m = h.match(/\[(\d+\.\d+)/); if (m) { scoreCols.push({ j, code: m[1] }); return; }
      const t = items.find((i) => i.kind === "trait" && h.trim().toLowerCase() === i.code.toLowerCase()); if (t) scoreCols.push({ j, code: t.code });
    });
    const commentCols = head.map((h, j) => ({ h, j })).filter((x) => /— comments|- comments/i.test(x.h)).map((x) => ({ j: x.j, code: x.h.split(/\s[—-]\s/)[0].trim() }));
    const rate = (v) => { const s = str(v).toLowerCase(); return s.includes("green") ? "green" : s.includes("yellow") ? "yellow" : s.includes("red") ? "red" : s.includes("not observed") || s.includes("purple") ? "not_observed" : null; };
    const fu = (v) => { const s = str(v).toLowerCase(); return s.startsWith("significant") ? "significant" : s.startsWith("developmental") ? "developmental" : "none"; };
    const evalr = (v) => { const s = cleanName(str(v)); if (!s) return "Unknown"; const p = splitName(s); if (str(v).includes(",") || /^[cb]\//i.test(str(v))) return "C/" + p.last; const w = s.split(/\s+/); return "C/" + w[w.length - 1]; };
    const res = resolver(det), out = [], miss = [], left = [];
    R.slice(1).forEach((r) => {
      const name = str(r[ix.cadet]); if (!name) return;
      const as = ix.cls >= 0 ? normAS(str(r[ix.cls])) : null;
      const c = res.find(name, { as_level: as });
      if (!c) { if (c === null) miss.push(name); return; }
      if (!canSeeSensitive(c)) { left.push(c); return; }
      const scores = {}, comments = {};
      scoreCols.forEach(({ j, code }) => { const v = rate(r[j]); if (v) scores[code] = v; });
      commentCols.forEach(({ j, code }) => { const v = str(r[j]); if (v) comments[code] = v; });
      const d = toISODate(r[ix.date]) || (ix.ts >= 0 ? toISODate(r[ix.ts]) : null);
      const g = (i) => (i >= 0 ? str(r[i]) || null : null);
      out.push({ c, row: { evaluator_label: ix.ev >= 0 ? evalr(r[ix.ev]) : "Imported", eval_date: d, event_label: g(ix.event) ? g(ix.event).replace(/\s+/g, " ").replace(/^(\d+(\.\d)?)$/, "LLAB $1") : null, squadron: g(ix.sq), sob_focus: g(ix.sobs), scores, comments, did_well: g(ix.well), focus_area: g(ix.focus), follow_up: ix.fu >= 0 ? fu(r[ix.fu]) : "none", additional: g(ix.add) && !/^n\/?a$/i.test(g(ix.add)) ? g(ix.add) : null } });
    });
    // One row per cadet, date, evaluator and event: a form submitted twice, or a file imported twice, adds nothing new.
    const key = (id, r) => [id, r.eval_date, r.evaluator_label, r.event_label || ""].join("|");
    const have = new Set(T("evaluations").map((e) => key(e.cadet_id, e)));
    const fresh = out.filter((x) => { const k = key(x.c.id, x.row); return !have.has(k) && have.add(k); });
    const bad = fresh.filter((x) => !x.row.eval_date);
    return {
      writes: writes(plural(fresh.length - bad.length, "evaluation")),
      summary: [`${plural(out.length, "evaluation")} read, ${fresh.length} new`, `${uniq(out.map((x) => x.c.id)).length} cadets, ${uniq(out.map((x) => x.row.evaluator_label)).length} evaluators`, miss.length ? `Not matched to the roster (skipped): ${uniq(miss).join(", ")}` : "Every cadet matched", bad.length ? `${bad.length} without a readable date (skipped)` : ""].filter(Boolean),
      ...res.report(), left,
      async run(log) {
        const rows = fresh.filter((x) => x.row.eval_date).map((x) => ({ ...x.row, cadet_id: x.c.id, evaluator_id: isCadre() ? null : S.me.id }));
        for (let i = 0; i < rows.length; i += 200) ok(await sb.from("evaluations").insert(rows.slice(i, i + 200)));
        log(`${plural(rows.length, "evaluation")} saved.`);
      },
    };
  },

  async roster(files, det) {
    const R = await sheet(files[0]);
    const head = R[0];
    const ix = { last: findCol(head, ["last_name", "last", "lastname"]), first: findCol(head, ["first_name", "first", "firstname"]), name: findCol(head, ["name", "cadet"]), as: findCol(head, ["as_level", "as", "class"]), school: findCol(head, ["school", "university"]), flight: findCol(head, ["flight"]), sq: findCol(head, ["squadron"]), status: findCol(head, ["status"]) };
    if (ix.last < 0 && ix.name < 0) throw new Error("Needs a last_name (or name) column.");
    const res = resolver(det), changes = [], left = [];
    R.slice(1).forEach((r) => {
      const g = (i) => (i >= 0 ? str(r[i]) : "");
      const nm = ix.last >= 0 ? { last: g(ix.last), first: g(ix.first) } : splitName(g(ix.name));
      if (!nm.last) return;
      const as = normAS(g(ix.as)), sv = g(ix.status);
      const info = { as_level: as, school: g(ix.school) || null, flight: g(ix.flight) || null, squadron: g(ix.sq) || null, status: !sv ? null : /drop/i.test(sv) ? "dropped" : /inact|away|abroad|co-?op/i.test(sv) ? "inactive" : "active" };
      const c = res.find(nm.last + (nm.first ? ", " + nm.first : ""), { as_level: as });
      if (c === false || c?._new) return;
      if (!c) { res.add({ last_name: cleanName(nm.last), first_name: nm.first, tier: tierFor(as), ...info }); return; }
      // Change only what the file fills in. First names are filled in, never replaced; tier follows a changed AS level.
      const patch = Object.fromEntries(Object.entries({ ...info, first_name: c.first_name ? null : nm.first, tier: as && as !== c.as_level ? tierFor(as) : null }).filter(([k, v]) => v && v !== c[k]));
      if (!Object.keys(patch).length) return;
      if (cadreOnly(c, patch.tier)) left.push(c); else changes.push({ c, patch });
    });
    const FIELD = { as_level: "AS level", first_name: "First name", school: "School", flight: "Flight", squadron: "Squadron", status: "Status", tier: "GMC/POC" };
    return {
      summary: [`${res.created.length} new cadets`, `${changes.length} existing cadets updated`],
      writes: writes(plural(res.created.length, "new cadet"), [changes.length, "cadet update"]),
      newCadets: res.created, ...res.report(), left,
      table: changes.length ? [["Cadet", "Changes"], ...changes.map(({ c, patch }) => [`${c.last_name}, ${c.first_name}`, Object.entries(patch).map(([k, v]) => `${FIELD[k]}: ${c[k] || "blank"} → ${v}`).join("; ")])] : null,
      async run(log) {
        await createCadets(res.created, log);
        for (const { c, patch } of changes) ok(await sb.from("cadets").update(patch).eq("id", c.id));
        log(`${changes.length} updated.`);
      },
    };
  },
};

async function createCadets(list, log) {
  const map = {};
  if (list.length) {
    const rows = list.map(({ last_name, first_name, as_level, tier, school, flight, squadron, status, detachment_id }) => ({ last_name, first_name: first_name || "", as_level: as_level || null, tier: isCadre() ? tier || "GMC" : "GMC", school: school || null, flight: flight || null, squadron: squadron || null, status: status || "active", detachment_id }));
    const ins = ok(await sb.from("cadets").insert(rows).select());
    ins.forEach((c, i) => (map[list[i].id] = c.id));
    log(`${plural(ins.length, "cadet")} added to the roster.`);
  }
  return (c) => (c._new ? map[c.id] : c.id);
}

function preview(el, p, done) {
  const who = (list) => esc(uniq(list.map((c) => c.last_name + (c.first_name ? ", " + c.first_name : ""))).join("; "));
  el.innerHTML = `<h2>Preview</h2><ul>${p.summary.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    ${p.unsure?.length ? `<p class="note">Skipped because each of these names fits more than one cadet: ${esc(p.unsure.join("; "))}. Add first names in the file to bring them in.</p>` : ""}
    ${p.left?.length ? `<p class="note">Only cadre can change POC cadets, so these are left as they are: ${who(p.left)}.</p>` : ""}
    ${p.newCadets && p.newCadets.length ? `<details style="margin:10px 0"><summary>${plural(p.newCadets.length, "new cadet")} will be added</summary><p class="small">${esc(p.newCadets.map((c) => c.last_name + (c.first_name ? ", " + c.first_name : "") + (c.as_level ? " (" + c.as_level + ")" : "") + (c.school ? " · " + c.school : "")).join("; "))}</p><p class="note">If a name here is really an existing cadet spelled differently, fix the spelling in the file or on the Roster first.</p></details>` : ""}
    ${p.fuzzy?.length ? `<details style="margin:10px 0"><summary>${plural(p.fuzzy.length, "name")} matched by a close spelling</summary><p class="small">${esc(p.fuzzy.join("; "))}</p><p class="note">If one of these is the wrong cadet, fix the spelling in the file first.</p></details>` : ""}
    ${p.table ? `<details style="margin:10px 0"><summary>Details</summary><table class="t"><thead><tr>${p.table[0].map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${p.table.slice(1).map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></details>` : ""}
    ${p.extra || ""}
    ${p.blocked ? `<p class="err">${esc(p.blocked)}</p>` : `<div class="toolbar" style="margin-top:14px"><button class="btn primary" id="go">${p.writes ? `Import ${esc(p.writes)}` : "Import"}</button></div><div id="log" class="small"></div>`}`;
  const go = el.querySelector("#go");
  if (go) go.onclick = async () => {
    go.disabled = true; done();
    const logEl = el.querySelector("#log");
    const log = (m) => (logEl.innerHTML += `<div>${esc(m)}</div>`);
    try { await p.run(log, el); log("Done."); toast("Import finished."); }
    catch (x) { console.error(x); log(`Stopped: ${x.message} What saved before this stays. Choose the file again to bring in the rest: rows already saved are matched, not added twice.`); toast(x.message, "err"); }
    stale(...TABLES); need(...TABLES).catch(console.error);
  };
}
