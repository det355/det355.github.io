// Form 2, the Leadership Attribute Assessment, drawn like the paper form (OTS Form 2, AFROTC Modified 23 Aug 24): the layout is worked out once as a list
// of drawing operations, then drawn as an SVG to show on a page (form2SVG) or as a PDF to download (form2PDF).
// The view model holds display strings already:
//   { date: "18 Dec 2026", event: "LLAB 9", trainee: "C/Doe, Jane", instructor: "C/Smith, John",
//     classFlight: "AS200 / Bravo", assessor: "C/Lt Col Roe, Alex", service: "USAF", classLevel: "BC", other: "",
//     situation: "text", marks: { P1: 1, C1: -1 }, comments: { C1: "why" },
//     execution: "text", loc: { live: "P", lift: "P", elevate: "F" } }
// Free text too long for its box first takes rows from the other free text box, then shrinks (to 6.5 pt at the
// least), then carries on, on extra pages. Nothing is dropped.
import { OLA, CODES, CHARACTER, markOf, areaTotal, scoreOf, itemName } from "./form2.js";
import { pdfDoc, clean, widthOf, wrap } from "./pdf.js";

const PW = 792, PH = 612, L = 28, R = 764, T = 28, ROWS = 46, RH = 544 / ROWS; // page, margins, one row (the form is 46 rows)
const CW = 15.5, XN = R - 3 * CW, XM = 383, XG = 519; // N/O, -1, +1 columns, each CW wide | left half | Airman | Guardian
const LW = XM - L, XC = L + LW * 0.487, XD = L + LW * 0.676, XU = L + LW * 0.3, XK = L + LW * 0.743; // left half's cells
const SIZE = 7.5, VAL = 8.5, BODY = 8, MIN = 6.5, LEAD = 1.2, PAD = 3, EX = 12; // labels, entries, free text, its leading
const GRAY = 0.83, LIGHT = 0.95;
const y = (row) => T + row * RH;
const mid = (top, h, size) => top + h / 2 + size * 0.33; // the baseline that centers capitals in a box
const signed = (v) => (v > 0 ? "+" + v : String(v));
const whenOf = (vm) => [vm.date, vm.event].map(clean).filter(Boolean).join(" · ");

// A page being drawn: ["r", x, y, w, h, gray] fills, ["l", x1, y1, x2, y2] rules, ["t", x, y, text, size, font,
// align, fit, rotate] text on a baseline (fit squeezes text wider than that; rotate is counterclockwise).
function sheet() {
  const ops = [];
  const text = (x, y0, s, size = SIZE, font = "R", align = "left", fit = 0, rot = 0) => (s = clean(s)) && ops.push(["t", x, y0, s, size, font, align, fit, rot]);
  return {
    ops, text,
    fill: (x, y0, w, h, g) => ops.push(["r", x, y0, w, h, g]),
    hl: (x1, x2, y0) => ops.push(["l", x1, y0, x2, y0]),
    vl: (x, y1, y2) => ops.push(["l", x, y1, x, y2]),
    // An entry written in a cell: smaller (down to 6 pt) when it's long, then squeezed if it still doesn't fit
    entry: (x, y0, s, room, align = "left") => { const w = widthOf(s, VAL); text(x, y0, s, w > room ? Math.max(6, (VAL * room) / w) : VAL, "R", align, room); },
  };
}

