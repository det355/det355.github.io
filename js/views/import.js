// Import existing spreadsheets: attendance tracker, PFA scores, ranking CSVs, LLAB form responses, roster.
import { sb, S, need, stale, T, ok, isCadre, defaultDet, multiDet, inDet } from "../lib/data.js";
import { esc, toast, parseCSV, hkey, cleanName, splitName, matchCadet, toISODate, num, normAS, tierFor, plural, uniq, by } from "../lib/util.js";
import { pageHead, readWorkbook } from "../lib/ui.js";
import { eligible } from "./rankings.js";

const KINDS = [
  ["tracker", "Attendance tracker", "The F2026 Attendance Tracker workbook (.xlsx): cadets grouped under school names, an EVENT row and a DATE row. Adds missing cadets with their school, every event, and every mark."],
  ["pfa", "PFRA scores", "The PFA scores template (.csv or .xlsx): test, date, last_name, first_name, as_level, reps, points. Adds tests and scores, fills in AS levels and first names, and adds missing cadets."],
  ["rankings", "Ranking lists", "One or more rankings template CSVs (ranker, group, rank, cadet, notes). Each list goes into a ranking cycle as an imported list. Rows with notes but no rank become cadet notes."],
  ["evals", "LLAB evaluation form", "GMC LLAB Performance Evaluation (Responses) from Google Forms (.xlsx or .csv)."],
  ["roster", "Roster", "Any CSV or sheet with last_name and first_name columns, and optionally as_level, school, flight, squadron, status."],
];
let kind = "tracker", plan = null;

