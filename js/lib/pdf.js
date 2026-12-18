// A tiny PDF writer: pages of any size with lines, rectangles and text in the standard Times fonts, drawn with the
// origin at the top left and sizes in points. No dependencies. It also measures and wraps text exactly as the PDF
// will set it, so a layout can be planned first and drawn on any back end.
//   const doc = pdfDoc({ title: "Form 2" });
//   doc.page(792, 612).line(36, 40, 756, 40).text(396, 30, "Hello", { font: "B", size: 12, align: "center" });
//   const bytes = doc.bytes(); // Uint8Array

export const FONTS = { R: "Times-Roman", B: "Times-Bold", I: "Times-Italic" };

// Glyph widths in 1/1000 em for cp1252 codes 32 to 255, two base-36 digits each, measured from Times New Roman
// (same widths as the standard Times fonts).
const W36 = {
  R: "6y99bcdwdwn5lm509999dwfo6y996y7qdwdwdwdwdwdwdwdwdwdw7q7qfofofoccplk2ijijk2gzfgk2k299atk2gzopk2k2fgk2ijfggzk2k2q8" +
    "k2k2gz997q99d1dw99ccdwccdwcc99dwdw7q7qdw7qlmdwdwdwdw99at7qdwdwk2dwdwccdc5kdcf1lmdw0099dwccrsdwdw99rsfg99op00gz00" +
    "009999cccc9qdwrs99r8at99k200cck26y99dwdwdwdw5kdw99l47odwfo99l4dwb4f98c8c99g0cl99998c8mdwkukukucck2k2k2k2k2k2opij" +
    "gzgzgzgz99999999k2k2k2k2k2k2k2fok2k2k2k2k2k2fgdwccccccccccccijcccccccccc7q7q7q7qdwdwdwdwdwdwdwf9dwdwdwdwdwdwdwdw",
  B: "6y99ffdwdwrsn57q9999dwfu6y996y7qdwdwdwdwdwdwdwdwdwdw9999fufufudwpuk2ijk2k2ijgzlmlmatdwlmijq8k2lmgzlmk2fgijk2k2rs" +
    "k2k2ij997q99g5dw99dwfgccfgcc99dwfg7q99fg7qn5fgdwfgfgccat99fgdwk2dwdwccay64ayeglmdw0099dwdwrsdwdw99rsfg99rs00ij00" +
    "009999dwdw9qdwrs99rsat99k200cck26y99dwdwdwdw64dw99kr8cdwfu99krdwb4f98c8c99g0f09a998c96dwkukukudwk2k2k2k2k2k2rsk2" +
    "ijijijijatatatatk2k2lmlmlmlmlmfulmk2k2k2k2k2gzfgdwdwdwdwdwdwk2cccccccccc7q7q7q7qdwfgdwdwdwdwdwf9dwfgfgfgfgdwfgdw",
  I: "6y99bodwdwn5lm5y9999dwir6y996y7qdwdwdwdwdwdwdwdwdwdw9999iririrdwpkgzgzijk2gzgzk2k299ccijfgn5ijk2gzk2gzdwfgk2gzn5" +
    "gzfgfgat7qatbqdw99dwdwccdwcc7qdwdw7q7qcc7qk2dwdwdwdwatat7qdwccijccccatb47nb4f1lmdw0099dwfgopdwdw99rsdw99q800fg00" +
    "009999fgfg9qdwop99r8at99ij00atfg6yatdwdwdwdw7ndw99l47odwir99l4dwb4f98c8c99g0ej6y998c8mdwkukukudwgzgzgzgzgzgzopij" +
    "gzgzgzgz99999999k2ijk2k2k2k2k2irk2k2k2k2k2fggzdwdwdwdwdwdwdwijcccccccccc7q7q7q7qdwdwdwdwdwdwdwf9dwdwdwdwdwccdwcc",
};
const WIDTH = Object.fromEntries(Object.entries(W36).map(([f, s]) => [f, Array.from({ length: 224 }, (_, i) => parseInt(s.substr(i * 2, 2), 36))]));

