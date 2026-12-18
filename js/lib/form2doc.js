// Form 2, the Leadership Attribute Assessment, drawn like the paper form: the layout is worked out once as a list
// of drawing operations, then drawn as an SVG to show on a page (form2SVG) or as a PDF to download (form2PDF).
// The view model holds display strings already:
//   { date: "18 Dec 2026", event: "LLAB 9", trainee: "C/Doe, Jane", instructor: "C/Smith, John",
//     classFlight: "AS200 / Bravo", assessor: "C/Lt Col Roe, Alex", service: "USAF", classLevel: "Lower", other: "",
//     situation: "text", required: ["P1", "C1", "L1"], marks: { P1: 1, C1: -1 }, comments: { C1: "why" },
//     execution: "text", loc: { live: "P", lift: "P", elevate: "F" } }
// Free text too long for its box first takes rows from the other free text box, then shrinks (to 6.5 pt at the
// least), then carries on, on extra pages. Nothing is dropped.
import { OLA, CODES, CHARACTER, markOf, areaTotal, scoreOf, itemName, fullName, sortCodes } from "./form2.js";
import { pdfDoc, clean, widthOf, wrap } from "./pdf.js";

const PW = 792, PH = 612, L = 28, R = 764, T = 28, RH = 556 / 43; // page, margins, one row (the form is 43 rows)
const XM = 448, XG = 584, XN = 728, CW = 12; // left half | Airman | Guardian | N/O, -1, +1 columns, each CW wide
const LW = XM - L, XC = L + LW / 2, XD = L + LW * 0.75; // left half: its middle, the Date and Other cells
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
// The title row: the title, then cells [left, right, label, entry].
function titleRow(s, title, cells) {
  s.text(L + 12, mid(T, 1.15 * RH, 9), title, 9, "B");
  for (const [x0, x1, label, value] of cells) {
    const x = x0 + 4 + widthOf(label, SIZE);
    s.vl(x0, T, y(1.15)); s.text(x0 + 2, mid(T, 1.15 * RH, SIZE), label); s.entry(x, mid(T, 1.15 * RH, VAL), value, x1 - 3 - x);
  }
}

