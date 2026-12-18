// Small shared helpers: escaping, formatting, dates, CSV, names, statistics.

export const esc = (s) =>
  String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);

export const plural = (n, s, p) => `${n} ${n === 1 ? s : p || s + "s"}`;
export const listAnd = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
export const ord = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
export const f1 = (v) => (v == null || isNaN(v) ? "" : (Math.round(v * 10) / 10).toFixed(1));
export const f2 = (v) => (v == null || isNaN(v) ? "n/a" : v.toFixed(2).replace("-", "−"));
export const fs = (v) => (v == null || isNaN(v) ? "" : Number.isInteger(+v) ? String(+v) : (Math.round(v * 10) / 10).toFixed(1));
export const pct = (v) => (v == null || isNaN(v) ? "n/a" : Math.round(v * 100) + "%");
export const signed = (v) => {
  if (v == null) return "";
  const s = fs(Math.abs(v));
  return v > 0 ? "+" + s : v < 0 ? "−" + s : "±0";
};
export const num = (s) => {
  if (s == null) return null;
  if (typeof s === "number") return isFinite(s) ? s : null;
  const t = String(s).trim();
  if (t === "") return null;
  const v = Number(t.replace(/[^0-9.\-]/g, ""));
  return isFinite(v) && /\d/.test(t) ? v : null;
};
export const uniq = (a) => [...new Set(a)];
export const by = (f) => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; };
export const groupBy = (a, f) => a.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});

