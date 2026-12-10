// Cadet profile: one page with everything staff know about a cadet for a semester (or all of them):
// attendance, PFRA, every evaluation with a trait-by-evaluation grid, rankings, flight positions,
// suspenses, inspections, and one feed of comments, observations, ranking notes, inspections and discipline.
import { sb, S, need, stale, T, ok, isCadre, canSeeSensitive, settingsFor, detName, multiDet, termsFor, termOf, statusTag, tokensOf, aimedAt } from "../lib/data.js";
import { esc, toast, fs, f1, signed, fmtDay, fmtDayY, by, pct, plural, today } from "../lib/util.js";
import { editDialog, confirmDialog, menu, mi } from "../lib/ui.js";
import { attendanceStats, attKey, ATT, pfaSummary, RATING, FOLLOW, overallOf, eventApplies, THIRDS, ladderAction } from "../lib/calc.js";
import { cadetDialog, deleteCadet } from "./roster.js";
import { placementsFor, rangeTxt } from "./rankings.js";
import { discDialog } from "./discipline.js";
import { noteRecent } from "../lib/finder.js";
import { resultPill, uniformName, marksText, UNIFORMS } from "../lib/inspect.js";
import { positionsOf, jobsAccess } from "../lib/jobs.js";
import { icon } from "../lib/icons.js";

const COLOR = { green: "var(--green)", yellow: "#E2A400", red: "var(--red)" };
const FEED = { all: "All", eval: "Evaluations", note: "Observations", insp: "Inspections", rank: "Rankings", disc: "Discipline" };
let feedKind = "all", showAllItems = false;

