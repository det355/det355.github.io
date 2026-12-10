import { sb, S, need, stale, T, cadetsAll, ok, isCadre, inDet, defaultDet, settingsFor, multiDet } from "../lib/data.js";
import { esc, toast, fs, signed, num, by, fmtDay, today } from "../lib/util.js";
import { pageHead, filterBar, applyFilter, wireFilter, nameCell, asTag, editDialog, confirmDialog, exportRows, exportButtons, menu, mi } from "../lib/ui.js";
import { pfaSummary, pfaTotal } from "../lib/calc.js";

const st = { q: "", as: "", tier: "", school: "" };
let tab = "chart", cut = null, cutOpen = false;

export async function render(el, r) {
  await need("cadets", "pfa_tests", "pfa_results", "det_settings");
  if (r.args[0] === "test" && r.args[1]) return testView(el, r.args[1]);
  const s = settingsFor(defaultDet());
  if (!cut) cut = { pass: s.pfa_pass, top: s.pfa_top };
  const draw = () => {
    const tests = T("pfa_tests").filter((t) => inDet(t.detachment_id));
    const cad = applyFilter(cadetsAll().filter((c) => c.status === "active"), st);
    const P = pfaSummary(cad, tests, T("pfa_results"));
    const withScore = cad.filter((c) => P.by[c.id].latest != null);
    const below = cad.filter((c) => P.by[c.id].latest == null || P.by[c.id].latest < cut.pass);
    const top = withScore.filter((c) => P.by[c.id].latest >= cut.top);
    const avg = withScore.length ? withScore.reduce((a, c) => a + P.by[c.id].latest, 0) / withScore.length : null;
    const tabs = [["chart", "Chart"], ["table", "All scores"], ["tests", "Tests"]];
    el.innerHTML = pageHead("Fitness (PFRA)", `Physical Fitness Readiness Assessment: each cadet's latest complete score and the change since their first.`,
      `<span class="seg" role="group">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span><button class="btn primary" id="newTest">New test</button>`) +
      `<div class="facts"><div class="fact"><div class="v">${avg == null ? "n/a" : fs(avg)}</div><div class="l">Average latest score</div></div>
        <div class="fact bad"><div class="v">${below.length}</div><div class="l">Below ${fs(cut.pass)} or no score</div></div>
        <div class="fact good"><div class="v">${top.length}</div><div class="l">At or above ${fs(cut.top)}</div></div>
        <div class="fact"><div class="v">${P.tests.length}</div><div class="l">${P.tests.length === 1 ? "Test" : "Tests"} on file</div></div></div>
      ${filterBar(cadetsAll(), st, `<span class="sp"></span>${menu(`Cutoffs: ${fs(cut.pass)} / ${fs(cut.top)}`, `<label class="dd-r">Flag below <input type="range" id="cp" min="50" max="100" step="0.5" value="${cut.pass}"> <b>${fs(cut.pass)}</b></label><label class="dd-r">Highlight at <input type="range" id="ct" min="50" max="100" step="0.5" value="${cut.top}"> <b>${fs(cut.top)}</b></label><p class="mut small" style="margin:4px 11px 6px;white-space:normal;max-width:240px">Changes only this view. The starting values are on Admin &rsaquo; Settings.</p>`)}${exportButtons("pfa", mi("", "Import PFRA scores", { href: "#/import" }))}`)}
      <div id="pb"></div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
    el.querySelector("#newTest").onclick = () => testDialog(null).then((t) => t && (location.hash = `#/pfra/test/${t}`));
    // Sliders live in the Cutoffs menu: the number updates as you drag, the page when you let go (menu stays open).
    if (cutOpen) { el.querySelector("#cp").closest("details").open = true; cutOpen = false; }
    const slide = (id, k) => { const s = el.querySelector(id); s.oninput = () => { s.nextElementSibling.textContent = fs(+s.value); }; s.onchange = () => { cut[k] = +s.value; cutOpen = true; setTimeout(draw, 0); }; };
    slide("#cp", "pass"); slide("#ct", "top");
    wireFilter(el, st, draw);
    const pb = el.querySelector("#pb");
    const ordered = [...cad].sort((a, b) => (P.by[b.id].latest ?? -1) - (P.by[a.id].latest ?? -1) || a.last_name.localeCompare(b.last_name));
    if (tab === "tests") pb.innerHTML = testsList(tests);
    else if (tab === "table") pb.innerHTML = scoreTable(ordered, P);
    else pb.innerHTML = `<div class="panel">${ordered.length && P.tests.length ? dumbbell(ordered, P) : `<div class="empty">No scores yet. Add a test, or import your PFRA CSV on the <a href="#/import">Import page</a>.</div>`}</div>`;
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows("PFRA scores", [
      ["Last name", "First name", "AS level", "School", ...P.tests.map((t) => `${t.name}${t.test_date ? " (" + t.test_date + ")" : ""}`), "Latest", "Change", "Status"],
      ...ordered.map((c) => { const p = P.by[c.id]; return [c.last_name, c.first_name, c.as_level || "", c.school || "", ...p.recs.map((r, i) => p.sc[i] != null ? p.sc[i] : r ? r.status : ""), p.latest ?? "", p.delta ?? "", p.latest == null ? "No score" : p.latest < cut.pass ? `Below ${cut.pass}` : p.latest >= cut.top ? `At or above ${cut.top}` : "Meets"]; }),
    ], b.dataset.fmt, "PFRA")));
  };
  draw();
}