export async function render(el) {
  await need("cadets", "events", "attendance", "pfa_tests", "pfa_results", "ranking_cycles", "ranking_submissions", "evaluations", "eval_items", "cadet_notes");
  const draw = () => {
    el.innerHTML = pageHead("Import", "Bring in the spreadsheets you already keep. Nothing saves until you check the preview and press Import.", "",
    "<p>Importing the same file twice updates marks and scores instead of doubling them.</p>") +
      `<div class="grid2" style="grid-template-columns:minmax(0,320px) minmax(0,1fr)"><div class="panel">${KINDS.map(([k, l, d]) => `<label class="check" style="display:flex;align-items:flex-start;margin:0 0 14px"><input type="radio" name="kind" value="${k}"${k === kind ? " checked" : ""} style="margin-top:4px"><span><b>${l}</b><br><span class="mut small">${d}</span></span></label>`).join("")}
        <p class="note">Suggested order the first time: attendance tracker, then PFRA (it sets AS levels, which decide GMC or POC), then rankings and evaluations.</p></div>
        <div class="panel"><div class="toolbar"><input type="file" id="file" ${kind === "rankings" ? "multiple" : ""} accept=".csv,.xlsx,.xls,.tsv"></div>
        ${multiDet() ? `<label class="f" style="max-width:240px;margin-bottom:12px">Into detachment<select id="det">${S.dets.map((d) => `<option value="${d.id}"${d.id === defaultDet() ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select></label>` : ""}
        <div id="prev"><p class="mut">Choose a file to see what will be imported.</p></div></div></div>`;
    el.querySelectorAll("input[name=kind]").forEach((r) => (r.onchange = () => { kind = r.value; plan = null; draw(); }));
    el.querySelector("#file").onchange = async (e) => {
      const files = [...e.target.files]; if (!files.length) return;
      const prev = el.querySelector("#prev"); prev.innerHTML = `<p class="mut">Reading…</p>`;
      try {
        const det = multiDet() ? Number(el.querySelector("#det").value) : defaultDet();
        plan = await PARSERS[kind](files, det);
        preview(prev, el);
      } catch (x) { console.error(x); prev.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
    };
  };
  draw();
}

// ---------- file reading ----------
async function readRows(file) {
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return [{ name: file.name, rows: parseCSV(await file.text()) }];
  const { X, wb } = await readWorkbook(file);
  return wb.SheetNames.map((n) => ({ name: n, rows: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }).map((r) => r.map((v) => (v instanceof Date ? v : v == null ? "" : v))) }));
}
const str = (v) => (v instanceof Date ? toISODate(v) : String(v == null ? "" : v)).trim();
const findCol = (head, names) => { const hk = head.map(hkey); return hk.findIndex((h) => names.includes(h)); };
const cadetsIn = (det) => T("cadets").filter((c) => c.detachment_id === det);

// Shared: resolve names to cadets, collect new ones to create.
function resolver(det) {
  const pool = cadetsIn(det).slice();
  const created = [];
  return {
    pool, created,
    find(raw, opt = {}) {
      const m = matchCadet(raw, pool, opt);
      return m.cadet;
    },
    add(c) { const n = { ...c, _new: true, id: "new:" + created.length, detachment_id: det, status: c.status || "active" }; created.push(n); pool.push(n); return n; },
  };
}

// ---------- parsers: each returns {summary, warnings, unmatched, run()} ----------
const PARSERS = {
  async tracker(files, det) {
    const sheets = await readRows(files[0]);
    const sh = sheets.find((s) => s.rows.some((r) => str(r[0]).toUpperCase() === "EVENT")) || sheets[0];
    const R = sh.rows;
    const ei = R.findIndex((r) => str(r[0]).toUpperCase() === "EVENT");
    if (ei < 0) throw new Error("Couldn't find the EVENT row. Is this the attendance tracker?");
    const di = R.findIndex((r, i) => i > ei && str(r[0]).toUpperCase() === "DATE");
    const cols = [];
    R[ei].forEach((v, j) => { if (j > 0 && str(v) && !/%$/.test(str(v))) cols.push({ j, name: str(v).replace(/\s+/g, " "), date: di >= 0 ? toISODate(R[di][j]) : null }); });
    const evCols = cols.filter((c) => c.date);
    const res = resolver(det);
    const MAP = { present: "present", late: "late", "alt pt": "present", excused: "excused", "excused (made up)": "excused", "made up": "excused", unexcused: "unexcused", pending: "pending" };
    let school = null; const marks = [], seen = [];
    for (let i = (di >= 0 ? di : ei) + 1; i < R.length; i++) {
      const name = str(R[i][0]); if (!name) continue;
      const vals = evCols.map((c) => str(R[i][c.j]).toLowerCase());
      const any = vals.some(Boolean);
      if (!any && !name.includes(",")) { school = name; continue; }
      if (/^(present|unexcused|excused|pending)/i.test(name)) continue;
      let { last, first } = splitName(name);
      if (!name.includes(",") && name.includes(" ")) { const p = cleanName(name).split(/\s+/); last = p[0]; first = p.slice(1).join(" "); }
      let c = res.find(`${last}, ${first}`, { first });
      if (!c) {
        c = res.add({ last_name: cleanName(last), first_name: first, school, tier: "GMC" });
      } else if (!c.school && school) c._school = school;
      seen.push(c);
      evCols.forEach((col, k) => { const st = MAP[vals[k]]; if (st) marks.push({ col, c, status: st }); });
    }
    const exist = T("events").filter((e) => e.detachment_id === det);
    const kindOf = (n) => (/llab|flx/i.test(n) ? "LLAB" : /\bpt\b|pt\s*\d|pfra|dpfa|curtis/i.test(n) ? "PT" : "Other");
    const newEvents = evCols.filter((c) => !exist.some((e) => e.name.toLowerCase() === c.name.toLowerCase() && e.event_date === c.date));
    return {
      summary: [`${plural(seen.length, "cadet")} found (${res.created.length} new, added with their school)`, `${plural(evCols.length, "event")} (${newEvents.length} new)`, `${plural(marks.length, "attendance mark")}`],
      newCadets: res.created,
      table: [["Event", "Date", "Type", "Marks"], ...evCols.map((c) => [c.name, c.date, kindOf(c.name), marks.filter((m) => m.col === c).length])],
      async run(log) {
        const ids = await createCadets(res.created, log);
        for (const c of res.pool.filter((x) => x._school && !x._new)) ok(await sb.from("cadets").update({ school: c._school }).eq("id", c.id));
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
    const sheets = await readRows(files[0]);
    const rows = sheets[0].rows.filter((r) => !str(r[0]).startsWith("#"));
    const head = rows[0];
    const col = (n) => findCol(head, n);
    const ix = { test: col(["test", "test_name"]), date: col(["date", "test_date"]), last: col(["last_name", "last", "cadet", "name"]), first: col(["first_name", "first"]), as: col(["as_level", "as"]), push: col(["pushup_reps", "pushups", "push_ups"]), sit: col(["situp_reps", "situps", "sit_ups"]), run: col(["run_time", "run"]), wth: col(["waist_height_pts", "wthr_pts", "wth_pts", "waist_pts"]), pp: col(["pushup_pts", "push_pts"]), sp: col(["situp_pts", "sit_pts"]), rp: col(["run_pts"]), total: col(["total_pts", "total", "score", "composite"]), status: col(["status"]), notes: col(["notes", "note"]) };
    if (ix.test < 0 || ix.last < 0) throw new Error("Needs at least test and last_name columns.");
    const g = (r, i) => (i < 0 ? "" : str(r[i]));
    const res = resolver(det);
    let lt = "", ld = ""; const recs = [], updates = new Map();
    rows.slice(1).forEach((r) => {
      let t = g(r, ix.test), d = g(r, ix.date);
      if (!t) { t = lt; if (!d) d = ld; } else if (!d && t === lt) d = ld;
      lt = t; ld = d;
      const last = cleanName(g(r, ix.last)); if (!last || !t) return;
      const first = g(r, ix.first), as = normAS(g(r, ix.as));
      let c = res.find(last, { first, as_level: as });
      if (!c) c = res.add({ last_name: last, first_name: first, as_level: as, tier: tierFor(as) });
      else if (!c._new && ((as && c.as_level !== as) || (first && !c.first_name))) updates.set(c.id, { as_level: as || c.as_level, first_name: c.first_name || first, tier: tierFor(as || c.as_level) });
      recs.push({ test: t, date: toISODate(d), c, row: { status: g(r, ix.status) || "Complete", pushups: num(g(r, ix.push)), situps: num(g(r, ix.sit)), run_time: g(r, ix.run) || null, waist_pts: num(g(r, ix.wth)), pushup_pts: num(g(r, ix.pp)), situp_pts: num(g(r, ix.sp)), run_pts: num(g(r, ix.rp)), total: num(g(r, ix.total)), note: g(r, ix.notes) || null } });
    });
    const tests = uniq(recs.map((x) => x.test + "|" + (x.date || "")));
    const tierChanges = [...updates.entries()].filter(([id, u]) => { const c = res.pool.find((x) => x.id === id); return c.tier !== u.tier; });
    return {
      summary: [`${plural(tests.length, "test")}: ${tests.map((t) => t.split("|")[0]).join(", ")}`, `${plural(recs.length, "score")}`, `${res.created.length} new cadets`, `${updates.size} existing cadets get an AS level or first name${tierChanges.length ? ` (${tierChanges.length} become POC or GMC)` : ""}`],
      warn: tierChanges.length && !isCadre() ? "Some cadets would move between GMC and POC. Only cadre can do that; ask a cadre admin to run this import." : "",
      newCadets: res.created,
      async run(log) {
        const ids = await createCadets(res.created, log);
        for (const [id, u] of updates) ok(await sb.from("cadets").update(u).eq("id", id));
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
    const lists = [], notes = [], unmatched = new Set();
    const cycles = T("ranking_cycles").filter((c) => (!c.detachment_id || c.detachment_id === det) && (isCadre() || c.rankers === "staff"));
    for (const f of files) {
      const rows = (await readRows(f))[0].rows.filter((r) => !str(r[0]).startsWith("#"));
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
    const ranked = lists.filter((L) => L.rows.some((r) => r.pos != null));
    const noteOnly = lists.filter((L) => !L.rows.some((r) => r.pos != null));
    return {
      summary: [`${plural(ranked.length, "ranked list")}: ${ranked.map((L) => `${L.ranker} (${L.rows.filter((r) => r.pos != null).length})`).join(", ")}`, `${noteOnly.length ? plural(noteOnly.reduce((a, L) => a + L.rows.length, 0), "note") + " without a rank (" + noteOnly.map((L) => L.ranker).join(", ") + ")" : "No notes-only files"}`],
      extra: cycles.length ? `<label class="f" style="max-width:420px;margin:10px 0">Ranking cycle<select id="cyc">${cycles.map((c) => `<option value="${c.id}">${esc(c.name)} (${c.population})</option>`).join("")}</select></label>` : `<p class="err">Create a ranking cycle on the Rankings page first (cadre only), then come back.</p>`,
      async run(log, root) {
        const cy = T("ranking_cycles").find((c) => c.id === root.querySelector("#cyc").value);
        if (!cy) throw new Error("Choose a ranking cycle.");
        const pool = eligible(cy).length ? T("cadets").filter((c) => c.tier === cy.population && (!cy.detachment_id || c.detachment_id === cy.detachment_id)) : cadetsIn(det);
        const all = cadetsIn(det).filter((c) => isCadre() || c.tier === "GMC");
        for (const L of ranked) {
          const old = T("ranking_submissions").find((s) => s.cycle_id === cy.id && !s.ranker_id && s.ranker_label === L.ranker && s.group_label === L.group);
          if (old) ok(await sb.from("ranking_submissions").delete().eq("id", old.id));
          const s = ok(await sb.from("ranking_submissions").insert({ cycle_id: cy.id, ranker_id: null, ranker_label: L.ranker, group_label: L.group, status: "submitted", submitted_at: new Date().toISOString() }).select().single());
          const ents = {}; const miss = [];
          L.rows.forEach((r) => { const c = matchCadet(r.name, pool).cadet; if (!c) { miss.push(r.name); return; } if (!ents[c.id] || (ents[c.id].position == null && r.pos != null)) ents[c.id] = { submission_id: s.id, cadet_id: c.id, position: r.pos, note: r.note || null }; });
          if (Object.keys(ents).length) ok(await sb.from("ranking_entries").insert(Object.values(ents)));
          log(`${L.ranker}: ${Object.keys(ents).length} cadets${miss.length ? `; not matched: ${miss.join(", ")}` : ""}`);
        }
        const existing = new Set(T("cadet_notes").map((n) => n.cadet_id + "|" + n.source + "|" + n.body));
        const nrows = [];
        noteOnly.forEach((L) => L.rows.forEach((r) => { const c = matchCadet(r.name, all).cadet; if (!c || !r.note) { if (!c) unmatched.add(r.name); return; } const k = c.id + "|" + L.ranker + "|" + r.note; if (!existing.has(k)) { existing.add(k); nrows.push({ cadet_id: c.id, source: L.ranker, body: r.note, author_id: S.me.id }); } }));
        if (nrows.length) ok(await sb.from("cadet_notes").insert(nrows));
        log(`${plural(nrows.length, "note")} added${unmatched.size ? `; not matched: ${[...unmatched].join(", ")}` : ""}.`);
      },
    };
  },

  async evals(files, det) {
    const R = (await readRows(files[0]))[0].rows;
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
    const res = resolver(det);
    const out = [], miss = [];
    R.slice(1).forEach((r) => {
      const name = str(r[ix.cadet]); if (!name) return;
      const as = ix.cls >= 0 ? normAS(str(r[ix.cls])) : null;
      const c = res.find(name, { as_level: as });
      if (!c) { miss.push(name); return; }
      const scores = {}, comments = {};
      scoreCols.forEach(({ j, code }) => { const v = rate(r[j]); if (v) scores[code] = v; });
      commentCols.forEach(({ j, code }) => { const v = str(r[j]); if (v) comments[code] = v; });
      const d = toISODate(r[ix.date]) || (ix.ts >= 0 ? toISODate(r[ix.ts]) : null);
      const g = (i) => (i >= 0 ? str(r[i]) || null : null);
      out.push({ c, row: { evaluator_label: ix.ev >= 0 ? evalr(r[ix.ev]) : "Imported", eval_date: d, event_label: g(ix.event) ? g(ix.event).replace(/\s+/g, " ").replace(/^(\d+(\.\d)?)$/, "LLAB $1") : null, squadron: g(ix.sq), sob_focus: g(ix.sobs), scores, comments, did_well: g(ix.well), focus_area: g(ix.focus), follow_up: ix.fu >= 0 ? fu(r[ix.fu]) : "none", additional: g(ix.add) && !/^n\/?a$/i.test(g(ix.add)) ? g(ix.add) : null } });
    });
    const have = new Set(T("evaluations").map((e) => e.cadet_id + "|" + e.eval_date + "|" + e.evaluator_label + "|" + (e.event_label || "")));
    const fresh = out.filter((x) => !have.has(x.c.id + "|" + x.row.eval_date + "|" + x.row.evaluator_label + "|" + (x.row.event_label || "")));
    const bad = fresh.filter((x) => !x.row.eval_date);
    return {
      summary: [`${plural(out.length, "evaluation")} read, ${fresh.length} new`, `${uniq(out.map((x) => x.c.id)).length} cadets, ${uniq(out.map((x) => x.row.evaluator_label)).length} evaluators`, miss.length ? `Not matched to the roster (skipped): ${uniq(miss).join(", ")}` : "Every cadet matched", bad.length ? `${bad.length} without a readable date (skipped)` : ""].filter(Boolean),
      async run(log) {
        const rows = fresh.filter((x) => x.row.eval_date && !x.c._new).map((x) => ({ ...x.row, cadet_id: x.c.id, evaluator_id: null }));
        if (!isCadre()) rows.forEach((r) => (r.evaluator_id = S.me.id));
        for (let i = 0; i < rows.length; i += 200) ok(await sb.from("evaluations").insert(rows.slice(i, i + 200)));
        log(`${plural(rows.length, "evaluation")} saved.`);
      },
    };
  },

  async roster(files, det) {
    const R = (await readRows(files[0]))[0].rows.filter((r) => !str(r[0]).startsWith("#"));
    const head = R[0];
    const ix = { last: findCol(head, ["last_name", "last", "lastname"]), first: findCol(head, ["first_name", "first", "firstname"]), name: findCol(head, ["name", "cadet"]), as: findCol(head, ["as_level", "as", "class"]), school: findCol(head, ["school", "university"]), flight: findCol(head, ["flight"]), sq: findCol(head, ["squadron"]), status: findCol(head, ["status"]) };
    if (ix.last < 0 && ix.name < 0) throw new Error("Needs a last_name (or name) column.");
    const res = resolver(det); const upd = [];
    R.slice(1).forEach((r) => {
      const g = (i) => (i >= 0 ? str(r[i]) : "");
      const nm = ix.last >= 0 ? { last: g(ix.last), first: g(ix.first) } : splitName(g(ix.name));
      if (!nm.last) return;
      const as = normAS(g(ix.as));
      const info = { as_level: as || null, school: g(ix.school) || null, flight: g(ix.flight) || null, squadron: g(ix.sq) || null, status: /drop/i.test(g(ix.status)) ? "dropped" : /inact|away|abroad|co-?op/i.test(g(ix.status)) ? "inactive" : "active" };
      const c = res.find(nm.last + (nm.first ? ", " + nm.first : ""), { as_level: as });
      if (c && !c._new) upd.push({ id: c.id, patch: Object.fromEntries(Object.entries({ ...info, first_name: nm.first || c.first_name, tier: tierFor(as || c.as_level) }).filter(([k, v]) => v && v !== c[k])) });
      else if (!c) res.add({ last_name: cleanName(nm.last), first_name: nm.first, tier: tierFor(as), ...info });
    });
    const changes = upd.filter((u) => Object.keys(u.patch).length);
    return {
      summary: [`${res.created.length} new cadets`, `${changes.length} existing cadets updated`],
      newCadets: res.created,
      async run(log) {
        await createCadets(res.created, log);
        for (const u of changes) ok(await sb.from("cadets").update(u.patch).eq("id", u.id));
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

function preview(el, root) {
  const p = plan;
  el.innerHTML = `<h2>Preview</h2><ul>${p.summary.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    ${p.warn ? `<p class="err">${esc(p.warn)}</p>` : ""}
    ${p.newCadets && p.newCadets.length ? `<details style="margin:10px 0"><summary>${plural(p.newCadets.length, "new cadet")} will be added</summary><p class="small">${esc(p.newCadets.map((c) => c.last_name + (c.first_name ? ", " + c.first_name : "") + (c.as_level ? " (" + c.as_level + ")" : "") + (c.school ? " · " + c.school : "")).join("; "))}</p><p class="note">If a name here is really an existing cadet spelled differently, fix the spelling in the file or on the Roster first.</p></details>` : ""}
    ${p.table ? `<details style="margin:10px 0"><summary>Details</summary><table class="t"><thead><tr>${p.table[0].map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${p.table.slice(1).map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></details>` : ""}
    ${p.extra || ""}
    <div class="toolbar" style="margin-top:14px"><button class="btn primary" id="go">Import</button></div><div id="log" class="small"></div>`;
  el.querySelector("#go").onclick = async (e) => {
    e.target.disabled = true;
    const logEl = el.querySelector("#log");
    const log = (m) => (logEl.innerHTML += `<div>${esc(m)}</div>`);
    try {
      await p.run(log, root);
      stale("cadets", "events", "attendance", "pfa_tests", "pfa_results", "ranking_submissions", "evaluations", "cadet_notes");
      await need("cadets", "events", "attendance", "pfa_tests", "pfa_results", "ranking_submissions", "evaluations", "cadet_notes");
      log("Done."); toast("Import finished.");
    } catch (x) { console.error(x); log("Stopped: " + x.message); toast(x.message, "err"); e.target.disabled = false; }
  };
}