// Free text as paragraphs [lead-in, text], one per line typed; the lead-in is bold, before the first.
const paras = (t, lead = "") => (String(t ?? "").trim() ? String(t).trim().split(/\r\n?|\n/).map((p, i) => [i ? "" : lead, p]) : []);
const indent = (lead, size) => (lead ? widthOf(lead, size, "B") + size / 4 : 0);
// Paragraphs wrapped to a width: lines [lead-in, text, paragraph].
const lay = (ps, size, width) => ps.flatMap(([lead, t], p) => wrap(t, size, width, "R", indent(lead, size)).map((s, i) => [i ? "" : lead, s, p]));
// How many lines fit in a height, and the height n lines take.
const fits = (h, size) => Math.max(0, Math.floor((h - size * 1.05) / (size * LEAD) + 1e-6) + 1);
const tall = (n, size) => (n ? size * 1.05 + (n - 1) * size * LEAD : 0);
const draw = (s, lines, x, top, size) => lines.forEach(([lead, t], i) => {
  const b = top + size * 0.8 + i * size * LEAD;
  s.text(x, b, lead, size, "B");
  s.text(x + indent(lead, size), b, t, size);
});
// What is left of paragraphs after their first k lines (each line is a piece of its clean paragraph).
function rest(ps, lines, k) {
  if (k >= lines.length) return [];
  const p = lines[k][2], t = clean(ps[p][1]), done = lines.slice(0, k).filter((l) => l[2] === p);
  let at = 0;
  for (const l of done) at = t.indexOf(l[1], at) + l[1].length;
  return [[done.length ? "" : ps[p][0], t.slice(at).trim()], ...ps.slice(p + 1)];
}
// The title row of an extra page: the title, then cells [left, right, label, entry].
function titleRow(s, title, cells) {
  s.text(L + 12, mid(T, 1.6 * RH, 9), title, 9, "B");
  for (const [x0, x1, label, value] of cells) {
    const x = x0 + 4 + widthOf(label, SIZE);
    s.vl(x0, T, y(1.6)); s.text(x0 + 2, mid(T, 1.6 * RH, SIZE), label); s.entry(x, mid(T, 1.6 * RH, VAL), value, x1 - 3 - x);
  }
}

// Text in pieces on one baseline, [text, size, font, raised] each (raised: a superscript reference), from x or
// centered on it; squeezed to room if it's wider. Returns its width.
function run(s, x, b, parts, room = Infinity, align = "left") {
  // a space at either end of a piece is kept as room (text itself is set trimmed)
  const wide = ([t, size, font = "R"]) => widthOf(t, size, font) + (t.length - t.trim().length) * size * 0.25;
  const w = parts.reduce((a, p) => a + wide(p), 0), k = Math.min(1, room / w);
  let at = align === "center" ? x - (w * k) / 2 : x;
  for (const p of parts) {
    const [t, size, font = "R", up] = p, lead = (t.length - t.trimStart().length) * size * 0.25 * k;
    s.text(at + lead, b - (up ? size * 0.9 : 0), t, size * k, font, "left", widthOf(t, size, font) * k);
    at += wide(p) * k;
  }
  return w * k;
}
const REF = 4.4; // superscript references
const ref = (t) => [" " + t, REF, "R", true];
// A box to put an X in.
const square = (s, x, top, w, h) => { s.hl(x, x + w, top); s.hl(x, x + w, top + h); s.vl(x, top, top + h); s.vl(x + w, top, top + h); };