// ---------- dates (all local, YYYY-MM-DD strings) ----------
export const iso = (d) => {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
// A database timestamp ("2026-12-10T01:30:00+00:00") is read as its local day (9 Dec in New York), not its UTC one.
export const parseDay = (s) => { s = String(s); const [y, m, d] = (s.length > 10 ? iso(s) : s).split("-").map(Number); return new Date(y, m - 1, d); };
export const localDay = (ts) => (ts ? iso(ts) : "");
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekStart = (s) => { const d = parseDay(s); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return iso(d); }; // Monday
export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtDay = (s) => { if (!s) return ""; const d = parseDay(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
export const fmtDayY = (s) => { if (!s) return ""; const d = parseDay(s); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
export const fmtWeek = (ws) => `${fmtDay(ws)} to ${fmtDay(addDays(ws, 6))}`;
export const fmtWhen = (t) => { if (!t) return ""; const d = new Date(t); return `${fmtDay(iso(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
// Accepts 2026-09-15, 9/15/2026, 15-Sep-26, 15 Sep 2026, Sep 15, 2026, Excel serials and Date objects.
// Returns YYYY-MM-DD, or null for anything that isn't a real day (31 Feb, a bare year, a month with no year).
export function toISODate(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v) ? null : iso(v);
  const t = String(v).trim();
  if ((typeof v === "number" || /^\d{5}(\.\d+)?$/.test(t)) && +t > 20000 && +t < 80000) { const d = new Date(Math.round((+t - 25569) * 86400000)); return iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (m) return ymd(+m[3], +m[1], +m[2]);
  const mon = (w) => MON.findIndex((x) => x.toLowerCase() === w.slice(0, 3).toLowerCase()) + 1;
  m = t.match(/^(\d{1,2})[-\s/]+([a-z]{3,9})\.?[-\s/,]+(\d{2,4})$/i);
  if (m && mon(m[2])) return ymd(+m[3], mon(m[2]), +m[1]);
  m = t.match(/^(?:[a-z]+,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
  if (m && mon(m[1])) return ymd(+m[3], mon(m[1]), +m[2]);
  return null;
}
function ymd(y, m, d) {
  if (y < 100) y += 2000;
  if (y < 1000) y = 2000 + (y % 100); // "0026" typed for 2026
  const x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? iso(x) : null;
}

// ---------- CSV ----------
export function parseCSV(text) {
  text = String(text).replace(/^﻿/, "");
  const first = text.split(/\r?\n/).find((l) => l.trim() && !/^\s*"?\s*#/.test(l)) || "";
  const delim = (first.match(/,/g) || []).length ? "," : (first.match(/;/g) || []).length ? ";" : first.includes("\t") ? "\t" : ",";
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && !f.trim()) q = true;
    else if (c === delim) { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ""));
}
// A cell starting with = + - @ would run as a formula in Excel ("=HYPERLINK(...)" typed as a suspense title), so it
// gets a leading ' unless it's just a number. The byte-order mark keeps accented names right in Excel on Windows.
const csvCell = (v) => {
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const toCSV = (rows) => "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
export const hkey = (h) => String(h == null ? "" : h).trim().toLowerCase().replace(/[\s\-\/]+/g, "_").replace(/[^a-z0-9_]/g, "");

// ---------- names ----------
export function cleanName(s) {
  return String(s == null ? "" : s).replace(/^\s*[cb]\/\s*/i, "").replace(/^\d\s*c\s+/i, "").replace(/\*+\s*$/, "").replace(/\s+/g, " ").trim();
}
export const normLast = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z' -]/g, "").replace(/\s+/g, " ").trim();
// "Wang, E" / "C/Wang, Ethan" / "Ethan Wang" / "Krawczyk Evan" -> {last, first}
export function splitName(raw) {
  const c = cleanName(raw);
  if (c.includes(",")) { const i = c.indexOf(","); return { last: c.slice(0, i).trim(), first: c.slice(i + 1).trim() }; }
  return { last: c, first: "" };
}
export function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let p = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const c = [i];
    for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[n];
}
const tol = (a, b) => { const L = Math.max(a.length, b.length); return L >= 7 ? 2 : L >= 5 ? 1 : 0; };

// First names agree if either is missing, one is an initial or a prefix of the other
// ("E" / "Ethan", "Miguel" / "Miguel-Goodness"), or they differ by a typo ("Alexandria" / "Alexandra").
function firstOk(a, b) {
  if (!a || !b || a === b) return true;
  if (a.split(/[ -]/)[0] === b.split(/[ -]/)[0]) return true;
  if (a.length === 1 || b.length === 1) return a[0] === b[0];
  if (a.startsWith(b) || b.startsWith(a)) return true;
  return a.length >= 4 && b.length >= 4 && lev(a, b) <= 2;
}
// Match a free-typed name to a cadet. Returns {cadet, how} or {cadet:null, candidates}.
// A different first name never matches, so "Wang, Ethan" won't land on "Wang, Leo".
export function matchCadet(raw, cadets, opts = {}) {
  let { last, first } = splitName(raw);
  if (opts.first) first = cleanName(opts.first);
  const L = normLast(last), F0 = normLast(first);
  const pick = (cand, F) => {
    let c = F ? cand.filter((x) => firstOk(F, normLast(x.first_name))) : cand;
    if (F && c.length > 1) { const ex = c.filter((x) => normLast(x.first_name) === F); if (ex.length) c = ex; }
    if (opts.as_level && c.length > 1) { const f3 = c.filter((x) => x.as_level === opts.as_level); if (f3.length) c = f3; }
    return c;
  };
  const word0 = (s) => s.split(/[ -]/)[0];
  const stages = [["exact", (x) => normLast(x.last_name) === L, F0]];
  // "Krawczyk Evan" / "Ethan Wang" with no comma: try both orders
  if (!F0 && L.includes(" ")) {
    const parts = L.split(" ");
    for (const [l, f] of [[parts[0], parts.slice(1).join(" ")], [parts[parts.length - 1], parts.slice(0, -1).join(" ")]]) stages.push(["exact", (x) => normLast(x.last_name) === l, f]);
  }
  // "Ramirez Rea" / "Ramirez", "Cruz-Romero" / "Cruz"
  stages.push(["two-part last name", (x) => { const xl = normLast(x.last_name); return xl !== L && (xl.includes(" ") || xl.includes("-") || L.includes(" ") || L.includes("-")) && word0(xl) === word0(L); }, F0]);
  stages.push(["close spelling", (x) => { const xl = normLast(x.last_name); const d = lev(xl, L); return d > 0 && d <= tol(xl, L); }, F0]);
  for (const [how, test, F] of stages) {
    const cand = cadets.filter(test);
    if (!cand.length) continue;
    const c = pick(cand, F);
    if (!c.length) continue;
    if (c.length === 1) return { cadet: c[0], how };
    const active = c.filter((x) => x.status === "active");
    if (active.length === 1) return { cadet: active[0], how };
    return { cadet: null, candidates: c };
  }
  return { cadet: null, candidates: [] };
}
// Last names, adding a first initial where two cadets share one: "Wang, E., Wang, L."
export const lastNames = (list) => { const n = {}; list.forEach((c) => (n[c.last_name] = (n[c.last_name] || 0) + 1)); return list.map((c) => (n[c.last_name] > 1 && c.first_name ? `${c.last_name}, ${c.first_name[0]}.` : c.last_name)); };

// ---------- stats ----------
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
export const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sdev = (a) => { if (!a.length) return NaN; const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
export function ranks(a) {
  const idx = a.map((v, i) => i).sort((i, j) => a[i] - a[j]); const r = new Array(a.length); let i = 0;
  while (i < idx.length) { let j = i; while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++; for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
export function spearman(a, b) {
  if (a.length < 3) return NaN;
  const ra = ranks(a), rb = ranks(b), ma = mean(ra), mb = mean(rb); let n = 0, da = 0, db = 0;
  for (let i = 0; i < ra.length; i++) { n += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return da && db ? n / Math.sqrt(da * db) : NaN;
}
export function rng(seed) {
  return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- misc UI ----------
let toastTimer, toastShow;
export function toast(msg, kind = "", ms = 0) {
  const t = document.getElementById("toast"), err = kind === "err";
  // Errors interrupt a screen reader (role=alert); other notes wait their turn. The box is shown empty (and
  // visually hidden) first and the words go in a moment later, so a screen reader reads every message, the
  // same one again included.
  t.setAttribute("role", err ? "alert" : "status"); t.setAttribute("aria-live", err ? "assertive" : "polite");
  t.textContent = ""; t.className = "toast sr"; t.hidden = false;
  clearTimeout(toastShow); toastShow = setTimeout(() => { t.textContent = msg; t.className = "toast " + kind; }, 60);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), ms || (err ? 6000 : 2600));
}
export function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || "text/plain" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const AS_LEVELS = ["AS100", "AS200", "AS250", "AS300", "AS400", "AS500", "AS700", "AS800"];
export const POC_LEVELS = ["AS300", "AS400", "AS700", "AS800"];
export const tierFor = (as) => (POC_LEVELS.includes(String(as || "").toUpperCase()) ? "POC" : "GMC");
export const normAS = (s) => { const m = String(s || "").toUpperCase().replace(/\s+/g, "").match(/^(?:AS?)?(\d{3})S?$/); return m ? "AS" + m[1] : (String(s || "").trim() || null); };