export async function render(el, r) {
  await need("cadets", "events", "attendance", "pfa_tests", "pfa_results", "evaluations", "eval_items", "cadet_notes", "discipline", "det_settings", "profiles", "tasks", "task_done", "flight_roles", "inspections");
  const c = T("cadets").find((x) => x.id === r.args[0]);
  if (!c) { el.innerHTML = `<div class="panel empty">Cadet not found. <a href="#/roster">People</a></div>`; return; }
  noteRecent(c.id);
  const sens = canSeeSensitive(c);
  const s = settingsFor(c.detachment_id);
  const now = today();

  // ---- semester window
  const terms = termsFor(c.detachment_id);
  const curStart = termOf(c.detachment_id, now).start;
  const curIdx = Math.max(0, terms.findIndex((t) => t.start === curStart));
  const q = r.query.get("term");
  const all = q === "all";
  const ti = all ? -1 : q != null && terms[+q] ? +q : curIdx;
  const term = all ? null : terms[ti];
  const lo = all ? "" : term.start || "", hi = all || !terms[ti + 1] ? "9999" : terms[ti + 1].start;
  const inT = (d) => !!d && d >= lo && d < hi;
  const termName = all ? "All semesters" : term.name;
  const scope = all ? "on record" : "this semester";

  // ---- attendance
  const evs = T("events").filter((e) => e.detachment_id === c.detachment_id && inT(e.event_date) && e.event_date <= now).sort(by((e) => e.event_date));
  const A = attKey(T("attendance").filter((a) => a.cadet_id === c.id));
  const at = attendanceStats(c, evs, A);
  const unx = at.PT.unx + at.LLAB.unx;
  const ladPT = ladderAction(s.ladder_pt, at.PT.unx), ladLL = ladderAction(s.ladder_llab, at.LLAB.unx);
  const counted = evs.filter((e) => e.counts && eventApplies(e, c));

  // ---- PFRA (whole history; the header shows the latest score)
  const P = pfaSummary([c], T("pfa_tests").filter((t) => t.detachment_id === c.detachment_id), T("pfa_results"));
  const p = P.by[c.id];

  // ---- evaluations, notes, discipline
  const items = [...T("eval_items")].sort(by((i) => (i.kind === "sob" ? "0" : "1") + String(i.sort).padStart(4, "0") + i.code));
  const ev = sens ? T("evaluations").filter((e) => e.cadet_id === c.id && inT(e.eval_date)).sort(by((e) => e.eval_date + e.created_at)) : [];
  const col = Object.fromEntries(ev.map((e) => [e.id, overallOf(e, items)]));
  const nCol = { green: 0, yellow: 0, red: 0 };
  ev.forEach((e) => { if (col[e.id]) nCol[col[e.id]]++; });
  const follow = ev.filter((e) => e.follow_up !== "none");
  const notes = sens ? T("cadet_notes").filter((n) => n.cadet_id === c.id && inT(n.created_at.slice(0, 10))) : [];
  const disc = sens ? T("discipline").filter((d) => d.cadet_id === c.id && inT(d.incident_date)) : [];
  const insp = sens ? T("inspections").filter((i) => i.cadet_id === c.id && inT(i.inspection_date)).sort(by((i) => i.inspection_date + i.created_at)) : [];
  const lastI = insp[insp.length - 1], inspFails = insp.filter((i) => !i.passed).length;

  // ---- positions and suspenses
  const roles = T("flight_roles").filter((x) => x.cadet_id === c.id && inT(x.week_start)).sort(by((x) => x.week_start));
  const prof = T("profiles").find((x) => x.cadet_id === c.id);
  const toks = prof ? tokensOf(prof, c) : [];
  const susp = prof ? T("tasks").filter((t) => t.kind === "suspense" && t.detachment_id === c.detachment_id && inT(t.due || t.created_at.slice(0, 10)) && aimedAt(t.audience, toks)).sort(by((t) => t.due || "")) : [];
  const doneSet = new Set(T("task_done").filter((d) => prof && d.profile_id === prof.id).map((d) => d.task_id));
  const late = susp.filter((t) => !doneSet.has(t.id) && t.due && t.due < now);

  // ---- neighbours, for stepping through cadets in name order
  const sib = T("cadets").filter((x) => x.detachment_id === c.detachment_id && (x.status === "active" || x.id === c.id) && canSeeSensitive(x) === sens).sort(by((x) => x.last_name + x.first_name));
  const si = sib.findIndex((x) => x.id === c.id), prev = sib[si - 1], next = sib[si + 1];
  const qs = all ? "?term=all" : q != null ? `?term=${ti}` : "";

  const tile = (label, big, sub, cls = "", extra = "") => `<div class="pk-t ${cls}"><span>${label}</span><b>${big}</b>${extra}<small>${sub}</small></div>`;
  const meter = (v) => (v == null ? "" : `<i class="pk-m"><i style="width:${Math.round(v * 100)}%"></i><i class="goal" style="left:${Math.round(s.attendance_goal * 100)}%"></i></i>`);
  const attTile = (k, lab) => { const x = at[k]; return tile(lab, pct(x.pct), x.att + x.unx ? `${x.att} of ${x.att + x.unx} counted${x.exc ? ` · ${x.exc} excused` : ""}` : "Nothing counted yet", x.pct != null && x.pct < s.attendance_goal ? "bad" : "", meter(x.pct)); };
  const evBar = ev.length ? `<i class="pk-bar">${["green", "yellow", "red"].map((k) => (nCol[k] ? `<i style="flex:${nCol[k]};background:${COLOR[k]}" title="${nCol[k]} ${RATING[k].label.toLowerCase()}"></i>` : "")).join("")}</i>` : "";
  const lastF = follow[follow.length - 1];

  const jobs = S.missing.jobs ? [] : positionsOf(c.id, c.detachment_id);
  const more = (jobsAccess() ? mi("", "Task them", { href: `#/todo?task=${c.id}` }) + mi("", "Their taskings and POAM", { href: `#/poam?who=${c.id}` }) + "<hr>" : "") + (sens && c.status === "active" ? mi("", "Score an inspection", { href: `#/inspections?cadet=${c.id}` }) : "") + (sens ? mi('id="addDisc"', "Log a discipline entry") : "") + mi('id="print"', "Print this profile")
    + (isCadre() || c.tier === "GMC" ? "<hr>" + mi('id="edit"', "Edit details (class, flight, status)") : "") + (isCadre() ? mi('id="del"', "Delete cadet", { danger: true }) : "");
  // Only sections with something in them; the empty ones become one line under the tiles.
  const side = `        ${P.tests.length ? pfraPanel(P, p, s) : ""}
        ${sens && insp.length ? inspPanel(c, insp, scope) : ""}
        ${roles.length ? `<section class="panel"><h2>Flight positions</h2>${`<table class="t"><tbody>${roles.map((x) => `<tr><td class="nowrap mono small">${esc(fmtDay(x.week_start))}</td><td><b>${esc(x.position)}</b></td><td class="mut small">${esc(x.flight)}</td></tr>`).join("")}</tbody></table>`}</section>` : ""}
        ${prof && susp.length ? `<section class="panel"><h2>Suspenses</h2>${`<ul class="pf-sus">${susp.map((t) => { const d = doneSet.has(t.id), o = !d && t.due && t.due < now; return `<li class="${d ? "done" : o ? "late" : ""}"><span>${d ? "Done" : o ? "Overdue" : "Open"}</span>${esc(t.title)}${t.due ? ` <small>due ${esc(fmtDay(t.due))}</small>` : ""}</li>`; }).join("")}</ul>`}<p class="small" style="margin:10px 0 0"><a href="#/tasks">Suspense tracker</a></p></section>` : ""}`;
  const empties = [sens && !ev.length && "evaluations", !P.tests.length && "PFRA tests", sens && !insp.length && "inspections", !roles.length && "flight positions", prof && !susp.length && "suspenses"].filter(Boolean);
  el.innerHTML = `<div class="toolbar no-print pf-tb"><a class="btn" href="#/roster">${icon("back")}People</a>
      <label class="pf-term">Semester <select id="term">${terms.map((t, i) => `<option value="${i}"${i === ti ? " selected" : ""}>${esc(t.name)}${i === curIdx ? " (now)" : ""}</option>`).join("")}<option value="all"${all ? " selected" : ""}>All semesters</option></select></label>
      <span class="sp"></span>${menu("More", more)}
      ${sens ? `<button class="btn" id="addNote">Add observation</button><a class="btn primary" href="#/evals/new?cadet=${c.id}">New evaluation</a>` : ""}</div>
    <header class="pf-h">
      <div class="pf-step no-print">${prev ? `<a href="#/cadet/${prev.id}${qs}" title="Previous cadet by name">${icon("chevl")}C/${esc(prev.last_name)}</a>` : "<span></span>"}${next ? `<a href="#/cadet/${next.id}${qs}" title="Next cadet by name">C/${esc(next.last_name)}${icon("chev")}</a>` : ""}</div>
      <h1>${esc(c.last_name)}${c.first_name ? `<span>, ${esc(c.first_name)}</span>` : ""}</h1>
      <div class="sub">${[c.tier, termName, c.as_level, c.school, c.flight && c.flight + " Flight", c.squadron, c.directorate, multiDet() && detName(c.detachment_id)].filter(Boolean).map(esc).join(" · ")}${c.status !== "active" ? ` ${statusTag(c)}` : ""}${prof ? ` · <span class="mut">account: ${esc(prof.username)}</span>` : ""}</div>
      ${jobs.length ? `<div class="pf-jobs"><span class="lbl">On the org chart</span>${jobs.map((n) => `<a href="#/org?find=${c.id}">${esc(n.title)}</a>`).join("")}</div>` : ""}
    </header>
    <div class="pk">
      ${attTile("PT", "PT attendance")}${attTile("LLAB", "LLAB attendance")}
      ${tile("Unexcused", String(unx), unx ? esc([ladPT && `PT: ${ladPT.action}`, ladLL && `LLAB: ${ladLL.action}`].filter(Boolean).join(" · ")) : `None ${scope}`, unx ? "bad" : "")}
      ${tile("PFRA", p.latest == null ? "None" : fs(p.latest), p.latest == null ? "No complete score" : `${p.delta != null ? `<b class="${p.delta > 0 ? "pos" : p.delta < 0 ? "neg" : ""}">${signed(p.delta)}</b> since first · ` : ""}pass is ${s.pfa_pass}`, p.latest != null && p.latest < s.pfa_pass ? "bad" : "")}
      ${sens ? tile("Evaluations", String(ev.length), ev.length ? ["green", "yellow", "red"].map((k) => `${nCol[k]} ${RATING[k].label.toLowerCase()}`).join(" · ") : `None ${scope}`, nCol.red ? "bad" : nCol.yellow ? "warn" : "", evBar) : ""}
      ${sens ? tile("Follow-ups", String(follow.length), lastF ? `Latest: ${esc(lastF.follow_up)}, ${esc(fmtDay(lastF.eval_date))}` : "None recommended", follow.some((e) => e.follow_up === "significant") ? "bad" : follow.length ? "warn" : "") : ""}
      ${sens ? tile("Inspections", insp.length ? `${insp.length - inspFails}/${insp.length}` : "None", lastI ? `Latest ${lastI.passed ? "pass" : "fail"} ${fs(+lastI.score)} · ${esc(lastI.event_label || fmtDay(lastI.inspection_date))}${inspFails ? ` · ${inspFails} failed` : ""}` : `None ${scope}`, lastI && !lastI.passed ? "bad" : inspFails ? "warn" : "") : ""}
      ${prof && susp.length ? tile("Suspenses", `${susp.filter((t) => doneSet.has(t.id)).length}/${susp.length}`, late.length ? plural(late.length, "overdue", "overdue") : "None overdue", late.length ? "bad" : "") : ""}
    </div>
    <div id="rk"></div>
    ${empties.length ? `<p class="pf-none">No ${orList(empties)} ${scope}.${c.status === "active" && sens && !insp.length ? ` <a class="no-print" href="#/inspections?cadet=${c.id}">Score an inspection</a>` : ""}</p>` : ""}
    <div class="pf${side.trim() ? "" : " solo"}">
      <div class="pf-main">
        ${sens && ev.length ? evalPanel(ev, col, items, termName) : ""}
        ${sens ? `<section class="panel section"><h2>Comments and observations</h2><div class="seg no-print" role="group" aria-label="Show" id="feedSeg"></div><div id="feed" class="feed"></div></section>` : ""}
        ${attPanel(c, counted, A, at, termName)}
      </div>
      ${side.trim() ? `<aside class="pf-side">${side}</aside>` : ""}
    </div>`;

  // ---- feed (ranking notes join it once they load)
  const feed = [
    ...ev.map((e) => ({ k: "eval", d: e.eval_date, t: e.created_at, e })),
    ...notes.map((n) => ({ k: "note", d: n.created_at.slice(0, 10), t: n.created_at, n })),
    ...disc.map((x) => ({ k: "disc", d: x.incident_date, t: x.incident_date, x })),
    // Inspections that found something: a discrepancy, a missed question, a comment or a fail.
    ...insp.filter((i) => !i.passed || i.missed || (i.marks || []).length || i.comments).map((i) => ({ k: "insp", d: i.inspection_date, t: i.created_at, i })),
  ];
  const drawFeed = () => {
    const box = el.querySelector("#feed"); if (!box) return;
    const cnt = (k) => (k === "all" ? feed.length : feed.filter((f) => f.k === k).length);
    if (feedKind !== "all" && !cnt(feedKind)) feedKind = "all";
    el.querySelector("#feedSeg").innerHTML = Object.entries(FEED).map(([k, l]) => `<button data-fk="${k}" aria-pressed="${k === feedKind}"${cnt(k) || k === "all" ? "" : " disabled"}>${l} <span class="mut">${cnt(k)}</span></button>`).join("");
    const list = feed.filter((f) => feedKind === "all" || f.k === feedKind).sort((a, b) => (b.d + b.t).localeCompare(a.d + a.t));
    box.innerHTML = list.length ? list.map((f) => feedItem(f, items)).join("") : `<p class="mut" style="margin:0">Nothing ${scope}. Evaluation comments, observations, ranking comments and discipline entries show up here.</p>`;
    box.querySelectorAll("[data-delnote]").forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog("Delete this observation?", "This cannot be undone."))) return;
      try { ok(await sb.from("cadet_notes").delete().eq("id", b.dataset.delnote)); stale("cadet_notes"); await need("cadet_notes"); render(el, r); } catch (e) { toast(e.message, "err"); }
    }));
  };
  if (sens) {
    drawFeed();
    el.querySelector("#feedSeg").onclick = (e) => { const b = e.target.closest("[data-fk]"); if (b) { feedKind = b.dataset.fk; drawFeed(); } };
  }

  // ---- handlers
  el.querySelector("#term").onchange = (e) => { const v = e.target.value; location.hash = `#/cadet/${c.id}${v === "all" ? "?term=all" : +v === curIdx ? "" : "?term=" + v}`; };
  el.querySelector("#print").onclick = () => window.print();
  const ed = el.querySelector("#edit"); if (ed) ed.onclick = () => cadetDialog(c).then((x) => x && render(el, r));
  const dl = el.querySelector("#del"); if (dl) dl.onclick = () => deleteCadet(c).then((x) => x && (location.hash = "#/roster"));
  const ad = el.querySelector("#addDisc"); if (ad) ad.onclick = () => discDialog(null, c.id).then((x) => x && render(el, r));
  const an = el.querySelector("#addNote");
  if (an) an.onclick = () => editDialog(`Observation on C/${c.last_name}`, `<p class="note">Something you saw at PT, LLAB, in class or around the detachment. Staff and cadre can read it; the cadet can't.</p><label class="f">Observation<textarea name="body" required></textarea></label><label class="f" style="margin-top:10px">From<input type="text" name="source" value="${esc(S.me.display_name)}"></label>`, async (f) => {
    ok(await sb.from("cadet_notes").insert({ cadet_id: c.id, body: f.body.trim(), source: f.source.trim() || S.me.display_name }));
    stale("cadet_notes"); await need("cadet_notes");
  }).then((x) => x && render(el, r));
  const tg = el.querySelector("#mxAll"); if (tg) tg.onclick = () => { showAllItems = !showAllItems; render(el, r); };

  // ---- rankings load last (one request per cycle)
  if (sens) placementsFor(c.id).then((list) => {
    if (!el.isConnected || !el.querySelector("#rk") || location.hash.indexOf(c.id) < 0) return;
    const ranked = list.filter((x) => x.R.M[c.id]);
    if (ranked.length) el.querySelector("#rk").innerHTML = `<section class="panel section"><h2>Rankings</h2><div class="pf-rks">${ranked.map(({ cy, R }) => { const m = R.M[c.id]; return `<a class="pf-rki" href="#/rankings/${cy.id}"><span>${esc(cy.name)}</span><b>${m.rank}<small> of ${R.N}</small></b><small>${THIRDS[R.thirdOf[c.id]]} · likely ${rangeTxt(m)} · avg ${f1(m.avg)} over ${plural(m.n, "list")}</small></a>`; }).join("")}</div></section>`;
    list.forEach(({ cy, R }) => (R.notes[c.id] || []).filter((n) => !n.draft).forEach((n) => {
      const d = (cy.created_at || "").slice(0, 10);
      if (all || inT(d) || (cy.term && term && cy.term === term.name)) feed.push({ k: "rank", d, t: cy.created_at || "", n, cy });
    }));
    drawFeed();
  }).catch(() => {});
}