// The form itself. Returns its operations and the free text that didn't fit, by heading.
function front(vm) {
  const s = sheet(), { fill, hl, vl, text, entry } = s, marks = vm.marks || {}, loc = vm.loc || {}, left = {};
  const X = (x, top, h) => text(x, mid(top, h, 8), "X", 8, "B", "center");

  // B. Officer leadership attributes, on the right: four header lines, then each area, its five competencies
  fill(XM, T, XN - XM, y(4.4) - T, LIGHT);
  text((XM + XN) / 2, T + 10, "B. OFFICER LEADERSHIP ATTRIBUTES", 8.5, "B", "center");
  text((XM + XN) / 2, T + 20.5, "AFROTC Cadets at Detachments: Basic Level of Proficiency", 8, "R", "center");
  text((XM + XN) / 2, T + 30.5, "AFROTC Cadets at Field Training: Intermediate Level of Proficiency", 8, "R", "center");
  run(s, (XM + XN) / 2, mid(y(3.4), RH, 6.5), [["Airman", 6.5], ref("reference to AFH 36-2647"), [" - Guardian Competency", 6.5], ref("reference to USSF Competency Framework Oct 22")], XN - XM - 6, "center");
  hl(XM, XN, y(3.4));
  ["N/O", "-1", "+1"].forEach((h, i) => text(XN + CW * (i + 0.5) + SIZE * 0.33, y(4.4) - 4, h, SIZE, "R", "left", 0, 90));
  const col = (m) => XN + CW * ([1, 0, 2][m + 1] + 0.5); // the middle of the N/O, -1 or +1 column
  OLA.forEach((g, gi) => {
    const top = 4.4 + gi * 6, b = mid(y(top), RH, SIZE);
    fill(XM, y(top), XN - XM, RH, GRAY);
    run(s, XM + 2, b, [[g.name.toUpperCase(), SIZE, "B"], ...(g.ref ? [ref(g.ref)] : [])]);
    text(XN - 4, b, "OLA Total (-1, 0, +1):", SIZE, "R", "right");
    text(XN + CW * 1.5, mid(y(top), RH, 8.5), signed(areaTotal(marks, g)), 8.5, "R", "center");
    g.items.forEach((it, i) => {
      const r = y(top + 1 + i), ib = mid(r, RH, SIZE), f = it.bold ? "B" : "R";
      run(s, XM + 2, ib, [[`${it.code} ${it.airman}`, SIZE, f], ref(it.ref)], (it.guardians.length ? XG : XN) - XM - 4);
      if (it.guardians.length) run(s, XG + 2, ib, [["- ", SIZE], ...it.guardians.flatMap(([n, rf], k) => [[(k ? " / " : "") + n, SIZE], ref(rf)])], XN - XG - 5);
      X(col(markOf(marks, it.code)), r, RH); // not marked: N/O
    });
    [1, 2].forEach((c) => vl(XN + CW * c, y(top + 1), y(top + 6)));
  });
  [1, 2].forEach((c) => vl(XN + CW * c, T, y(4.4)));
  for (let i = 0; i <= 30; i++) hl(XM, R, y(4.4 + i));

  // The score
  const st = y(34.4), sh = 1.9 * RH, sb = mid(st, sh, 9.5);
  fill(XM, st, XN - XM, sh, GRAY);
  text(XM + (XN - XM) * 0.43, sb, "OLA COMPETENCY SCORE (SUM OF OLA TOTAL)", 9.5, "B", "center");
  text(XN - 6, sb, "+1 = PASS", 6, "B", "right");
  const gx = XN - 6 - widthOf("+1 = PASS", 6, "B") - widthOf(">", 6, "B");
  text(gx, sb, ">", 6, "B"); hl(gx, gx + widthOf(">", 6, "B"), sb + 1.2);
  text(XN + CW * 1.5, mid(st, sh, 11), signed(scoreOf(marks)), 11, "R", "center");
  vl(XN, T, st + sh); hl(XM, R, st + sh);

  // Leader of character: P [ ][ ] F, an X in the box next to the letter
  const lt = y(36.3);
  text((XM + R) / 2, mid(lt, RH, 8.5), "LEADER OF CHARACTER", 8.5, "B", "center"); hl(XM, R, lt + RH);
  const XP = XM + 50, BW = 13;
  CHARACTER.forEach(([key, name], i) => {
    const top = y(37.45 + i * 1.05), h = 0.95 * RH, b = mid(top, h, 6.5), v = String(loc[key] || "").toUpperCase();
    text(XP - 4, b, "P", 6.5, "R", "right"); text(XP + 2 * BW + 4, b, "F", 6.5); text(XP + 2 * BW + 14, b, name.toUpperCase(), 6.5);
    square(s, XP, top, BW, h); square(s, XP + BW, top, BW, h);
    if (v === "P" || v === "F") X(XP + BW * (v === "P" ? 0.5 : 1.5), top, h);
  });
  hl(XM, R, y(40.7));
  [["-1", "OFFICER TRAINEE DID NOT DEMONSTRATE THIS TRAIT AT THE APPROPRIATE PROFICIENCY LEVEL"], ["+1", "OFFICER TRAINEE DEMONSTRATED THIS TRAIT AT THE APPROPRIATE PROFICIENCY LEVEL"], ["N/O", "NOT OBSERVED"]]
    .forEach(([k, t], i) => { const b = mid(y(40.75 + i * 0.88), 0.88 * RH, 6); text(XM + 3, b, k, 6); text(XM + (i < 2 ? 13 : 19), b, t, 6); });
  hl(XM, R, y(43.4));
  const XS = XM + (R - XM) * 0.73;
  text(XM + 3, y(43.4) + 9, "Trainee Signature:", 7.5); text(XS + 3, y(43.4) + 9, "Assessing Instructor Signature :", 7.5);
  vl(XS, y(43.4), y(ROWS));

  // Title, date and A. Administration, on the left
  text(L + 12, mid(T, 2.2 * RH, 9.5), "LEADERSHIP ATTRIBUTE ASSESSMENT", 9.5, "B");
  vl(XD, T, y(2.2)); text(XD + 2, T + 6.5, "Date:", 5.5, "B"); entry(XD + 6, y(2.2) - 4.5, whenOf(vm), XM - XD - 9);
  fill(L, y(2.2), LW, RH, GRAY);
  text(XC, mid(y(2.2), RH, 8.5), "A. ADMINISTRATION", 8.5, "B", "center");
  // A field: a small label in its corner, the entry under it
  const field = (x0, x1, r0, r1, label, value) => { text(x0 + 2, y(r0) + 6.5, label, 5.5, "B"); entry(x0 + 6, y(r1) - 4.5, value, x1 - x0 - 9); };
  field(L, XC, 3.2, 5.3, "Trainee Name (Rank Last, First):", vm.trainee);
  field(XC, XM, 3.2, 5.3, "Flight Instructor Name (Rank Last, First):", vm.instructor);
  field(L, XC, 5.3, 7.2, "Class Number/Flight Number:", vm.classFlight);
  field(XC, XM, 5.3, 7.2, "Assessing Instructor Name (Rank Last, First):", vm.assessor);
  field(L, XU, 7.2, 9.2, "Not Used:", "");
  field(XK, XM, 7.2, 9.2, "Other:", vm.other);
  // USAF / USSF and BC / BCL: a box under each, an X in the one that applies
  const nt = y(7.2), bt = nt + 10.5, bh = 9, bw = 15;
  const pick = (cx, on) => { square(s, cx - bw / 2, bt, bw, bh); if (on) X(cx, bt, bh); };
  text((XU + XC) / 2, nt + 8, "USAF / USSF", 7.5, "B", "center");
  ["USAF", "USSF"].forEach((v, i) => pick(XU + (XC - XU) * (i ? 0.7 : 0.3), vm.service === v));
  const cl = vm.classLevel || "";
  text((XC + XK) / 2, nt + 7.5, "Class", 7, "B", "center");
  ["BC", "BCL"].forEach((v, i) => { const cx = XC + (XK - XC) * (i ? 0.76 : 0.24); text(cx, nt + 8.5, v, 5.5, "B", "center"); pick(cx, cl === v); });
  if (cl && !["BC", "BCL"].includes(cl)) entry((XC + XK) / 2, bt + bh - 1, cl, (XK - XC) * 0.3, "center"); // an older Form 2's Lower or Upper
  [XU, XK].forEach((x) => vl(x, y(7.2), y(9.2)));
  vl(XC, y(3.2), y(9.2));
  [2.2, 3.2, 5.3, 7.2, 9.2, 10.2].forEach((r) => hl(L, XM, y(r)));
  text(XC, mid(y(9.2), RH, 8), "SITUATION", 8, "B", "center");

  // Situation and execution share the rest: the situation box grows past its 2 rows if the execution has room,
  // then both shrink together; what still won't fit at the smallest size goes on extra pages
  const sit = paras(vm.situation), comments = vm.comments || {};
  const notes = [-1, 1].flatMap((m) => CODES.filter((c) => markOf(marks, c) === m && String(comments[c] || "").trim()))
    .flatMap((c) => paras(comments[c], `${itemName(c)} (${signed(markOf(marks, c))}):`));
  const general = paras(vm.execution), exe = [...notes, ...(notes.length && general.length ? [["", ""]] : []), ...general];
  const TW = LW - 2 * PAD - 2, avail = ROWS - 10.2 - 1;
  const sRows = (k, f) => Math.max(2, Math.ceil((2 * PAD + tall(k, f)) / RH - 1e-6));
  const eRows = (k, f) => Math.ceil((EX + PAD + tall(k, f)) / RH - 1e-6);
  let f = BODY, sl, el, S;
  for (; ; f -= 0.25) {
    sl = lay(sit, f, TW); el = lay(exe, f, TW); S = sRows(sl.length, f);
    if (S + eRows(el.length, f) <= avail || f <= MIN) break;
  }
  if (S + eRows(el.length, f) > avail) S = Math.max(2, Math.min(S, avail - eRows(el.length, f)));
  const box = (head, ps, lines, top, h) => {
    const cap = fits(h, f), k = lines.length > cap ? Math.max(0, cap - 1) : lines.length;
    draw(s, lines.slice(0, k), L + PAD + 1, top, f);
    if (k < lines.length) {
      text(XM - PAD - 1, top + f * 0.8 + (cap - 1) * f * LEAD, "(continued on next page)", MIN, "I", "right");
      left[head] = rest(ps, lines, k);
    }
  };
  box("SITUATION", sit, sl, y(10.2) + PAD, S * RH - 2 * PAD);
  const et = 10.2 + S;
  text(XC, mid(y(et), RH, 8), "EXECUTION", 8, "B", "center");
  text(L + PAD, y(et + 1) + PAD + SIZE * 0.8, "Comments Mandatory for any 'Does Not Meet' Marks:");
  box("EXECUTION", exe, el, y(et + 1) + EX, y(ROWS) - y(et + 1) - EX - PAD);
  [et, et + 1].forEach((r) => hl(L, XM, y(r)));

  hl(L, R, T); hl(L, R, y(ROWS)); vl(L, T, y(ROWS)); vl(XM, T, y(ROWS)); vl(R, T, y(ROWS));
  text(L, y(ROWS) + 10, "OTS Form 2, 20240119", 7); text(L, y(ROWS) + 18.5, "AFROTC Modified 23 Aug 24", 7);
  return { ops: s.ops, left };
}

