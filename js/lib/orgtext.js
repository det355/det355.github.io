// The org chart as text: an indented outline, one box per line.
//
//   CW/CC: C/Col Whitaker
//     CW/CD: C/Lt Col Winslow
//       A33 CUOPS: C/Maj Sheridan; C/Capt Tran
//       DLOGO: C/4C                      an open slot
//       GMC Advisor: C/Kimura #opcon     a dashed (OPCON) line; #green, #gold, ... pick a color
//       Alpha Flight/CC: C/Capt Ramsey   a flight ("<name> Flight" in the title, or #flight on any box)
//   A34 PFO <-> A4/7 Support             a communication line between two offices
//
// Kept apart from the page (and from the database code) so it can be tested on its own.
import { matchCadet } from "./util.js";

export const COLORS = ["green", "gold", "rose", "violet", "teal", "sky", "sand", "slate"];
export const NAMED_COLORS = ["navy", ...COLORS, "gray"];
const RANKS = ["Col", "Lt Col", "Maj", "Capt", "1st Lt", "2d Lt", "2nd Lt", "CMSgt", "SMSgt", "MSgt", "TSgt", "SSgt", "SrA", "A1C", "Amn"];
const squash = (s) => s.replace(/\s+/g, "").toLowerCase();
const LINK_RX = /\s*(?:<->|<-->|↔)\s*/;
const RANK_RX = new RegExp(`^(${[...RANKS].sort((a, b) => b.length - a.length).map((r) => r.replace(/ /g, "\\s*")).join("|")})\\.?\\s+`, "i");
const OPEN_RX = /^(?:c\s*\/\s*)?(?:[1-4]c|tbd|tba|vacant|open|none|n\/a|-+)$/i;
export const isOpenLabel = (s) => OPEN_RX.test(String(s || "").trim());

// The flight a title names: "Alpha Flight/CC" and "Alpha Flt" are Alpha. With #flight, the title itself, less /CC.
export const flightIn = (title) => { const m = String(title).match(/^(.+?)\s+(?:flight|flt)\b/i); return m ? m[1].trim() : null; };
const flightName = (title) => flightIn(title) || String(title).replace(/\s*\/\s*(?:cc|commander)$/i, "").trim();

// "C/Maj Sheridan; C/Capt Tran", "Sheridan & Tran", "C/Maj Sheridan, C/Capt Tran"
export const splitHolders = (s) => String(s || "").split(/\s*;\s*|\s+&\s+|\s+and\s+|\s*,\s*(?=c\s*\/)/i).map((x) => x.trim()).filter(Boolean);

// One name as typed. Returns {cadet_id, label} and, when it needs a look, warn (didn't match) or info (close match).
export function parseHolder(raw, cadets) {
  const text = raw.trim();
  if (isOpenLabel(text)) return { cadet_id: null, label: /^(c\s*\/\s*)?[1-4]c$/i.test(text) ? "C/" + text.replace(/^c\s*\/\s*/i, "").toUpperCase() : text };
  let s = text.replace(/^c\s*\/\s*/i, ""), rank = "";
  const m = s.match(RANK_RX);
  if (m) { rank = RANKS.find((r) => squash(r) === squash(m[1])) || m[1]; s = s.slice(m[0].length); }
  if (!cadets) return { cadet_id: null, label: text };
  const res = matchCadet(s, cadets);
  if (res.cadet) {
    // Two cadets with one last name get a first initial; if that's shared too, the whole first name, so the label
    // reads back as the same cadet on the next save.
    const c = res.cadet, fn = c.first_name || "", i0 = (x) => (x.first_name || "").slice(0, 1).toLowerCase();
    const same = cadets.filter((x) => x.id !== c.id && x.last_name.toLowerCase() === c.last_name.toLowerCase());
    const tag = !same.length || !fn ? "" : same.some((x) => i0(x) === i0(c)) ? ", " + fn : ", " + fn[0] + ".";
    const label = `C/${rank ? rank + " " : ""}${c.last_name}${tag}`;
    return { cadet_id: c.id, label, info: res.how !== "exact" ? `“${text}” was read as ${c.first_name ? c.first_name + " " : ""}${c.last_name} (${res.how}).` : null };
  }
  const warn = res.candidates && res.candidates.length
    ? `“${text}” could be ${res.candidates.slice(0, 3).map((c) => `${c.first_name} ${c.last_name}`).join(" or ")}. Add a first name, like “${s}, ${res.candidates[0].first_name}”.`
    : `“${text}” isn't on the roster, so it shows as plain text and can't be tasked.`;
  return { cadet_id: null, label: text, warn };
}

