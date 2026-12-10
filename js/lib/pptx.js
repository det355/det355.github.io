// Builds a native, editable PowerPoint deck (text boxes and tables, not pictures)
// from the staff meeting slide specs. Pure: takes the PptxGenJS class, touches no DOM.
const W = 13.333, X = 0.45, BW = W - 2 * X, TOP = 1.42, BOT = 6.58, NAVY = "1B365D", INK = "111111", MUTED = "666666", FONT = "Arial";
const GYR = { green: "16A516", yellow: "D4A017", red: "E00000" };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Largest font size (pt) at which the rows fit maxH, estimating wrapped lines from character counts.
function fit(rows, colW, maxH, max = 20, min = 9, pad = 0.12) {
  for (let f = max; f > min; f--) {
    const per = (w) => Math.max(1, Math.floor(((w - 0.25) * 72) / (f * 0.52)));
    const lh = (f * 1.25) / 72;
    const h = rows.reduce((t, r) => t + pad + lh * Math.max(1, ...r.map((s, i) => String(s ?? "").split("\n").reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / per(colW[i]))), 0))), 0);
    if (h <= maxH) return f;
  }
  return min;
}
// Text runs: every run but the last ends its paragraph.
const para = (runs) => runs.map((r, i) => ({ text: r.text, options: { ...(r.options || {}), breakLine: i < runs.length - 1 } }));
const bulletRuns = (items, empty, size) => (items.length ? items.map((t) => ({ text: t, options: { bullet: { indent: size * 1.1 }, paraSpaceAfter: 3 } })) : [{ text: empty || "Nothing entered.", options: { color: MUTED } }]);