// Extra pages for free text that didn't fit: two columns, each part under its own heading, as many pages as it takes.
function more(vm, left) {
  const pages = [], half = (R - L) / 2, W = half - 2 * PAD - 2, XT = L + half + 200;
  let s, c, top;
  const start = () => {
    pages.push((s = sheet()));
    titleRow(s, "LEADERSHIP ATTRIBUTE ASSESSMENT (continued)", [[L + half, XT, "Trainee:", vm.trainee], [XT, R, "Date:", whenOf(vm)]]);
    s.hl(L, R, T); s.hl(L, R, y(1.6)); s.vl(L, T, y(1.6)); s.vl(R, T, y(1.6));
    c = 0; top = y(1.6);
  };
  const end = () => { const x0 = L + c * half; s.vl(x0, y(1.6), top); s.vl(x0 + half, y(1.6), top); };
  const next = () => { end(); if (c) start(); else { c = 1; top = y(1.6); } };
  start();
  for (const [head, ps] of Object.entries(left)) {
    let lines = lay(ps, BODY, W);
    while (lines.length) {
      if (fits(y(ROWS) - top - RH - 2 * PAD, BODY) < 1) next();
      const x0 = L + c * half;
      s.text(x0 + half / 2, mid(top, RH, SIZE), head + " (continued)", SIZE, "R", "center");
      s.hl(x0, x0 + half, (top += RH));
      const k = Math.min(lines.length, fits(y(ROWS) - top - 2 * PAD, BODY));
      draw(s, lines.slice(0, k), x0 + PAD + 1, top + PAD, BODY);
      s.hl(x0, x0 + half, (top += tall(k, BODY) + 2 * PAD));
      if ((lines = lines.slice(k)).length) next();
    }
  }
  end();
  return pages.map((p) => p.ops);
}