// The whole outline. Returns boxes ready for save_org_chart (plus ln, the line each came from) and problems:
// [{line, level: error|warn|info, msg}]. cadets: the roster to match names against (null skips matching).
// A title like "Alpha Flight/CC", or any box tagged #flight, makes a flight: the list of flights, and the box's
// holders are its commander.
export function parseOutline(text, { cadets = null, newId = () => crypto.randomUUID() } = {}) {
  const nodes = [], problems = [], stack = [], linkLines = [];
  String(text || "").replace(/\t/g, "  ").split(/\r?\n/).forEach((raw, i) => {
    const ln = i + 1;
    if (!raw.trim() || /^\s*\/\//.test(raw)) return;
    if (LINK_RX.test(raw)) { linkLines.push({ ln, parts: raw.split(LINK_RX).map((x) => x.trim()) }); return; }
    const indent = raw.match(/^\s*/)[0].length;
    let line = raw.trim().replace(/^(?:[-*•▪◦·]|\d+[.)])\s+/, "");
    let kind = "solid", color = null, isFlight = false;
    line = line.replace(/(^|\s)#([a-z][a-z0-9-]*)/gi, (_, sp, tag) => {
      const t = tag.toLowerCase();
      if (["opcon", "dotted", "dashed"].includes(t)) kind = "opcon";
      else if (t === "flight" || t === "flt") isFlight = true;
      else if (NAMED_COLORS.includes(t)) color = t;
      else problems.push({ line: ln, level: "warn", msg: `#${tag} isn't a tag. Use #opcon, #flight, or a color: ${NAMED_COLORS.map((c) => "#" + c).join(" ")}.` });
      return sp;
    }).trim();
    const ci = line.indexOf(":");
    let title = (ci >= 0 ? line.slice(0, ci) : line).trim();
    const who = ci >= 0 ? line.slice(ci + 1).trim() : "";
    if (!title) { problems.push({ line: ln, level: "error", msg: "This line has no job title before the colon." }); return; }
    if (title.length > 80) { problems.push({ line: ln, level: "warn", msg: "Job titles are cut to 80 characters." }); title = title.slice(0, 80).trim(); }
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack.length ? stack[stack.length - 1].node : null;
    const seen = new Set();
    const holders = splitHolders(who).map((h) => {
      const p = parseHolder(h, cadets);
      if (p.warn) problems.push({ line: ln, level: "warn", msg: p.warn });
      if (p.info) problems.push({ line: ln, level: "info", msg: p.info });
      if (p.cadet_id && seen.has(p.cadet_id)) { problems.push({ line: ln, level: "warn", msg: `${p.label} is in this box twice.` }); return null; }
      if (p.cadet_id) seen.add(p.cadet_id);
      return { cadet_id: p.cadet_id, label: p.label.slice(0, 60) };
    }).filter(Boolean);
    let flight = isFlight ? flightName(title) : flightIn(title);
    if (flight && flight.length > 40) { problems.push({ line: ln, level: "warn", msg: "Flight names are cut to 40 characters." }); flight = flight.slice(0, 40).trim(); }
    if (flight && nodes.some((n) => n.flight && n.flight.toLowerCase() === flight.toLowerCase())) problems.push({ line: ln, level: "warn", msg: `${flight} Flight is on the chart twice. Its commander is the first one.` });
    const node = { id: newId(), parent_id: parent ? parent.id : null, sort: nodes.length, title, holders, line: kind, color, flight, links: [], ln };
    nodes.push(node);
    stack.push({ indent, node });
  });
  // Communication lines, once every box is known: "A34 PFO <-> A4/7 Support" (a chain of three or more links each pair).
  const byTitle = new Map();
  nodes.forEach((n) => { const k = squash(n.title); byTitle.set(k, [...(byTitle.get(k) || []), n]); });
  const linked = (a, b) => a.links.includes(b.id) || b.links.includes(a.id);
  const find = (t, ln) => {
    if (!t) { problems.push({ line: ln, level: "warn", msg: "A communication line needs an office on both sides of <->." }); return null; }
    const hits = byTitle.get(squash(t)) || [];
    if (!hits.length) problems.push({ line: ln, level: "warn", msg: `“${t}” isn't a position on the chart, so no line is drawn to it.` });
    else if (hits.length > 1) problems.push({ line: ln, level: "info", msg: `There are ${hits.length} boxes called “${t}”. The line goes to the first one.` });
    return hits[0] || null;
  };
  // "A <-> B <-> C" links each pair; "A <-> B, C, D" links A to each of B, C and D, unless "B, C, D" is one title.
  const pairsOf = (p) => (p.length === 2 && /[,;]/.test(p[1]) && !byTitle.has(squash(p[1])) ? p[1].split(/\s*[,;]\s*/).map((b) => [p[0], b]) : p.slice(1).map((b, j) => [p[j], b]));
  linkLines.forEach(({ ln, parts }) => pairsOf(parts).forEach(([ta, tb]) => {
    const a = find(ta, ln), b = find(tb, ln);
    if (!a || !b) return;
    if (a === b) problems.push({ line: ln, level: "warn", msg: `“${a.title}” can't have a line to itself.` });
    else if (b.parent_id === a.id || a.parent_id === b.id) problems.push({ line: ln, level: "info", msg: `${a.title} and ${b.title} are already joined by the chain of command.` });
    else if (!linked(a, b)) a.links.push(b.id);
  }));
  return { nodes, problems };
}