function testsList(tests) {
  const sorted = [...tests].sort(by((t) => t.test_date || "")).reverse();
  return `<div class="panel tablewrap">${sorted.length ? `<table class="t"><thead><tr><th>Test</th><th>Date</th><th>Type</th><th class="num">Scores entered</th><th class="num">Average</th><th></th></tr></thead><tbody>
    ${sorted.map((t) => { const rs = T("pfa_results").filter((r) => r.test_id === t.id); const sc = rs.map(pfaTotal).filter((v) => v != null); return `<tr data-href="#/pfra/test/${t.id}"><td><b>${esc(t.name)}</b></td><td>${esc(fmtDay(t.test_date))}</td><td>${t.official ? "Official" : "Diagnostic"}</td><td class="num">${rs.length}</td><td class="num">${sc.length ? fs(sc.reduce((a, b) => a + b, 0) / sc.length) : ""}</td><td class="num"><a class="btn small" href="#/pfra/test/${t.id}">Enter scores</a></td></tr>`; }).join("")}
  </tbody></table>` : `<div class="empty">No tests yet.</div>`}</div>`;
}

function scoreTable(cad, P) {
  return `<div class="panel tablewrap"><table class="t"><thead><tr><th>Cadet</th><th>AS</th>${P.tests.map((t) => `<th class="num"><a href="#/pfra/test/${t.id}">${esc(t.name)}</a></th>`).join("")}<th class="num">Latest</th><th class="num">Change</th></tr></thead><tbody>
  ${cad.map((c) => { const p = P.by[c.id]; return `<tr data-href="#/cadet/${c.id}"><td>${nameCell(c)}</td><td>${asTag(c)}</td>${p.recs.map((r, i) => `<td class="num">${p.sc[i] != null ? `<span class="${p.sc[i] < cut.pass ? "neg" : ""}">${fs(p.sc[i])}</span>` : r ? `<span class="mut small">${esc(r.status)}</span>` : ""}</td>`).join("")}
    <td class="num">${p.latest == null ? '<span class="pill bad">None</span>' : `<span class="pill ${p.latest < cut.pass ? "bad" : p.latest >= cut.top ? "top" : ""}">${fs(p.latest)}</span>`}</td><td class="num ${p.delta > 0 ? "pos" : p.delta < 0 ? "neg" : ""}">${signed(p.delta)}</td></tr>`; }).join("")}
  </tbody></table></div>`;
}

