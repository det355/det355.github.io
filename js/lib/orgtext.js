// The org chart as text: an indented outline, one box per line.
//
//   CW/CC: C/Col Whitaker
//     CW/CD: C/Lt Col Winslow
//       A33 CUOPS: C/Maj Sheridan; C/Capt Tran
//       DLOGO: C/4C                      an open slot
//       GMC Advisor: C/Kimura #opcon     a dashed (OPCON) line; #green, #gold, ... pick a color
//
// Kept apart from the page (and from the database code) so it can be tested on its own.
import { matchCadet } from "./util.js";

export const COLORS = ["green", "gold", "rose", "violet", "teal", "sky", "sand", "slate"];
export const NAMED_COLORS = ["navy", ...COLORS, "gray"];
const RANKS = ["Col", "Lt Col", "Maj", "Capt", "1st Lt", "2d Lt", "2nd Lt", "CMSgt", "SMSgt", "MSgt", "TSgt", "SSgt", "SrA", "A1C", "Amn"];
const squash = (s) => s.replace(/\s+/g, "").toLowerCase();
const RANK_RX = new RegExp(`^(${[...RANKS].sort((a, b) => b.length - a.length).map((r) => r.replace(/ /g, "\\s*")).join("|")})\\.?\\s+`, "i");
const OPEN_RX = /^(?:c\s*\/\s*)?(?:[1-4]c|tbd|tba|vacant|open|none|n\/a|-+)$/i;
export const isOpenLabel = (s) => OPEN_RX.test(String(s || "").trim());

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
    const c = res.cadet, shared = cadets.filter((x) => x.last_name.toLowerCase() === c.last_name.toLowerCase()).length > 1;
    const label = `C/${rank ? rank + " " : ""}${c.last_name}${shared && c.first_name ? ", " + c.first_name[0] + "." : ""}`;
    return { cadet_id: c.id, label, info: res.how !== "exact" ? `“${text}” was read as ${c.first_name ? c.first_name + " " : ""}${c.last_name} (${res.how}).` : null };
  }
  const warn = res.candidates && res.candidates.length
    ? `“${text}” could be ${res.candidates.slice(0, 3).map((c) => `${c.first_name} ${c.last_name}`).join(" or ")}. Add a first name, like “${s}, ${res.candidates[0].first_name}”.`
    : `“${text}” isn't on the roster, so it shows as plain text and can't be tasked.`;
  return { cadet_id: null, label: text, warn };
}

// The whole outline. Returns boxes ready for save_org_chart (plus ln, the line each came from) and problems:
// [{line, level: error|warn|info, msg}]. cadets: the roster to match names against (null skips matching).
// flights: flight names; a title like "Alpha Flight/CC" links that box to Alpha Flight.
export function parseOutline(text, { cadets = null, flights = [], newId = () => crypto.randomUUID() } = {}) {
  const nodes = [], problems = [], stack = [];
  String(text || "").replace(/\t/g, "  ").split(/\r?\n/).forEach((raw, i) => {
    const ln = i + 1;
    if (!raw.trim() || /^\s*\/\//.test(raw)) return;
    const indent = raw.match(/^\s*/)[0].length;
    let line = raw.trim().replace(/^(?:[-*•▪◦·]|\d+[.)])\s+/, "");
    let kind = "solid", color = null;
    line = line.replace(/(^|\s)#([a-z][a-z0-9-]*)/gi, (_, sp, tag) => {
      const t = tag.toLowerCase();
      if (["opcon", "dotted", "dashed"].includes(t)) kind = "opcon";
      else if (NAMED_COLORS.includes(t)) color = t;
      else problems.push({ line: ln, level: "warn", msg: `#${tag} isn't a tag. Use #opcon, or a color: ${NAMED_COLORS.map((c) => "#" + c).join(" ")}.` });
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
    const fm = title.match(/\b([a-z][a-z'-]*)\s+(?:flight|flt)\b/i);
    const flight = (fm && flights.find((f) => f.toLowerCase() === fm[1].toLowerCase())) || null;
    const node = { id: newId(), parent_id: parent ? parent.id : null, sort: nodes.length, title, holders, line: kind, color, flight, ln };
    nodes.push(node);
    stack.push({ indent, node });
  });
  return { nodes, problems };
}

// Back to text, for editing. flat: boxes in outline order, each with depth.
export const toOutline = (flat) => flat.map((n) => "  ".repeat(n.depth) + n.title
  + (n.holders.length ? ": " + n.holders.map((h) => h.label).join("; ") : "")
  + (n.line === "opcon" ? " #opcon" : "") + (n.color ? " #" + n.color : "")).join("\n");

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
    CW/OGV Standards: TBD`;