// ------------------------------------------------------------------ evaluations
function evalPanel(ev, col, items, termName) {
  if (!ev.length) return `<section class="panel section"><h2>Evaluations</h2><p class="mut" style="margin:0">No evaluations in ${esc(termName)}.</p></section>`;
  const rated = items.filter((i) => ev.some((e) => e.scores[i.code] && e.scores[i.code] !== "not_observed"));
  const below = (i) => ev.filter((e) => ["yellow", "red"].includes(e.scores[i.code])).length;
  const rows = showAllItems ? rated : rated.filter((i) => below(i));
  const nm = (i) => (i.kind === "sob" ? `<b>${esc(i.code)}</b> ${esc(i.label)}` : `<b>${esc(i.label)}</b>`);
  return `<section class="panel section"><h2>Evaluations <span class="mut mono small">${ev.length}</span></h2>
    <div class="etl">${ev.map((e) => { const o = col[e.id]; return `<a class="etl-i" href="#/evals/${e.id}" style="--c:${o ? COLOR[o] : "var(--line)"}" title="Open this evaluation">
      <i>${o ? RATING[o].label : "No rating"}</i><b>${esc(fmtDay(e.eval_date))}</b><span>${esc(e.event_label || "Evaluation")}</span><small>${esc(e.evaluator_label || "")}</small>${e.follow_up !== "none" ? `<em class="${e.follow_up === "significant" ? "sig" : ""}">${e.follow_up === "significant" ? "Significant" : "Developmental"} follow-up</em>` : ""}</a>`; }).join("")}</div>
    <div class="mx-h"><h3>${showAllItems ? "Every rated SOB and trait" : "SOBs and traits rated below green"}</h3><button class="linkbtn no-print" id="mxAll">${showAllItems ? "Only below green" : `Show all ${rated.length} rated`}</button></div>
    ${rows.length ? `<div class="tablewrap"><table class="t mx"><thead><tr><th>Item</th>${ev.map((e) => `<th class="c" title="${esc(e.event_label || "")}">${esc(fmtDay(e.eval_date))}</th>`).join("")}<th class="num">Below green</th></tr></thead><tbody>
      ${rows.map((i) => { const b = below(i); return `<tr${b >= 2 ? ' class="rep"' : ""}><td>${nm(i)}</td>${ev.map((e) => { const v = e.scores[i.code], cm = (e.comments || {})[i.code]; return `<td class="c">${v && RATING[v] ? `<span class="chip ${RATING[v].cls}${cm ? " cm" : ""}" title="${esc(RATING[v].label + (cm ? ": " + cm : ""))}">${RATING[v].short}</span>` : ""}</td>`; }).join("")}<td class="num">${b ? `<b class="${b >= 2 ? "neg" : ""}">${b}</b>` : `<span class="mut">0</span>`}</td></tr>`; }).join("")}
      </tbody></table></div>${rows.some((i) => below(i) >= 2) ? `<p class="mut small" style="margin:8px 0 0">Shaded rows were below green more than once. A dot on a rating means the evaluator left a comment; hover to read it.</p>` : ""}` : `<p class="mut small" style="margin:0">Every rated item was green.</p>`}
  </section>`;
}