// Every page of one Form 2, each a list of operations: fills first, then rules, then text.
function layout(vm) {
  const { ops, left } = front((vm = vm || {}));
  return [ops, ...(Object.keys(left).length ? more(vm, left) : [])].map((p) => p.sort((a, b) => "rlt".indexOf(a[0]) - "rlt".indexOf(b[0])));
}

const fmt = (v) => String(+(+v).toFixed(2));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hex = (g) => "#" + Math.round(g * 255).toString(16).padStart(2, "0").repeat(3);
function svgPage(ops) {
  let fills = "", d = "", texts = "";
  for (const o of ops) {
    if (o[0] === "r") fills += `<rect x="${fmt(o[1])}" y="${fmt(o[2])}" width="${fmt(o[3])}" height="${fmt(o[4])}" fill="${hex(o[5])}"/>`;
    else if (o[0] === "l") d += `M${fmt(o[1])} ${fmt(o[2])}L${fmt(o[3])} ${fmt(o[4])}`;
    else {
      // textLength holds the text to the width it was laid out for, even where the font differs a little
      const [, x, b, t, size, font, align, fit, rot] = o, w = Math.min(widthOf(t, size, font), fit || Infinity);
      texts += `<text x="${fmt(x)}" y="${fmt(b)}" font-size="${fmt(size)}"${font === "B" ? ' font-weight="bold"' : font === "I" ? ' font-style="italic"' : ""}` +
        `${align === "left" ? "" : ` text-anchor="${align === "center" ? "middle" : "end"}"`}${rot ? ` transform="rotate(${-rot} ${fmt(x)} ${fmt(b)})"` : ""}` +
        ` textLength="${fmt(w)}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text>`;
    }
  }
  return `<rect width="${PW}" height="${PH}" fill="#fff"/>${fills}<path d="${d}" fill="none" stroke="#000" stroke-width=".5" stroke-linecap="square"/>${texts}`;
}