// The form itself. Returns its operations and the free text that didn't fit, by heading.
function front(vm) {
  const s = sheet(), { fill, hl, vl, text, entry } = s, marks = vm.marks || {}, loc = vm.loc || {}, left = {};

  // B. Officer leadership attributes, on the right
  fill(XM, T, XN - XM, y(3.6) - T, LIGHT);
  text((XM + XN) / 2, T + 11.5, "B. OFFICER LEADERSHIP ATTRIBUTES AFROTC Cadets - Intermediate Level of", 7.25, "B", "center");
  text((XM + XN) / 2, T + 20, "Proficiency", 7.25, "B", "center");
  ["N/O", "-1", "+1"].forEach((h, i) => text(XN + CW * (i + 0.5) + SIZE * 0.33, y(2.1) - 2.5, h, SIZE, "R", "left", 0, 90));
  text(XM + 2, y(3.6) - 4, "Airman Proficiency"); text(XG + 2, y(3.6) - 4, "Guardian Proficiency");
  vl(XG, y(2.1), y(3.6)); hl(XM, R, y(2.1));
  const col = (m) => XN + CW * ([1, 0, 2][m + 1] + 0.5); // the middle of the N/O, -1 or +1 column
  OLA.forEach((g, gi) => {
    const top = 3.6 + gi * 6;
    fill(XM, y(top), R - XM, RH, GRAY);
    text(XM + 2, mid(y(top), RH, SIZE), g.name.toUpperCase(), SIZE, "B");
    text(XN + CW * 1.5, mid(y(top), RH, SIZE), signed(areaTotal(marks, g)), SIZE, "R", "center");
    g.items.forEach((it, i) => {
      const b = mid(y(top + 1 + i), RH, SIZE);
      text(XM + 2, b, `${it.code} ${it.airman}`);
      if (it.guardian) text(XG + 2, b, "- " + it.guardian);
      text(col(markOf(marks, it.code)), mid(y(top + 1 + i), RH, 8), "X", 8, "B", "center"); // not marked: N/O
    });
    [1, 2].forEach((c) => vl(XN + CW * c, y(top + 1), y(top + 6)));
  });
  [1, 2].forEach((c) => vl(XN + CW * c, T, y(3.6)));
  for (let i = 0; i <= 31; i++) hl(XM, R, y(3.6 + i));
  vl(XN, T, y(34.6));
  const sb = mid(y(33.6), RH, SIZE);
  fill(XM, y(33.6), XN - XM, RH, GRAY);
  text(XM + (XN - XM) * 0.39, sb, "OLA COMPETENCY SCORE (SUM OF OLA TOTAL)", SIZE, "B", "center");
  text(XN - 8, sb, ">= +1", SIZE, "B", "right");
  text(XN + CW * 1.5, sb, signed(scoreOf(marks)), SIZE, "R", "center");

  // Leader of character: P [ ] [ ] F, an X in the box next to the letter
  text(XM + 2, mid(y(34.6), RH, SIZE), "LEADER OF CHARACTER", SIZE, "B"); hl(XM, R, y(35.6));
  const XP = XM + 52.5, XF = XM + 79, XF2 = XM + 105.5;
  CHARACTER.forEach(([key, name], i) => {
    const top = y([35.6, 36.9, 37.9][i]), h = (i ? 1 : 1.3) * RH, b = mid(top, h, SIZE), v = String(loc[key] || "").toUpperCase();
    text(XP - 3, b, "P", SIZE, "R", "right"); text(XF2 + 3, b, "F"); text(XG + 2, b, name.toUpperCase());
    if (v === "P" || v === "F") text(v === "P" ? (XP + XF) / 2 : (XF + XF2) / 2, mid(top, h, 8), "X", 8, "B", "center");
    [XP, XF, XF2].forEach((x) => vl(x, top, top + h)); hl(XM, R, top + h);
  });
  ["-1 OFFICER TRAINEE DID NOT DEMONSTRATE THIS TRAIT AT THE APPROPRIATE LEVEL", "+1 OFFICER TRAINEE DEMONSTRATED THIS TRAIT AT THE APPROPRIATE LEVEL", "N/O NOT OBSERVED"]
    .forEach((t, i) => { text(XM + (i < 2 ? 6 : 2), mid(y(38.9 + i), RH, 6), t, 6); hl(XM, R, y(39.9 + i)); });
  text(XM + 2, mid(y(41.9), 1.1 * RH, 6.5), "Trainee Signature:", 6.5); text(XG + 2, mid(y(41.9), 1.1 * RH, 6.5), "Assessing Instructor Signature:", 6.5);
  vl(XG, y(41.9), y(43));

  // Title, date and A. Administration, on the left
  titleRow(s, "Leadership Attribute Assessment", [[XD, XM, "Date:", whenOf(vm)]]);
  fill(L, y(1.15), LW, 0.95 * RH, GRAY);
  text(XC, mid(y(1.15), 0.95 * RH, SIZE), "A. ADMINISTRATION", SIZE, "B", "center");
  // A field: a small label in its corner, the entry under it (tall row) or after it
  const field = (x0, x1, row, h, label, value) => {
    const top = y(row), x = h > 1 ? x0 + 6 : x0 + 6 + widthOf(label, 4.75);
    text(x0 + 2, top + 5.2, label, 4.75);
    entry(x, h > 1 ? top + h * RH - 4.5 : mid(top, RH, VAL), value, x1 - 3 - x);
  };
  const XU = L + LW * 0.25, XV = L + LW * 0.375, XK = L + LW * 0.625, ub = mid(y(4.6), RH, 5.5), vb = mid(y(4.6), RH, VAL);
  field(L, XC, 2.1, 1.5, "Trainee Name (Rank Last, First):", vm.trainee);
  field(XC, XM, 2.1, 1.5, "Flight Instructor Name (Rank Last, First):", vm.instructor);
  field(L, XC, 3.6, 1, "Class Number/Flight Number", vm.classFlight);
  field(XC, XM, 3.6, 1, "Assessing Instructor Name (Rank Last, First):", vm.assessor);
  field(L, XU, 4.6, 1, "Not Used:", "");
  field(XD, XM, 4.6, 1, "Other:", vm.other);
  text((XU + XV) / 2, ub, "USAF/USSF:", 5.5, "R", "center"); entry((XV + XC) / 2, vb, vm.service, XC - XV - 4, "center");
  text(XC + 2, ub, "Class (Lower/Upper):", 5.5); entry((XK + XD) / 2, vb, vm.classLevel, XD - XK - 4, "center");
  [XU, XV, XK, XD].forEach((x) => vl(x, y(4.6), y(5.6)));
  vl(XC, y(2.1), y(5.6));
  [1.15, 2.1, 3.6, 4.6, 5.6, 6.6].forEach((r) => hl(L, XM, y(r)));
  text(XC, mid(y(5.6), RH, SIZE), "SITUATION", SIZE, "R", "center");

  // Mission: the competencies the event requires, numbered (three lines at least, two columns past eight)
  const req = sortCodes(vm.required), n = Math.max(3, req.length), cols = n > 8 ? 2 : 1, per = Math.ceil(n / cols), M = 1 + Math.max(4, per);

  // Situation and execution share what's left: the situation box grows past its 4 rows if the execution has room,
  // then both shrink together; what still won't fit at the smallest size goes on extra pages
  const sit = paras(vm.situation), comments = vm.comments || {};
  const notes = [-1, 1].flatMap((m) => CODES.filter((c) => markOf(marks, c) === m && String(comments[c] || "").trim()))
    .flatMap((c) => paras(comments[c], `${itemName(c)} (${signed(markOf(marks, c))}):`));
  const general = paras(vm.execution), exe = [...notes, ...(notes.length && general.length ? [["", ""]] : []), ...general];
  const TW = LW - 2 * PAD - 2, avail = 43 - 6.6 - 1 - M - 1;
  const sRows = (k, f) => Math.max(4, Math.ceil((2 * PAD + tall(k, f)) / RH - 1e-6));
  const eRows = (k, f) => Math.ceil((EX + PAD + tall(k, f)) / RH - 1e-6);
  let f = BODY, sl, el, S;
  for (; ; f -= 0.25) {
    sl = lay(sit, f, TW); el = lay(exe, f, TW); S = sRows(sl.length, f);
    if (S + eRows(el.length, f) <= avail || f <= MIN) break;
  }
  if (S + eRows(el.length, f) > avail) S = Math.max(4, Math.min(S, avail - eRows(el.length, f)));
  const box = (head, ps, lines, top, h) => {
    const cap = fits(h, f), k = lines.length > cap ? Math.max(0, cap - 1) : lines.length;
    draw(s, lines.slice(0, k), L + PAD + 1, top, f);
    if (k < lines.length) {
      text(XM - PAD - 1, top + f * 0.8 + (cap - 1) * f * LEAD, "(continued on next page)", MIN, "I", "right");
      left[head] = rest(ps, lines, k);
    }
  };
  box("SITUATION", sit, sl, y(6.6) + PAD, S * RH - 2 * PAD);

  const mt = 6.6 + S, et = mt + 1 + M;
  text(XC, mid(y(mt), RH, SIZE), "MISSION", SIZE, "R", "center");
  text(L + PAD, mid(y(mt + 1), RH, SIZE), "TRAINEE OLA OBJECTIVES (OR COMPETENCIES):");
  const cw = LW / cols, ms = Math.min(BODY, ...req.map((c) => (cw - 18) / widthOf(fullName(c), 1)));
  for (let i = 0; i < n; i++) {
    const x = L + PAD + Math.floor(i / per) * cw, b = mid(y(mt + 2 + (i % per)), RH, ms);
    text(x, b, String(i + 1), ms);
    if (req[i]) text(x + (n > 9 ? 12 : 9), b, fullName(req[i]), ms);
  }
  text(XC, mid(y(et), RH, SIZE), "EXECUTION", SIZE, "R", "center");
  text(L + PAD, y(et + 1) + PAD + SIZE * 0.8, 'Comments Mandatory for any "Does Not Meet" Marks:');
  box("EXECUTION", exe, el, y(et + 1) + EX, y(43) - y(et + 1) - EX - PAD);
  [mt, mt + 1, et, et + 1].forEach((r) => hl(L, XM, y(r)));

  hl(L, R, T); hl(L, R, y(43)); vl(L, T, y(43)); vl(XM, T, y(43)); vl(R, T, y(43));
  return { ops: s.ops, left };
}