function feedItem(f, items) {
  const lab = Object.fromEntries(items.map((i) => [i.code, i.kind === "sob" ? i.code : i.label]));
  if (f.k === "eval") {
    const e = f.e, o = overallOf(e, items);
    const flagged = Object.entries(e.scores).filter(([, v]) => v === "yellow" || v === "red");
    return `<article class="fe" style="--c:${o ? COLOR[o] : "var(--line)"}"><header><span class="fe-k">Evaluation</span><span>${esc(fmtDayY(e.eval_date))}${e.event_label ? ` · ${esc(e.event_label)}` : ""} · ${esc(e.evaluator_label || "")}</span>
        <span class="fe-r">${o ? `<span class="chip ${RATING[o].cls}">${RATING[o].label}</span>` : ""}${e.follow_up !== "none" ? ` <span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${esc(e.follow_up)} follow-up</span>` : ""} <a class="no-print" href="#/evals/${e.id}">Open</a></span></header>
      ${flagged.length ? `<p class="fe-fl"><b>Below green:</b> ${flagged.map(([k, v]) => `<span class="chip ${RATING[v].cls}">${esc(lab[k] || k)}</span>`).join(" ")}</p>` : ""}
      ${e.did_well ? `<p><b>Did well:</b> ${esc(e.did_well)}</p>` : ""}${e.focus_area ? `<p><b>Focus on:</b> ${esc(e.focus_area)}</p>` : ""}
      ${Object.entries(e.comments || {}).map(([k, v]) => `<p><b>${esc(lab[k] || k)}:</b> ${esc(v)}</p>`).join("")}${e.additional ? `<p class="mut">${esc(e.additional)}</p>` : ""}
      ${e.follow_up !== "none" ? `<p class="mut small">${esc(FOLLOW[e.follow_up])}.</p>` : ""}</article>`;
  }
  if (f.k === "note") {
    const n = f.n;
    return `<article class="fe" style="--c:var(--navy-ink)"><header><span class="fe-k">Observation</span><span>${esc(fmtDayY(f.d))} · ${esc(n.source || "")}</span>${n.author_id === S.me.id || isCadre() ? `<span class="fe-r"><button class="linkbtn no-print" data-delnote="${n.id}">Delete</button></span>` : ""}</header><p>${esc(n.body)}</p></article>`;
  }
  if (f.k === "rank") {
    return `<article class="fe" style="--c:var(--orange)"><header><span class="fe-k">Ranking</span><span>${esc(f.cy.name)} · ${esc(f.n.by)}${f.n.by !== f.n.group ? ` · ${esc(f.n.group)}` : ""}</span><span class="fe-r"><a class="no-print" href="#/rankings/${f.cy.id}">Open</a></span></header><p>${esc(f.n.text)}</p></article>`;
  }
  if (f.k === "insp") {
    const i = f.i;
    return `<article class="fe" style="--c:${i.passed ? "var(--navy-ink)" : "var(--red)"}"><header><span class="fe-k">Inspection</span><span>${esc(fmtDayY(i.inspection_date))}${i.event_label ? ` · ${esc(i.event_label)}` : ""} · ${esc(uniformName(i.uniform))} · ${esc(i.inspector_label)}</span><span class="fe-r">${resultPill(i)}</span></header><p>${esc(marksText(i))}</p>${i.comments ? `<p class="mut">${esc(i.comments)}</p>` : ""}</article>`;
  }
  const x = f.x;
  return `<article class="fe" style="--c:var(--red)"><header><span class="fe-k">Discipline</span><span>${esc(fmtDayY(x.incident_date))}${x.opord ? ` · OPORD ${esc(x.opord)}` : ""}</span><span class="fe-r"><a class="no-print" href="#/discipline">Log</a></span></header><p><b>${esc(x.reason || "")}</b>${x.action ? `<span class="mut"> · ${esc(x.action)}</span>` : ""}</p></article>`;
}