// The Form 2 as an SVG string that fills its container's width. Extra pages, if any, stack below the first.
export function form2SVG(vm = {}) {
  const pages = layout(vm), GAP = 16, h = pages.length * (PH + GAP) - GAP;
  const label = ["Form 2, Leadership Attribute Assessment", clean(vm.trainee), whenOf(vm)].filter(Boolean).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${h}" width="100%" role="img" aria-label="${esc(label)}" ` +
    `fill="#000" font-family="'Times New Roman', Times, serif" style="height:auto;display:block;font-kerning:none;font-variant-ligatures:none">` +
    pages.map((ops, i) => `<g${i ? ` transform="translate(0 ${i * (PH + GAP)})"` : ""}>${svgPage(ops)}</g>`).join("") + "</svg>";
}

// One or more Form 2s as a PDF (Uint8Array): US Letter landscape, a page each, plus any extra pages their text needs.
export function form2PDF(vms) {
  const list = [].concat(vms || []).filter(Boolean);
  const doc = pdfDoc({ title: list.length === 1 ? ["Form 2", clean(list[0].trainee), clean(list[0].date)].filter(Boolean).join(" - ") : "Form 2" });
  for (const vm of list.length ? list : [{}]) for (const ops of layout(vm)) {
    doc.page(PW, PH);
    for (const [k, ...a] of ops) {
      if (k === "r") doc.rect(a[0], a[1], a[2], a[3], { fill: a[4] });
      else if (k === "l") doc.line(...a);
      else doc.text(a[0], a[1], a[2], { size: a[3], font: a[4], align: a[5], fit: a[6], rotate: a[7] });
    }
  }
  return doc.bytes();
}