// Back to text, for editing. flat: boxes in outline order, each with depth.
export function toOutline(flat) {
  const boxes = flat.map((n) => "  ".repeat(n.depth) + n.title
    + (n.holders.length ? ": " + n.holders.map((h) => h.label).join("; ") : "")
    + (n.line === "opcon" ? " #opcon" : "") + (n.color ? " #" + n.color : "") + (n.flight && flightIn(n.title) !== n.flight ? " #flight" : ""));
  const ids = new Map(flat.map((n) => [n.id, n]));
  // One line per box, "A <-> B, C"; an office whose title has a comma gets a line of its own.
  const links = flat.flatMap((n) => {
    const ts = (n.links || []).filter((id) => ids.has(id)).map((id) => ids.get(id).title), plain = ts.filter((t) => !/[,;]/.test(t));
    return [...(plain.length ? [`${n.title} <-> ${plain.join(", ")}`] : []), ...ts.filter((t) => /[,;]/.test(t)).map((t) => `${n.title} <-> ${t}`)];
  });
  return [...boxes, ...(links.length ? ["", ...links] : [])].join("\n");
}

// Saving replaces every box, so new boxes take the ids of the old ones they stand for: the same title under the
// same parent title first, then the same title anywhere. To-do owners and task routes point at box ids.
export function keepIds(nodes, old) {
  const oldBy = new Map(old.map((n) => [n.id, n])), newBy = new Map(nodes.map((n) => [n.id, n]));
  const map = new Map(), used = new Set();
  const pass = (same) => nodes.forEach((n) => {
    if (map.has(n.id)) return;
    const o = old.find((x) => !used.has(x.id) && squash(x.title) === squash(n.title) && same(n, x));
    if (o) { map.set(n.id, o.id); used.add(o.id); }
  });
  pass((n, o) => squash(newBy.get(n.parent_id)?.title || "") === squash(oldBy.get(o.parent_id)?.title || ""));
  pass(() => true);
  const id = (x) => map.get(x) || x;
  return nodes.map((n) => ({ ...n, id: id(n.id), parent_id: n.parent_id && id(n.parent_id), links: n.links.map(id) }));
}

// A starting point for a new chart: the usual cadet wing, every job open.
export const SAMPLE = `CW/CC: TBD
  GMC Advisor: TBD #opcon
  CW/CD: TBD
    A1/3 Operations: TBD
      A1/3 Deputy: TBD
      A33 Current Ops: TBD
      A35 Future Ops: TBD
      A34 PFO: TBD
      Alpha Flight/CC: TBD
      Bravo Flight/CC: TBD
    A4/7 Support: TBD
      PAO: TBD
      LOGO: TBD
      FO: TBD
    A5/8 Plans and Programs: TBD
      A53 Ops and Plans: TBD
    CW/OGV Standards: TBD

// Communication lines between offices that work together:
A34 PFO <-> A4/7 Support`;