export function buildDeck(PptxGenJS, specs, { unit, motto, title }) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = title || "Staff meeting";
  pptx.company = unit;
  pptx.defineSlideMaster({
    title: "DET",
    background: { color: "FFFFFF" },
    objects: [
      { rect: { x: 0, y: 0, w: W, h: 1.2, fill: { color: NAVY }, line: { color: NAVY } } },
      { rect: { x: 0, y: 6.75, w: W, h: 0.75, fill: { color: "D9D9D9" }, line: { color: "D9D9D9" } } },
      { text: { text: unit, options: { x: 0, y: 6.8, w: W, h: 0.34, align: "center", valign: "middle", fontFace: FONT, fontSize: 16, bold: true, color: INK, margin: 0 } } },
      { text: { text: `“${motto}”`, options: { x: 0, y: 7.12, w: W, h: 0.3, align: "center", valign: "middle", fontFace: FONT, fontSize: 13, italic: true, color: INK, margin: 0 } } },
    ],
  });
  const base = { fontFace: FONT, color: INK };
  const add = (t) => {
    const s = pptx.addSlide({ masterName: "DET" });
    s.addText(t, { ...base, x: X, y: 0, w: BW, h: 1.2, align: "center", valign: "middle", fontSize: 36, color: "FFFFFF", margin: 0 });
    return s;
  };
  const note = (s, t) => t && s.addText(t, { ...base, x: X, y: BOT - 0.32, w: BW, h: 0.32, fontSize: 11, color: MUTED, valign: "bottom", margin: 0 });
  const centered = (s, big, sub) => s.addText(para([{ text: big, options: { fontSize: 40, bold: true, color: NAVY } }, ...(sub ? [{ text: sub, options: { fontSize: 20, color: "4A5368", paraSpaceBefore: 10 } }] : [])]), { ...base, x: X, y: TOP, w: BW, h: BOT - TOP, align: "center", valign: "middle" });

  for (const p of specs) {
    const s = add(p.title);
    if (p.k === "title") centered(s, p.big, p.sub);
    else if (p.k === "end") centered(s, p.title);
    else if (p.k === "ladder") {
      const n = Math.max(1, ...p.cols.map((c) => c.length));
      const plain = (r) => (r ? r.label + r.names.map((x) => x.t).join(", ") : "");
      const f = fit([p.heads, ...Array.from({ length: n }, (_, i) => p.cols.map((c) => plain(c[i])))], [BW / 2, BW / 2], BOT - TOP - 0.4, 20, 9);
      const runs = (r) => (!r ? "" : [{ text: r.label }, ...r.names.flatMap((x, j) => [...(j ? [{ text: ", " }] : []), { text: x.t, options: x.hi ? { highlight: "EEFF41" } : {} }])]);
      const head = p.heads.map((h, i) => ({ text: h, options: { fill: { color: i ? "C9DAF8" : "D9EAD3" }, fontSize: f + 2 } }));
      const body = Array.from({ length: n }, (_, i) => p.cols.map((c) => ({ text: runs(c[i]) })));
      s.addTable([head, ...body], { ...base, x: X, y: TOP, w: BW, colW: [BW / 2, BW / 2], fontSize: f, valign: "top", border: { type: "solid", pt: 0.75, color: "555555" } });
      note(s, p.note);
    } else if (p.k === "table") {
      const nc = p.head.length;
      const wt = p.head.map((h, i) => clamp(Math.max(h.length, ...p.rows.map((r) => String(r[i] ?? "").length)), 7, 48));
      const colW = wt.map((v) => (BW * v) / wt.reduce((a, b) => a + b, 0));
      const f = fit([p.head, ...(p.rows.length ? p.rows : [[p.empty, ...Array(nc - 1).fill("")]])], colW, BOT - TOP - 0.1, 18, 8);
      const head = p.head.map((h) => ({ text: h, options: { bold: true, fill: { color: "EEF1F6" } } }));
      const body = p.rows.length ? p.rows.map((r) => r.map((t) => ({ text: String(t ?? "") }))) : [[{ text: p.empty, options: { colspan: nc, color: MUTED } }]];
      s.addTable([head, ...body], { ...base, x: X, y: TOP, w: BW, colW, fontSize: f, valign: "top", border: { type: "solid", pt: 0.75, color: "888888" } });
    } else if (p.k === "evals") {
      if (!p.boxes.length) s.addText(p.empty, { ...base, x: X, y: TOP, w: BW, h: 0.5, fontSize: 16, color: MUTED });
      else {
        const nb = p.boxes.length, per = nb <= 4 ? nb : Math.ceil(nb / 2), nr = Math.ceil(nb / per), gap = 0.25;
        const bw = (BW - gap * (per - 1)) / per, bh = (BOT - TOP - 0.4 - gap * (nr - 1)) / nr;
        const tall = Math.max(...p.boxes.map((b) => 1.3 + b.groups.reduce((t, g) => t + 1 + g.names.length, 0)));
        let f = Math.floor(((bh - 0.2) * 72) / (tall * 1.2));
        const inline = f < 9; // too many names for one per line: list them comma-separated under each color
        if (inline) f = Math.min(...p.boxes.map((b) => fit([[[b.h, ...b.groups.flatMap((g) => [g.label, g.names.join(", ")])].join("\n")]], [bw], bh - 0.2, 14, 7, 0)));
        f = clamp(f, 7, 18);
        p.boxes.forEach((b, i) => {
          const runs = [{ text: b.h, options: { fontSize: Math.round(f * 1.25) } }];
          b.groups.forEach((g) => {
            runs.push({ text: g.label, options: { color: GYR[g.c], bold: true, paraSpaceBefore: 4 } });
            if (inline) runs.push({ text: g.names.join(", ") });
            else g.names.forEach((t) => runs.push({ text: t }));
          });
          s.addText(para(runs), { ...base, x: X + (i % per) * (bw + gap), y: TOP + Math.floor(i / per) * (bh + gap), w: bw, h: bh, fontSize: f, valign: "top", line: { color: "555555", width: 1 } });
        });
      }
      note(s, p.note);
    } else if (p.k === "pfra") {
      const kw = (BW - 0.3 * 3) / 4;
      p.kpis.forEach(([v, l], i) => s.addText(para([{ text: String(v), options: { fontSize: 28, bold: true, color: NAVY } }, { text: l, options: { fontSize: 12, color: "555555" } }]), { ...base, x: X + i * (kw + 0.3), y: TOP, w: kw, h: 1.05, valign: "middle", line: { color: "CCCCCC", width: 1 } }));
      const cw = (BW - 0.4) / 2, y = TOP + 1.3, h = BOT - y;
      const f = fit([p.cols.map((c) => `${c.h}\n${c.text}`)], p.cols.map(() => cw), h, 18, 8, 0);
      p.cols.forEach((c, i) => s.addText(para([{ text: c.h, options: { bold: true } }, { text: c.text, options: { paraSpaceBefore: 4 } }]), { ...base, x: X + i * (cw + 0.4), y, w: cw, h, fontSize: f, valign: "top" }));
    } else if (p.k === "cols") {
      const cw = (BW - 0.5) / p.cols.length;
      const rows = (col) => col.flatMap((sec) => [[sec.h], ...(sec.items.length ? sec.items : ["Nothing entered."]).map((t) => [t])]);
      const f = Math.min(...p.cols.map((col) => fit(rows(col), [cw - 0.3], BOT - TOP, 20, 8, 0.06)));
      p.cols.forEach((col, i) => {
        const runs = col.flatMap((sec, j) => [{ text: sec.h, options: { bold: true, paraSpaceBefore: j ? 10 : 0 } }, ...bulletRuns(sec.items, "Nothing entered.", f)]);
        s.addText(para(runs), { ...base, x: X + i * (cw + 0.5), y: TOP, w: cw, h: BOT - TOP, fontSize: f, valign: "top" });
      });
    } else if (p.k === "bullets") {
      const f = fit((p.items.length ? p.items : [p.empty]).map((t) => [t]), [BW - 0.3], BOT - TOP, 24, 9, 0.06);
      s.addText(para(bulletRuns(p.items, p.empty, f)), { ...base, x: X, y: TOP, w: BW, h: BOT - TOP, fontSize: f, valign: "top" });
    }
  }
  return pptx;
}