// ------------------------------------------------------------------ attendance
function attPanel(c, counted, A, at, termName) {
  const kindOf = (e) => (e.kind === "PT" || e.kind === "LLAB" ? e.kind : "Other");
  const kinds = ["PT", "LLAB", "Other"].map((k) => [k, counted.filter((e) => kindOf(e) === k)]).filter(([, l]) => l.length);
  const off = counted.map((e) => ({ e, a: A[e.id + "|" + c.id] })).filter(({ a }) => a && !["present", "alt_pt"].includes(a.status)).reverse();
  const nt = counted.filter((e) => !A[e.id + "|" + c.id]).length;
  const cell = (e) => { const a = A[e.id + "|" + c.id], st = a ? ATT[a.status] : null; return `<a href="#/attendance/event/${e.id}" class="ast-i ${st ? st.cls : "none"}" title="${esc(fmtDay(e.event_date) + " · " + e.name + ": " + (st ? st.label : "Not taken") + (a && a.note ? " (" + a.note + ")" : ""))}"></a>`; };
  return `<section class="panel section"><h2>Attendance</h2>
    ${kinds.length ? `<div class="ast">${kinds.map(([k, l]) => `<div class="ast-r"><span class="ast-k">${k}</span><div class="ast-c">${l.map(cell).join("")}</div><b class="ast-p">${at[k] ? pct(at[k].pct) : ""}</b></div>`).join("")}</div>
      <p class="ast-l">${["present", "late", "excused", "pending", "unexcused"].map((k) => `<span><i class="${ATT[k].cls}"></i>${ATT[k].label}</span>`).join("")}<span><i class="none"></i>Not taken</span></p>` : `<p class="mut">No counted events in ${esc(termName)} yet.</p>`}
    ${off.length ? `<table class="t"><thead><tr><th>Date</th><th>Event</th><th>Status</th><th>Note</th></tr></thead><tbody>${off.map(({ e, a }) => `<tr data-href="#/attendance/event/${e.id}"><td class="nowrap">${esc(fmtDay(e.event_date))}</td><td>${esc(e.name)}</td><td><span class="chip ${ATT[a.status].cls}">${ATT[a.status].label}</span></td><td class="mut small">${esc(a.note || "")}</td></tr>`).join("")}</tbody></table>` : kinds.length && nt < counted.length ? `<p class="mut small" style="margin:0">Present at every event taken so far.</p>` : ""}
    ${nt && kinds.length ? `<p class="mut small" style="margin:8px 0 0">${plural(nt, "event")} not taken yet for this cadet.</p>` : ""}
  </section>`;
}

