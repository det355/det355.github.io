// Reads a master schedule workbook into [{ opord, name, date }]. Pure: no DOM, no network.
// Understands the detachment's layout (one column per event; rows labeled "OPORD #", "Event Description",
// "Event Date", "PT #.1 Date", "PT #.2 Date", "OPORD Start Date") and plain lists with Event / Date / OPORD columns.
// sheets: [{ name, rows: array of arrays (cell values; Excel dates as serial numbers), merges: [{ s: {r, c}, e: {r, c} }] }]
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const pad = (n) => String(n).padStart(2, "0");
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m && t.getUTCDate() === d; };
// A date written without a year takes the file's year; in a file with no full dates at all, the year that puts it
// within the coming year (a spring schedule uploaded in December is for next January on).
const yr = (s, fallback, m, d) => {
  if (s) return s.length === 2 ? 2000 + +s : +s;
  if (fallback !== "guess") return fallback;
  const now = new Date(), y = now.getFullYear();
  return new Date(y, m, d) < new Date(y, now.getMonth() - 4, 1) ? y + 1 : y;
};
const utc = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const plusDays = (s, n) => { const d = new Date(utc(s) + n * 864e5); return ymd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// A date at the start of a cell: Date, Excel serial, 2026-09-15, 9/15/2026, "15 Sep 26 - Diagnostic PFA". Returns { date, rest }.
export function leadDate(v, year) {
  if (v instanceof Date && !isNaN(v)) return { date: ymd(v.getFullYear(), v.getMonth(), v.getDate()), rest: "" };
  if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return { date: ymd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), rest: "" }; }
  const t = clean(v);
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)(.*)$/);
  if (m && valid(+m[1], m[2] - 1, +m[3])) return { date: ymd(+m[1], m[2] - 1, +m[3]), rest: m[4] };
  m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?!\d)(.*)$/);
  if (m) { const y = yr(m[3], year, m[1] - 1, +m[2]); if (y && valid(y, m[1] - 1, +m[2])) return { date: ymd(y, m[1] - 1, +m[2]), rest: m[4] }; }
  m = t.match(/^(\d{1,2})\s*([a-z]{3})[a-z]*\.?,?(?:\s+(\d{4}|\d{2})(?!\d))?(.*)$/i);
  if (m && m[2].toLowerCase() in MON) { const mo = MON[m[2].toLowerCase()], y = yr(m[3], year, mo, +m[1]); if (y && valid(y, mo, +m[1])) return { date: ymd(y, mo, +m[1]), rest: m[4] }; }
  return { date: null, rest: t };
}

export function parseSchedule(sheets) {
  for (const sh of sheets) { const r = grid(sh); if (r && r.length) return sortItems(r); }
  for (const sh of sheets) { const r = list(sh); if (r && r.length) return sortItems(r); }
  return [];
}
const sortItems = (a) => a.sort((x, y) => (x.date || "9999").localeCompare(y.date || "9999") || (x.opord ?? -1) - (y.opord ?? -1));

function fillMerges(rows, merges) {
  const R = rows.map((r) => [...(r || [])]);
  for (const m of merges || []) {
    const v = (R[m.s.r] || [])[m.s.c];
    for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) (R[r] ||= [])[c] = v;
  }
  return R;
}
// First full date anywhere, for dates written without a year.
const firstYear = (R) => { for (const row of R) for (const v of row || []) { const d = typeof v === "number" || v instanceof Date ? leadDate(v).date : null; if (d) return +d.slice(0, 4); } return "guess"; };
// A merged cell is copied into every column it covers: keep one of each event.
const once = (out) => { const seen = new Set(); return out.filter((x) => { const k = x.date ? `${x.name}|${x.date}` : `${x.opord}|${x.name}`; return !seen.has(k) && seen.add(k); }); };

function grid({ rows, merges }) {
  const R = fillMerges(rows, merges);
  let lr = -1, lc = -1;
  R.some((row, r) => (row || []).some((v, c) => (/^opord\s*(#|no\.?|number)?$/i.test(clean(v)) ? ((lr = r), (lc = c), true) : false)));
  if (lr < 0) return null;
  const find = (re) => R.findIndex((row) => row && re.test(clean(row[lc])));
  const rEv = find(/^event(s| description| name)?$/i), rDt = find(/^(event )?date$/i), rSt = find(/^opord start/i);
  if (rEv < 0) return null;
  const year = firstYear(R);
  const width = Math.max(...R.map((r) => (r || []).length));
  const cell = (r, c) => (r >= 0 ? (R[r] || [])[c] : "");
  const opAt = (c) => { const m = clean(cell(lr, c)).match(/(\d+)/); return m ? +m[1] : null; };
  const startAt = (c) => (rSt >= 0 ? leadDate(cell(rSt, c), year).date : null);
  const out = [];
  for (let c = lc + 1; c < width; c++) {
    const name = clean(cell(rEv, c));
    if (!name) continue;
    out.push({ opord: opAt(c), name, date: rDt >= 0 ? leadDate(cell(rDt, c), year).date : null });
  }
  // PT rows, once per OPORD. A cell with no date ("PFRA", "Morale PT") gets the usual weekday from the OPORD's start.
  for (const [re, k] of [[/^pt\s*#?\s*\.?\s*1\b/i, 1], [/^pt\s*#?\s*\.?\s*2\b/i, 2]]) {
    const row = find(re);
    if (row < 0) continue;
    const offs = {};
    for (let c = lc + 1; c < width; c++) { const st = startAt(c), d = leadDate(cell(row, c), year).date; if (st && d) { const o = Math.round((utc(d) - utc(st)) / 864e5); if (o >= 0 && o < 7) offs[o] = (offs[o] || 0) + 1; } }
    const off = Object.keys(offs).length ? +Object.entries(offs).sort((a, b) => b[1] - a[1])[0][0] : null;
    const seen = new Set();
    for (let c = lc + 1; c < width; c++) {
      const n = opAt(c), raw = cell(row, c), txt = clean(raw);
      if (n == null || seen.has(n) || (!txt && typeof raw !== "number")) continue;
      seen.add(n);
      if (/^(-+|n\/?a|no pt\b.*|none|tbd|x)$/i.test(txt)) continue;
      const { date, rest } = leadDate(raw, year);
      const label = `PT ${n}.${k}`, extra = clean(rest).replace(/^[-:–,\s]+/, "");
      if (date) out.push({ opord: n, name: extra && !/^\d{3,4}\s*-\s*\d{3,4}$/.test(extra) ? `${label} - ${extra}` : label, date });
      else { const st = startAt(c); out.push({ opord: n, name: `${label} - ${txt}`, date: st && off != null ? plusDays(st, off) : null }); }
    }
  }
  return once(out);
}

function list({ rows }) {
  const R = rows.map((r) => r || []);
  const h = R.slice(0, 15).findIndex((row) => row.some((v) => /^(event|events|name|description|activity)$/i.test(clean(v))) && row.some((v) => /date/i.test(clean(v))));
  if (h < 0) return null;
  const head = R[h].map(clean);
  const iE = head.findIndex((v) => /^(event|events|name|description|activity)$/i.test(v)), iD = head.findIndex((v) => /date/i.test(v)), iO = head.findIndex((v) => /opord/i.test(v));
  const year = firstYear(R);
  return R.slice(h + 1).map((row) => {
    const name = clean(row[iE]);
    if (!name) return null;
    const m = iO >= 0 ? clean(row[iO]).match(/(\d+)/) : null;
    return { opord: m ? +m[1] : null, name, date: leadDate(row[iD], year).date };
  }).filter(Boolean);
}