// First complete score (hollow) to latest (filled), one row per cadet.
function dumbbell(ids, P) {
  const W = 760, L = 150, Rt = 90, Tp = 30, rh = 21, H = Tp + ids.length * rh + 30;
  const all = ids.flatMap((c) => [P.by[c.id].first, P.by[c.id].latest]).filter((v) => v != null);
  const lo = Math.min(50, Math.floor(Math.min(...all, cut.pass) / 10) * 10), hi = 100;
  const x = (v) => L + ((v - lo) * (W - L - Rt)) / (hi - lo);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="PFRA scores, first to latest"><circle class="t1" cx="${L + 4}" cy="12" r="5"/><text x="${L + 14}" y="16">First complete score</text><circle class="t2" cx="${L + 140}" cy="12" r="5"/><text x="${L + 150}" y="16">Latest</text><text x="${W - 4}" y="16" text-anchor="end">Latest, change</text>`;
  for (let v = lo; v <= hi; v += 10) s += `<line class="grid" x1="${x(v)}" x2="${x(v)}" y1="${Tp - 4}" y2="${H - 26}"/><text x="${x(v)}" y="${H - 10}" text-anchor="middle">${v}</text>`;
  s += `<line class="ref" x1="${x(cut.pass)}" x2="${x(cut.pass)}" y1="${Tp - 6}" y2="${H - 26}"/><line class="ref hi" x1="${x(cut.top)}" x2="${x(cut.top)}" y1="${Tp - 6}" y2="${H - 26}"/>`;
  ids.forEach((c, i) => {
    const p = P.by[c.id], cy = Tp + i * rh + rh / 2, bad = p.latest == null || p.latest < cut.pass;
    s += `<g data-href="#/cadet/${c.id}"><rect class="hov" x="0" y="${cy - rh / 2}" width="${W}" height="${rh}"/><text class="lab ${bad ? "bad" : p.latest >= cut.top ? "top" : ""}" x="${L - 10}" y="${cy + 4}" text-anchor="end">${esc(c.last_name)}${c.as_level ? " · " + esc(c.as_level.replace("AS", "")) : ""}</text>`;
    if (p.delta != null) s += `<line class="${p.delta > 0 ? "up" : p.delta < 0 ? "down" : "flat"}" x1="${x(p.first)}" x2="${x(p.latest)}" y1="${cy}" y2="${cy}"/><circle class="t1" cx="${x(p.first)}" cy="${cy}" r="4.5"/>`;
    if (p.latest != null) s += `<circle class="t2 ${bad ? "bad" : ""}" cx="${x(p.latest)}" cy="${cy}" r="5"/>`;
    else s += `<text x="${x(lo) + 4}" y="${cy + 4}">No complete score</text>`;
    s += `<text class="val ${bad ? "bad" : ""}" x="${W - 44}" y="${cy + 4}" text-anchor="end">${p.latest == null ? "none" : fs(p.latest)}</text>${p.delta != null ? `<text class="dl ${p.delta > 0 ? "pos" : p.delta < 0 ? "neg" : ""}" x="${W - 4}" y="${cy + 4}" text-anchor="end">${signed(p.delta)}</text>` : ""}</g>`;
  });
  return s + `</svg>`;
}

async function testDialog(t) {
  let id = null;
  await editDialog(t ? "Edit test" : "New PFRA test", `<div class="form">
    <label class="f">Name<input type="text" name="name" required value="${esc(t ? t.name : "")}" placeholder="DPFA 2"></label>
    <label class="f">Date<input type="date" name="test_date" value="${t ? t.test_date || "" : today()}"></label>
    <label class="check"><input type="checkbox" name="official"${t && t.official ? " checked" : ""}> Official test</label>
    ${multiDet() && !t ? `<label class="f">Detachment<select name="detachment_id">${S.dets.map((d) => `<option value="${d.id}"${d.id === defaultDet() ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select></label>` : ""}
  </div>`, async (f) => {
    const row = { name: f.name.trim(), test_date: f.test_date || null, official: !!f.official };
    if (t) { ok(await sb.from("pfa_tests").update(row).eq("id", t.id)); id = t.id; }
    else id = ok(await sb.from("pfa_tests").insert({ ...row, detachment_id: f.detachment_id ? Number(f.detachment_id) : defaultDet() }).select().single()).id;
  });
  if (id) { stale("pfa_tests"); await need("pfa_tests"); }
  return id;
}

// ------------------------------------------------------------------ score entry
const FIELDS = [["pushups", "Push-ups", 60], ["situps", "Sit-ups", 60], ["run_time", "Run", 70], ["waist_pts", "Waist pts", 64], ["pushup_pts", "Push pts", 64], ["situp_pts", "Sit pts", 64], ["run_pts", "Run pts", 64], ["total", "Total", 70]];
const est = { q: "", as: "", tier: "", school: "" };
const STATUSES = ["", "Complete", "Excused", "Profile", "Incomplete", "No show"];
function testView(el, id) {
  let t = T("pfa_tests").find((x) => x.id === id);
  if (!t) { el.innerHTML = `<div class="panel empty">Test not found. <a href="#/pfra">PFRA</a></div>`; return; }
  const draw = () => {
    const R = Object.fromEntries(T("pfa_results").filter((r) => r.test_id === id).map((r) => [r.cadet_id, r]));
    const cad = applyFilter(cadetsAll().filter((c) => c.detachment_id === t.detachment_id && (c.status === "active" || R[c.id])), est).sort(by((c) => c.last_name + c.first_name));
    el.innerHTML = `<div class="ph"><div><p style="margin:0"><a href="#/pfra">PFRA</a></p><h1>${esc(t.name)}</h1><p>${esc(fmtDay(t.test_date))}${t.official ? " · official" : ""}. Each row saves when you leave it. When all four component points are filled in, the total is their sum.</p></div>
      <div class="toolbar" style="margin:0"><button class="btn" id="editT">Edit test</button>${isCadre() ? `<button class="btn danger" id="delT">Delete</button>` : ""}</div></div>
      ${filterBar(cadetsAll(), est)}
      <div class="panel tablewrap"><table class="t"><thead><tr><th>Cadet</th><th>AS</th><th>Status</th>${FIELDS.map(([, l]) => `<th>${l}</th>`).join("")}<th class="num">Score</th></tr></thead><tbody>
      ${cad.map((c) => { const r = R[c.id] || {}; return `<tr data-row="${c.id}"><td>${nameCell(c)}</td><td>${asTag(c)}</td>
        <td><select data-k="status">${(r.status && !STATUSES.includes(r.status) ? [...STATUSES, r.status] : STATUSES).map((v) => `<option value="${esc(v)}"${(r.status || (R[c.id] ? "Complete" : "")) === v ? " selected" : ""}>${esc(v || "-")}</option>`).join("")}</select></td>
        ${FIELDS.map(([k, , w]) => `<td><input type="text" inputmode="${k === "run_time" ? "text" : "decimal"}" data-k="${k}" value="${esc(r[k] ?? "")}" style="width:${w}px"></td>`).join("")}
        <td class="num"><b>${R[c.id] ? fs(pfaTotal(R[c.id])) : ""}</b></td></tr>`; }).join("")}
      </tbody></table></div>`;
    wireFilter(el, est, draw);
    el.querySelector("#editT").onclick = () => testDialog(t).then((x) => { if (x) { t = T("pfa_tests").find((y) => y.id === id) || t; draw(); } });
    const del = el.querySelector("#delT");
    if (del) del.onclick = async () => { if (await confirmDialog(`Delete ${t.name}?`, "Every score in this test is deleted too.")) { try { ok(await sb.from("pfa_tests").delete().eq("id", t.id)); stale("pfa_tests", "pfa_results"); location.hash = "#/pfra"; } catch (e) { toast(e.message, "err"); } } };
    el.querySelectorAll("tr[data-row]").forEach((tr) => tr.addEventListener("focusout", async (e) => {
      if (tr.contains(e.relatedTarget)) return;
      const cid = tr.dataset.row, v = {};
      tr.querySelectorAll("[data-k]").forEach((i) => (v[i.dataset.k] = i.value.trim()));
      const empty = FIELDS.every(([k]) => !v[k]) && !v.status;
      // The row as saved now (it may have been saved earlier on this visit), not as the page first drew it.
      const mine = (r) => r.test_id === id && r.cadet_id === cid, old = T("pfa_results").find(mine);
      try {
        if (empty) {
          if (!old) return;
          ok(await sb.from("pfa_results").delete().eq("test_id", id).eq("cadet_id", cid));
          S.t.pfa_results = T("pfa_results").filter((r) => !mine(r));
        } else {
          const row = { test_id: id, cadet_id: cid, status: v.status || "Complete", pushups: num(v.pushups), situps: num(v.situps), run_time: v.run_time || null,
            waist_pts: num(v.waist_pts), pushup_pts: num(v.pushup_pts), situp_pts: num(v.situp_pts), run_pts: num(v.run_pts), total: num(v.total), updated_by: S.me.id };
          if (old && FIELDS.every(([k]) => String(old[k] ?? "") === String(row[k] ?? "")) && old.status === row.status) return;
          const saved = ok(await sb.from("pfa_results").upsert(row, { onConflict: "test_id,cadet_id" }).select().single());
          S.t.pfa_results = [...T("pfa_results").filter((r) => !mine(r)), saved];
        }
        const sc = tr.querySelector("td:last-child b"), nr = T("pfa_results").find(mine);
        if (sc) sc.textContent = nr ? fs(pfaTotal(nr)) : "";
        toast("Saved.");
      } catch (x) { toast(x.message, "err"); }
    }));
  };
  draw();
}