// ------------------------------------------------------------------ inspections
function inspPanel(c, insp, scope) {
  const act = c.status === "active" ? `<p class="small no-print" style="margin:10px 0 0"><a href="#/inspections?cadet=${c.id}">Score an inspection</a></p>` : "";
  if (!insp.length) return `<section class="panel"><h2>Inspections</h2><p class="mut small" style="margin:0">None ${scope}.</p>${act}</section>`;
  return `<section class="panel"><h2>Inspections</h2><table class="t"><tbody>${[...insp].reverse().map((i) => `<tr title="${esc(marksText(i) + (i.comments ? " · " + i.comments : ""))}"><td class="nowrap">${esc(fmtDay(i.inspection_date))}<br><small class="mut">${esc(i.event_label || "")}</small></td><td class="small">${esc(UNIFORMS[i.uniform] ? UNIFORMS[i.uniform].short : i.uniform)}${(i.marks || []).length || i.missed ? `<br><small class="mut">${esc(marksText(i))}</small>` : ""}</td><td class="num">${resultPill(i)}</td></tr>`).join("")}</tbody></table>${act}</section>`;
}

// ------------------------------------------------------------------ PFRA
function pfraPanel(P, p, s) {
  if (!P.tests.length) return `<section class="panel"><h2>PFRA</h2><p class="mut small" style="margin:0">No tests on file.</p></section>`;
  const pts = P.tests.map((t, i) => ({ t, v: p.sc[i] })).filter((x) => x.v != null);
  let spark = "";
  if (pts.length > 1) {
    const W = 280, H = 64, lo = Math.min(s.pfa_pass - 5, ...pts.map((x) => x.v)), hiV = Math.max(100, ...pts.map((x) => x.v));
    const X = (i) => 8 + (i * (W - 16)) / (pts.length - 1), Y = (v) => H - 6 - ((v - lo) / (hiV - lo || 1)) * (H - 12);
    spark = `<svg class="pf-sp" viewBox="0 0 ${W} ${H}" role="img" aria-label="PFRA scores over time"><line x1="0" x2="${W}" y1="${Y(s.pfa_pass)}" y2="${Y(s.pfa_pass)}" class="pass"/><polyline points="${pts.map((x, i) => `${X(i)},${Y(x.v)}`).join(" ")}"/>${pts.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.v)}" r="3.5" class="${x.v < s.pfa_pass ? "low" : ""}"><title>${esc(x.t.name)}: ${fs(x.v)}</title></circle>`).join("")}</svg>`;
  }
  return `<section class="panel"><h2>PFRA</h2>${spark}<table class="t pf-pfa"><thead><tr><th>Test</th><th class="num">Push</th><th class="num">Sit</th><th>Run</th><th class="num">Score</th></tr></thead><tbody>${P.tests.map((t, i) => { const r0 = p.recs[i]; return `<tr><td>${esc(t.name)}<br><small class="mut">${esc(fmtDay(t.test_date))}</small></td><td class="num">${r0 ? fs(r0.pushups) : ""}</td><td class="num">${r0 ? fs(r0.situps) : ""}</td><td>${r0 ? esc(r0.run_time || "") : ""}</td><td class="num">${p.sc[i] != null ? `<b class="${p.sc[i] < s.pfa_pass ? "neg" : ""}">${fs(p.sc[i])}</b>` : r0 ? `<span class="mut small">${esc(r0.status)}</span>` : '<span class="mut small">none</span>'}</td></tr>`; }).join("")}</tbody></table>${p.delta != null ? `<p class="note" style="margin:10px 0 0">Change since first complete score: <b class="${p.delta > 0 ? "pos" : p.delta < 0 ? "neg" : ""}">${signed(p.delta)}</b></p>` : ""}</section>`;
}
const orList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