// Extra pages for free text that didn't fit: two columns, each part under its own heading, as many pages as it takes.
function more(vm, left) {
  const pages = [], half = (R - L) / 2, W = half - 2 * PAD - 2, XT = L + half + 200;
  let s, c, top;
  const start = () => {
    pages.push((s = sheet()));
    titleRow(s, "Leadership Attribute Assessment (continued)", [[L + half, XT, "Trainee:", vm.trainee], [XT, R, "Date:", whenOf(vm)]]);
    s.hl(L, R, T); s.hl(L, R, y(1.15)); s.vl(L, T, y(1.15)); s.vl(R, T, y(1.15));
    c = 0; top = y(1.15);
  };
  const end = () => { const x0 = L + c * half; s.vl(x0, y(1.15), top); s.vl(x0 + half, y(1.15), top); };
  const next = () => { end(); if (c) start(); else { c = 1; top = y(1.15); } };
  start();
  for (const [head, ps] of Object.entries(left)) {
    let lines = lay(ps, BODY, W);
    while (lines.length) {
      if (fits(y(43) - top - RH - 2 * PAD, BODY) < 1) next();
      const x0 = L + c * half;
      s.text(x0 + half / 2, mid(top, RH, SIZE), head + " (continued)", SIZE, "R", "center");
      s.hl(x0, x0 + half, (top += RH));
      const k = Math.min(lines.length, fits(y(43) - top - 2 * PAD, BODY));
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