// WinAnsi (cp1252) codes 128 to 159; the five unused ones are left blank.
const HI = "€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ";
const code = (ch) => { const c = ch.charCodeAt(0); return (c > 31 && c < 127) || (c > 159 && c < 256) ? c : ch !== " " && HI.includes(ch) ? 128 + HI.indexOf(ch) : 0; };
const LOOK = { "−": "-", "‐": "-", "‑": "-", "′": "'", "″": '"', "≤": "<=", "≥": ">=", "→": "->", "←": "<-", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i" };

// Text as the Times fonts can set it: runs of white space become one space, and a character WinAnsi lacks becomes
// a plain look-alike ("ő" → "o", "−" → "-") or "?". Measure, wrap and draw this, and every back end shows the same.
export const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim()
  .replace(/[^ -~\xa0-\xff]/gu, (ch) => (code(ch) ? ch : LOOK[ch] || ch.normalize("NFKD").replace(/[^ -~\xa0-\xff]/g, "") || "?"));

const units = (s, font) => { let w = 0; for (const ch of s) w += WIDTH[font][(code(ch) || 63) - 32]; return w; };
// Width in points of text at a size, in "R", "B" or "I".
export const widthOf = (s, size, font = "R") => (units(clean(s), font) * size) / 1000;

// Lines no wider than width (points). "\n" starts a new paragraph (a blank line stays blank), a word too long for
// a line is split, and the first line can start indent points in, after a lead-in drawn separately. Each line is a
// piece of clean(paragraph), so a caller can find where any line starts.
export function wrap(text, size, width, font = "R", indent = 0) {
  const max = (width * 1000) / size, sp = WIDTH[font][0], out = [];
  let room = max - (indent * 1000) / size;
  for (const para of String(text ?? "").split(/\r\n?|\n/)) {
    let line = "", lw = 0;
    for (let word of clean(para).split(" ").filter(Boolean)) {
      let ww = units(word, font);
      if (line && lw + sp + ww <= room) { line += " " + word; lw += sp + ww; continue; }
      if (!line && ww <= room) { line = word; lw = ww; continue; }
      if (line || room < max) { out.push(line); room = max; }
      while (ww > room) { // longer than a whole line: as much as fits, then the rest on the next line
        let i = 1;
        while (i < word.length && units(word.slice(0, i + 1), font) <= room) i++;
        out.push(word.slice(0, i)); word = word.slice(i); ww = units(word, font);
      }
      line = word; lw = ww;
    }
    out.push(line); room = max;
  }
  return out;
}

const num = (v) => String(+(+v).toFixed(2)); // 2 decimals is plenty in points, and no "-0" or exponents
const str = (s) => "(" + Array.from(clean(s), (ch) => String.fromCharCode(code(ch) || 63)).join("").replace(/[\\()]/g, "\\$&") + ")";
const hex16 = (s) => "<FEFF" + Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("") + ">"; // UTF-16

// A new document. info.title goes in the file's properties. Gray levels run from 0 (black) to 1 (white).
export function pdfDoc(info = {}) {
  const pages = [];
  let ops = [], H = 0;
  const doc = {
    // Starts a new page (US Letter landscape unless told otherwise); drawing goes on it until the next one.
    page(w = 792, h = 612) { pages.push({ w, h, ops: (ops = ["2 J"]) }); H = h; return doc; },
    line(x1, y1, x2, y2, { width = 0.5, gray = 0 } = {}) {
      ops.push(`${num(width)} w ${num(gray)} G ${num(x1)} ${num(H - y1)} m ${num(x2)} ${num(H - y2)} l S`);
      return doc;
    },
    // A rectangle from its top left corner: filled, stroked or both (fill and stroke are gray levels).
    rect(x, y, w, h, { fill = null, stroke = null, width = 0.5 } = {}) {
      const f = fill != null, s = stroke != null;
      if (f || s) ops.push(`${f ? num(fill) + " g " : ""}${s ? `${num(width)} w ${num(stroke)} G ` : ""}${num(x)} ${num(H - y - h)} ${num(w)} ${num(h)} re ${f && s ? "B" : f ? "f" : "S"}`);
      return doc;
    },
    // Text on a baseline at y. align is "left", "center" or "right" of x; rotate turns it counterclockwise (degrees)
    // around x, y; text wider than fit (points) is squeezed to fit.
    text(x, y, s, { font = "R", size = 10, align = "left", gray = 0, rotate = 0, fit = 0 } = {}) {
      s = clean(s);
      if (!s) return doc;
      let w = widthOf(s, size, font);
      const z = fit && w > fit ? fit / w : 1, a = (rotate * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
      w *= z;
      const d = align === "center" ? -w / 2 : align === "right" ? -w : 0;
      ops.push(`BT ${num(gray)} g /F${"RBI".indexOf(font) + 1} ${num(size)} Tf ${z < 1 ? num(z * 100) + " Tz " : ""}` +
        `${num(c)} ${num(n)} ${num(-n)} ${num(c)} ${num(x + d * c)} ${num(H - y + d * n)} Tm ${str(s)} Tj${z < 1 ? " 100 Tz" : ""} ET`);
      return doc;
    },
    // The finished file. Objects: 1 catalog, 2 page tree, 3 to 5 fonts, 6 info, then each page and its contents.
    bytes() {
      let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
      const at = [];
      const obj = (n, body) => { at[n] = out.length; out += `${n} 0 obj\n${body}\nendobj\n`; };
      obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
      obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${7 + 2 * i} 0 R`).join(" ")}] >>`);
      // The widths go in too, so every viewer spaces the text exactly as it was measured, whatever Times it has
      Object.entries(FONTS).forEach(([k, f], i) => obj(3 + i, `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [${WIDTH[k].join(" ")}] >>`));
      obj(6, `<< /Producer (Tiger HQ)${info.title ? " /Title " + hex16(String(info.title)) : ""} >>`);
      pages.forEach((p, i) => {
        const s = p.ops.join("\n");
        obj(7 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(p.w)} ${num(p.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${8 + 2 * i} 0 R >>`);
        obj(8 + 2 * i, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
      });
      const xref = out.length, size = at.length;
      out += `xref\n0 ${size}\n0000000000 65535 f \n` + at.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") +
        `trailer\n<< /Size ${size} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      return Uint8Array.from(out, (ch) => ch.charCodeAt(0));
    },
  };
  return doc;
}
