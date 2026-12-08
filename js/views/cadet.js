import { sb, S, need, stale, T, ok, isCadre, canSeeSensitive, inDet, settingsFor, detName, multiDet, sameTerm, termOf } from "../lib/data.js";
import { esc, toast, fs, f1, signed, ord, fmtDay, by, pct, plural, today } from "../lib/util.js";
import { asTag, editDialog, confirmDialog } from "../lib/ui.js";
import { attendanceStats, attKey, ATT, pfaSummary, RATING, FOLLOW, overallOf, eventApplies, THIRDS } from "../lib/calc.js";
import { cadetDialog, deleteCadet } from "./roster.js";
import { placementsFor, rangeTxt } from "./rankings.js";
import { discDialog } from "./discipline.js";

export async function render(el, r) {
  await need("cadets", "events", "attendance", "pfa_tests", "pfa_results", "evaluations", "eval_items", "cadet_notes", "discipline", "det_settings", "profiles");
  const c = T("cadets").find((x) => x.id === r.args[0]);
  if (!c) { el.innerHTML = `<div class="panel empty">Cadet not found. <a href="#/roster">Roster</a></div>`; return; }
  const sens = canSeeSensitive(c);
  const s = settingsFor(c.detachment_id);
  // Attendance counts for the current semester only.
  const evs = sameTerm(T("events").filter((e) => e.detachment_id === c.detachment_id), today()).sort(by((e) => e.event_date));
  const term = termOf(c.detachment_id, today());
  const A = attKey(T("attendance"));
  const at = attendanceStats(c, evs, A);
  const P = pfaSummary([c], T("pfa_tests").filter((t) => t.detachment_id === c.detachment_id), T("pfa_results"));
  const p = P.by[c.id];
  const items = T("eval_items");
  const myEvals = sens ? T("evaluations").filter((e) => e.cadet_id === c.id).sort(by((e) => e.eval_date)).reverse() : [];
  const notes = sens ? T("cadet_notes").filter((n) => n.cadet_id === c.id).sort(by((n) => n.created_at)).reverse() : [];
  const disc = sens ? T("discipline").filter((d) => d.cadet_id === c.id).sort(by((d) => d.incident_date)).reverse() : [];
  const latest = myEvals[0];
  const color = latest ? overallOf(latest, items) : null;
  const misses = evs.filter((e) => eventApplies(e, c)).map((e) => ({ e, a: A[e.id + "|" + c.id] })).filter((x) => x.a && !["present", "alt_pt"].includes(x.a.status));

  el.innerHTML = `<div class="toolbar no-print" style="padding-top:20px"><a class="btn" href="#/roster">Roster</a><span class="sp"></span>
      ${sens ? `<a class="btn" href="#/evals/new?cadet=${c.id}">New evaluation</a><button class="btn" id="addNote">Add note</button><button class="btn" id="addDisc">Discipline entry</button>` : ""}
      <button class="btn" id="print">Print packet</button>${isCadre() || c.tier === "GMC" ? `<button class="btn" id="edit">Edit</button>` : ""}${isCadre() ? `<button class="btn danger" id="del">Delete</button>` : ""}</div>
    <header class="prof-h"><div><h1>${esc(c.last_name)}${c.first_name ? `, ${esc(c.first_name)}` : ""}</h1>
      <div class="sub">${[c.as_level, c.tier, c.school, c.flight && "Flight " + c.flight, c.squadron, multiDet() && detName(c.detachment_id)].filter(Boolean).map(esc).join(" · ")}${c.status !== "active" ? ` · <span class="tag bad">${esc(c.status)}</span>` : ""}</div></div>
      <div class="keys"><div><span>PT attendance</span><b class="${at.PT.pct != null && at.PT.pct < s.attendance_goal ? "neg" : ""}">${pct(at.PT.pct)}</b></div><div><span>LLAB attendance</span><b class="${at.LLAB.pct != null && at.LLAB.pct < s.attendance_goal ? "neg" : ""}">${pct(at.LLAB.pct)}</b></div>
      <div><span>Latest PFRA</span><b class="${p.latest == null || p.latest < s.pfa_pass ? "neg" : ""}">${p.latest == null ? "None" : fs(p.latest)}</b></div>${sens ? `<div><span>Latest evaluation</span><b>${color ? `<span class="chip ${RATING[color].cls}">${RATING[color].label}</span>` : "None"}</b></div>` : ""}</div></header>
    <div id="rk"></div>
    <div class="grid2">
      <section class="panel"><h2>Attendance</h2><p class="note">${esc(term.name)}: ${plural(at.PT.unx, "unexcused PT absence")}, ${plural(at.LLAB.unx, "unexcused LLAB absence")}. ${at.PT.exc + at.LLAB.exc} excused.</p>
        ${misses.length ? `<table class="t"><tbody>${misses.map(({ e, a }) => `<tr><td class="nowrap">${esc(fmtDay(e.event_date))}</td><td>${esc(e.name)}</td><td><span class="chip ${ATT[a.status].cls}">${ATT[a.status].label}</span></td><td class="mut small">${esc(a.note || "")}</td></tr>`).join("")}</tbody></table>` : `<p class="mut">No absences recorded.</p>`}</section>
      <section class="panel"><h2>PFRA</h2>${P.tests.length ? `<table class="t"><thead><tr><th>Test</th><th>Date</th><th class="num">Push</th><th class="num">Sit</th><th>Run</th><th class="num">Score</th></tr></thead><tbody>${P.tests.map((t, i) => { const r0 = p.recs[i]; return `<tr><td>${esc(t.name)}</td><td>${esc(fmtDay(t.test_date))}</td><td class="num">${r0 ? fs(r0.pushups) : ""}</td><td class="num">${r0 ? fs(r0.situps) : ""}</td><td>${r0 ? esc(r0.run_time || "") : ""}</td><td class="num">${p.sc[i] != null ? `<b class="${p.sc[i] < s.pfa_pass ? "neg" : ""}">${fs(p.sc[i])}</b>` : r0 ? `<span class="mut">${esc(r0.status)}</span>` : '<span class="mut">no record</span>'}</td></tr>`; }).join("")}</tbody></table>${p.delta != null ? `<p class="note" style="margin-top:10px">Change since first complete score: <b class="${p.delta > 0 ? "pos" : p.delta < 0 ? "neg" : ""}">${signed(p.delta)}</b></p>` : ""}` : `<p class="mut">No tests on file.</p>`}</section>
    </div>
    ${sens ? `<section class="panel section"><h2>LLAB evaluations</h2>${myEvals.length ? myEvals.map((e) => { const o = overallOf(e, items); const flagged = Object.entries(e.scores).filter(([, v]) => v === "yellow" || v === "red"); return `<div class="fb" style="--c:var(--${o === "red" ? "red" : o === "yellow" ? "yellow" : "green"})"><span class="by">${esc(fmtDay(e.eval_date))} · ${esc(e.event_label || "")} · ${esc(e.evaluator_label)} ${o ? `· ${RATING[o].label}` : ""}${e.follow_up !== "none" ? ` · ${esc(FOLLOW[e.follow_up])}` : ""} <a class="no-print" href="#/evals/${e.id}">open</a></span>
        ${flagged.length ? `<p><b>Below green:</b> ${flagged.map(([k, v]) => `${esc(k)} (${RATING[v].label.toLowerCase()})`).join(", ")}</p>` : ""}${e.did_well ? `<p><b>Did well:</b> ${esc(e.did_well)}</p>` : ""}${e.focus_area ? `<p><b>Focus on:</b> ${esc(e.focus_area)}</p>` : ""}${Object.entries(e.comments || {}).map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join("")}${e.additional ? `<p class="mut">${esc(e.additional)}</p>` : ""}</div>`; }).join("") : `<p class="mut">No evaluations yet.</p>`}</section>
    <div class="grid2"><section class="panel"><h2>Notes</h2><div id="rkNotes"></div>${notes.length ? notes.map((n) => `<div class="fb"><span class="by">${esc(n.source)} · ${esc(fmtDay(n.created_at.slice(0, 10)))}${n.author_id === S.me.id || isCadre() ? ` <button class="linkbtn no-print" data-delnote="${n.id}">delete</button>` : ""}</span><p>${esc(n.body)}</p></div>`).join("") : ""}<p class="mut" id="noNotes"${notes.length ? " hidden" : ""}>No notes.</p></section>
      <section class="panel"><h2>Discipline</h2>${disc.length ? `<table class="t"><tbody>${disc.map((d) => `<tr><td class="nowrap">${esc(fmtDay(d.incident_date))}</td><td>${esc(d.reason)}</td><td>${esc(d.action)}</td></tr>`).join("")}</tbody></table>` : `<p class="mut">Nothing logged.</p>`}</section></div>` : ""}`;

  el.querySelector("#print").onclick = () => window.print();
  const ed = el.querySelector("#edit"); if (ed) ed.onclick = () => cadetDialog(c).then((x) => x && render(el, r));
  const dl = el.querySelector("#del"); if (dl) dl.onclick = () => deleteCadet(c).then((x) => x && (location.hash = "#/roster"));
  const ad = el.querySelector("#addDisc"); if (ad) ad.onclick = () => discDialog(null, c.id).then((x) => x && render(el, r));
  const an = el.querySelector("#addNote");
  if (an) an.onclick = () => editDialog(`Note on ${c.last_name}`, `<label class="f">Note<textarea name="body" required></textarea></label><label class="f" style="margin-top:10px">Source<input type="text" name="source" value="${esc(S.me.display_name)}"></label>`, async (f) => {
    ok(await sb.from("cadet_notes").insert({ cadet_id: c.id, body: f.body.trim(), source: f.source.trim() || S.me.display_name }));
    stale("cadet_notes"); await need("cadet_notes");
  }).then((x) => x && render(el, r));
  el.querySelectorAll("[data-delnote]").forEach((b) => (b.onclick = async () => { if (await confirmDialog("Delete this note?", "This cannot be undone.")) { try { ok(await sb.from("cadet_notes").delete().eq("id", b.dataset.delnote)); stale("cadet_notes"); await need("cadet_notes"); render(el, r); } catch (e) { toast(e.message, "err"); } } }));

  // Rankings load last (one request per cycle)
  if (sens) placementsFor(c.id).then((list) => {
    const box = el.querySelector("#rk"); if (!box) return;
    const ranked = list.filter((x) => x.R.M[c.id]);
    if (ranked.length) box.innerHTML = `<section class="panel section"><h2>Rankings</h2><table class="t"><thead><tr><th>Cycle</th><th class="num">Place</th><th>Third</th><th>Likely rank</th><th class="num">Average</th><th class="num">Lists</th></tr></thead><tbody>${ranked.map(({ cy, R }) => { const m = R.M[c.id]; return `<tr data-href="#/rankings/${cy.id}"><td><b>${esc(cy.name)}</b></td><td class="num"><b>${m.rank}</b> of ${R.N}</td><td>${THIRDS[R.thirdOf[c.id]]}</td><td>${rangeTxt(m)}</td><td class="num">${f1(m.avg)}</td><td class="num">${m.n}</td></tr>`; }).join("")}</tbody></table></section>`;
    const rn = el.querySelector("#rkNotes");
    const rnotes = list.flatMap(({ cy, R }) => (R.notes[c.id] || []).filter((n) => !n.draft).map((n) => ({ ...n, cy })));
    if (rn && rnotes.length) { rn.innerHTML = rnotes.map((n) => `<div class="fb"><span class="by">${esc(n.by)}${n.by !== n.group ? ` · ${esc(n.group)}` : ""} · ${esc(n.cy.name)}</span><p>${esc(n.text)}</p></div>`).join(""); const nn = el.querySelector("#noNotes"); if (nn) nn.hidden = true; }
  });
}
