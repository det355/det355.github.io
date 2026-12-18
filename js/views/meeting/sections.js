// Staff meeting: each section as it shows on the page (title, context line, tools and body).
import { T, multiDet, detName, canSeeSensitive, termOf } from "../../lib/data.js";
import { esc, fmtDay, fmtDayY, by, groupBy, pct, fs, signed, plural, AS_LEVELS } from "../../lib/util.js";
import { CONFIG } from "../../config.js";
import { ATT, latestColors, pfaSummary, attendanceStats, belowGoal } from "../../lib/calc.js";
import { markShort } from "../../lib/inspect.js";
import { icon } from "../../lib/icons.js";
import { SECTIONS, TITLE, EDITABLE, DEBRIEF, ws, at, evMode, attTab, choosing, logged } from "./report-state.js";
import { lines, footUnit, nb, none, ul, f2Label } from "./helpers.js";
import { evStats, autoTitle, evalWindow, sensEvals, inspData, lad, pfraTests, weekLines, roadParts, heads, bins, f2Data, f2Short } from "./week.js";
import { scoreText } from "../../lib/form2ui.js";

// The sections in this week's meeting: the overview always, the rest unless left out.
export const shown = (D) => SECTIONS.filter(([k]) => k === "overview" || !D.skip.includes(k));

// The agenda rail, or the list of sections to tick while choosing them.
export function navHtml(X, D) {
  const H = heads(X, D), v = shown(D);
  return (choosing ? `<p class="mt-nh">Untick what to leave out this week</p>` : "") + SECTIONS.map(([k, t]) => {
    const off = k !== "overview" && D.skip.includes(k);
    if (off && !choosing) return "";
    const n = String(v.findIndex(([x]) => x === k) + 1).padStart(2, "0");
    return choosing
      ? `<label class="mt-ni pick"><input type="checkbox" data-pick="${k}"${off ? "" : " checked"}${k === "overview" ? " disabled" : ""}><span>${esc(t)}</span><em></em></label>`
      : `<button type="button" class="mt-ni${k === at ? " on" : ""}" data-go="${k}"><i>${n}</i><span>${esc(t)}</span><em class="${H[k] && H[k].bad ? "bad" : ""}">${esc((H[k] && H[k].b) || "")}</em></button>`;
  }).join("") + (choosing ? `<button type="button" class="btn small mt-done" id="chooseDone">Done</button>` : "");
}

// The section being shown, with its header, Edit button and page footer.
export function stageHtml(X, D, editing, counts) {
  const v = shown(D);
  const i = v.findIndex(([k]) => k === at);
  const sec = SECTION_VIEWS[at](X, D, { editing: editing === at, counts });
  return `<header class="mt-sh"><div class="mt-tt"><h2>${esc(sec.title || TITLE[at])}</h2>${sec.sub ? `<span class="mt-ctx">${esc(sec.sub)}</span>` : ""}</div><span class="sp"></span>${sec.tools || ""}${EDITABLE.includes(at) ? `<button type="button" class="btn small mt-ed${editing === at ? " primary" : ""}" data-edit="${at}">${editing === at ? "Done" : at === "overview" ? "Edit title" : "Edit"}</button>` : ""}</header>
      <div class="mt-sb">${sec.body}</div>
      <footer class="mt-sf"><b>${esc(footUnit())}</b><i>“${esc(CONFIG.MOTTO.toUpperCase())}”</i><span class="sp"></span><span class="mt-pg"><button type="button" data-step="-1" aria-label="Previous section"${i <= 0 ? " disabled" : ""}>${icon("chevl")}</button>${i + 1} / ${v.length}<button type="button" data-step="1" aria-label="Next section"${i >= v.length - 1 ? " disabled" : ""}>${icon("chev")}</button></span></footer>`;
}

export const SECTION_VIEWS = {
  overview(X, D, o) {
    const H = heads(X, D);
    const cards = SECTIONS.filter(([k]) => !["overview", "questions"].includes(k) && !D.skip.includes(k)).map(([k, t], i) =>
      `<button type="button" class="mt-ac${H[k] && H[k].bad ? " bad" : ""}" data-go="${k}"><b>${esc(t)}</b><span>${esc((H[k] && H[k].t) || "")}</span></button>`).join("");
    return {
      title: "Overview",
      sub: `${fmtDayY(ws)} to ${fmtDayY(X.we)}${multiDet() ? " · " + detName(X.det) : ""}`,
      body: `<div class="mt-ov">
        ${o.editing ? `<label class="f mt-tin">Meeting title <span class="mut">(leave blank to use the OPORD numbers)</span><input type="text" data-k="title" value="${esc(D.title || "")}" placeholder="${esc(autoTitle(X))}"></label>` : `<h3 class="mt-big">${esc(D.title || autoTitle(X))}</h3>`}
        <p class="mt-kick">${esc(CONFIG.SITE_NAME)} · ${esc(fmtDay(ws))} to ${esc(fmtDayY(X.we))}</p>
        <div class="mt-ag">${cards}</div></div>`,
    };
  },

  opord(X, D, o) {
    const op = X.opNow;
    const lst = weekLines(X, ws, X.we, op);
    const row = (l) => {
      const ev = l.oe && l.oe.event_id ? X.evs.find((e) => e.id === l.oe.event_id) : l.ev;
      const s = ev ? evStats(X, ev) : null;
      const su = l.oe && l.oe.signup ? (o.counts[l.oe.id] || { n: 0 }).n : null;
      const attr = l.oe ? `data-oe="${l.oe.id}"` : l.ev ? `data-event="${l.ev.id}"` : "";
      const tag = attr ? `button type="button"` : "div";
      const tags = l.oe ? `${l.oe.mandatory ? "" : `<span class="tag">voluntary</span>`}${su != null ? ` <span class="tag">${su}${l.oe.signup_cap ? "/" + l.oe.signup_cap : ""} signed up</span>` : ""}` : "";
      return `<${tag} class="mt-row" ${attr}><span class="d">${esc(fmtDay(l.date))}</span><span class="t">${esc(l.time || "")}</span><b>${esc(l.name)}</b><span>${esc(l.where || "")}</span><span>${esc(l.uod || "")}</span><span class="r">${tags}${s && s.pct != null ? ` <b class="${belowGoal(s.pct, X.s.attendance_goal) ? "neg" : ""}">${pct(s.pct)}</b>` : ""}</span></${attr ? "button" : "div"}>`;
    };
    return {
      title: op ? `OPORD ${op.number}${op.title ? ` · ${op.title}` : ""}` : X.nNow != null ? `OPORD ${X.nNow}` : "This week's OPORD",
      sub: op ? (op.published ? "Published" : "Draft, not published yet") : X.nNow != null ? "From the master schedule (no OPORD written)" : "",
      tools: op ? `<a class="btn small" href="#/opord/${op.id}" target="_blank" rel="noopener">Open OPORD${icon("ext")}</a>` : `<a class="btn small" href="#/opord" target="_blank" rel="noopener">OPORDs${icon("ext")}</a>`,
      body: `${op && op.notes ? `<div class="mt-intent">${esc(op.notes)}</div>` : ""}
        ${lst.length ? `<div class="mt-rows"><div class="mt-row mt-rh"><span>Date</span><span>Time</span><span>Event</span><span>Location</span><span>Uniform</span><span class="r">Attended</span></div>${lst.map(row).join("")}</div>
        <p class="mt-cap">${op ? "Click an event for its details, sign-ups and who was there." : "Click an attendance event to see who was there."}</p>` : none("Nothing on the schedule or an OPORD for this week.")}`,
    };
  },

  attendance(X) {
    const goal = X.s.attendance_goal;
    const seg = `<div class="seg mt-segc" role="group" aria-label="Show">${[["ladder", "Ladder"], ["week", "This week"], ["term", "Semester"]].map(([k, l]) => `<button type="button" data-seg="att:${k}" aria-pressed="${attTab === k}">${l}</button>`).join("")}</div>`;
    let body = "";
    if (attTab === "ladder") {
      const rows = lad(X);
      const col = (key, ladder, cls, head) => {
        const max = Math.max(...ladder.map((r) => r.n));
        return `<div><h3 class="${cls}">${head}</h3>${[...ladder].sort((a, b) => b.n - a.n).map((r) => {
          const hit = rows.filter((x) => (r.n === max ? x[key] >= r.n : x[key] === r.n)).sort(by((x) => x.c.last_name));
          return `<div class="mt-rung${hit.length ? " hot" : ""}"><div><b>${r.n}${r.n === max ? "+" : ""}</b>${esc(r.action)}</div><div data-list>${hit.map((x) => nb(X, x.c, "", x[key + "New"] ? "new" : "")).join("") || `<span class="mt-dash">—</span>`}</div></div>`;
        }).join("")}</div>`;
      };
      body = `<div class="mt-lad">${col("pt", X.s.ladder_pt, "pt", "Unexcused PT absences")}${col("llab", X.s.ladder_llab, "ll", "Unexcused LLAB absences")}</div>
        <p class="mt-cap"><span class="mt-hl">Highlighted</span> names moved up in the 7 days to ${esc(fmtDay(X.we))}. Counts are for ${esc(termOf(X.det, X.asOf).name)} only.</p>`;
    } else if (attTab === "week") {
      body = X.weekEvs.length ? `<div class="mt-evs">${X.weekEvs.map((e) => {
        const s = evStats(X, e), n = s.cs.length;
        const bar = ["present", "late", "excused", "pending", "unexcused"].map((k) => (s.g[k].length ? `<i class="${ATT[k].cls}" style="flex:${s.g[k].length}"></i>` : "")).join("") + (s.g.none.length ? `<i class="none" style="flex:${s.g.none.length}"></i>` : "");
        return `<button type="button" class="mt-ev" data-event="${e.id}"><span class="k">${esc(e.kind)} · ${esc(fmtDay(e.event_date))}${e.counts ? "" : " · not counted"}</span><b>${esc(e.name)}</b>
          <span class="p${belowGoal(s.pct, goal) ? " bad" : ""}">${s.pct == null ? "—" : pct(s.pct)}</span><span class="mt-sbar">${bar}</span>
          <span class="m">${s.att} of ${n} there${s.unx ? ` · <b class="neg">${s.unx} unexcused</b>` : ""}${s.g.excused.length ? ` · ${s.g.excused.length} excused` : ""}${s.g.none.length ? ` · ${s.g.none.length} not marked` : ""}</span></button>`;
      }).join("")}</div><p class="mt-cap">Click an event to see who was late, excused or unexcused.</p>` : none("No attendance events this week.");
    } else {
      const evs = X.termEvs.filter((e) => e.counts).sort(by((e) => e.event_date + e.name));
      const st = evs.map((e) => ({ e, s: evStats(X, e) }));
      const max = Math.max(1, ...st.map(({ s }) => s.unx + s.g.excused.length + s.g.pending.length));
      const low = X.cad.map((c) => ({ c, a: attendanceStats(c, X.termEvs, X.A) })).filter(({ a }) => belowGoal(a.PT.pct, goal) || belowGoal(a.LLAB.pct, goal))
        .sort(by(({ a }) => Math.min(a.PT.pct ?? 1, a.LLAB.pct ?? 1)));
      body = evs.length ? `<div class="mt-strip">${st.map(({ e, s }) => {
        const seg = (k, n) => (n ? `<i class="${ATT[k].cls}" style="height:${(n / max) * 100}%"></i>` : "");
        return `<button type="button" class="mt-col${e.event_date >= ws ? " now" : ""}" data-event="${e.id}" title="${esc(e.name)} · ${esc(fmtDay(e.event_date))}: ${s.unx} unexcused, ${s.g.excused.length} excused, ${s.g.pending.length} pending">${seg("unexcused", s.unx)}${seg("pending", s.g.pending.length)}${seg("excused", s.g.excused.length)}</button>`;
      }).join("")}</div><div class="mt-stripl"><span>${esc(fmtDay(evs[0].event_date))}</span><span>Absences at each event this semester: <i class="sw a-u"></i>unexcused <i class="sw a-pe"></i>pending <i class="sw a-e"></i>excused. Click a bar.</span><span>${esc(fmtDay(evs[evs.length - 1].event_date))}</span></div>
        <div class="mt-blk"><h3>Below the ${pct(goal)} goal <span class="mut">${low.length}</span></h3>${low.length ? `<div data-list>${low.map(({ c, a }) => nb(X, c, ` <small>PT ${pct(a.PT.pct)} · LLAB ${pct(a.LLAB.pct)}</small>`, "r")).join("")}</div>` : none("Everyone is at or above the goal.")}</div>` : none("No counted events yet this semester.");
    }
    return { title: "Attendance tracking", sub: attTab === "ladder" ? `Unexcused absences through ${fmtDay(X.we)}` : attTab === "week" ? `${fmtDay(ws)} to ${fmtDay(X.we)}` : termOf(X.det, X.asOf).name, tools: seg, body };
  },

  discipline(X) {
    const list = T("discipline").filter((x) => X.C[x.cadet_id] && canSeeSensitive(X.C[x.cadet_id]));
    const wk = list.filter((x) => x.incident_date >= ws && x.incident_date <= X.we).sort(by((x) => x.incident_date));
    const term = list.filter((x) => x.incident_date >= X.termStart && x.incident_date <= X.we);
    const rep = Object.entries(groupBy(term, (x) => x.cadet_id)).map(([id, l]) => ({ c: X.C[id], n: l.length })).sort((a, b) => b.n - a.n || a.c.last_name.localeCompare(b.c.last_name));
    return {
      title: "Discipline tracking", sub: `${fmtDay(ws)} to ${fmtDay(X.we)}`,
      tools: `<button type="button" class="btn small" id="addDisc">Log an entry</button>`,
      body: `${wk.length ? `<table class="t mt-t"><thead><tr><th>OPORD #</th><th>Cadet</th><th>Reason</th><th>Action</th><th>Date</th></tr></thead><tbody data-list>${wk.map((x) => `<tr><td class="mono">${esc(x.opord || "")}</td><td>${nb(X, X.C[x.cadet_id])}</td><td>${esc(x.reason || "")}</td><td>${esc(x.action || "")}</td><td class="nowrap mono small">${esc(fmtDay(x.incident_date))}</td></tr>`).join("")}</tbody></table>` : none("No new entries this week.")}
        <div class="mt-blk"><h3>This semester <span class="mut">${plural(term.length, "entry", "entries")}</span></h3>${rep.length ? `<div data-list>${rep.map(({ c, n }) => nb(X, c, n > 1 ? ` <small>×${n}</small>` : "", n > 1 ? "r" : "")).join("")}</div>` : none("None yet.")}</div>`,
    };
  },

  inspections(X) {
    const I = inspData(X), pass = I.wk.length - I.fails.length;
    const mk = ([m, n]) => `<button type="button" class="mt-item" data-insp="${esc(m)}"><span>${esc(m === "Knowledge question" ? "Knowledge questions missed" : markShort(m))}</span><b>${n}</b></button>`;
    return {
      title: "Inspections", sub: I.wk.length ? `${fmtDay(ws)} to ${fmtDay(X.we)}` : `Nothing scored ${fmtDay(ws)} to ${fmtDay(X.we)}`,
      tools: `<a class="btn small" href="#/inspections" target="_blank" rel="noopener">Score inspections${icon("ext")}</a>`,
      body: `${I.wk.length ? `<div class="mt-k"><div><b>${I.wk.length}</b><span>Inspected</span></div><div><b>${pct(pass / I.wk.length)}</b><span>Passed</span></div><div class="${I.fails.length ? "bad" : ""}"><b>${I.fails.length}</b><span>Failed</span></div><div><b>${fs(I.avg)}</b><span>Average score</span></div></div>` : ""}
        <div class="mt-two"><div>
          <div class="mt-blk"><h3>Failed this week <span class="mut">${I.fails.length}</span></h3>${I.fails.length ? `<div data-list>${I.fails.map((i) => nb(X, X.C[i.cadet_id], ` <small>${fs(+i.score)}${i.missed >= 2 ? " · knowledge" : ""}</small>`, "r")).join("")}</div>` : none(I.wk.length ? "Everyone passed." : "No inspections this week.")}</div>
          <div class="mt-blk"><h3>Failed more than once this semester</h3>${I.rep.length ? `<div data-list>${I.rep.map(({ c, n }) => nb(X, c, ` <small>×${n}</small>`, "r")).join("")}</div>` : none("Nobody.")}</div>
        </div><div class="mt-blk"><h3>Most common discrepancies <span class="mut">${I.scope === "week" ? "this week" : "this semester"}</span></h3>${I.top.length ? `<div class="mt-items">${I.top.map(mk).join("")}</div>` : none(I.term.length ? "No discrepancies found." : "Nothing scored this semester yet.")}</div></div>
        <p class="mt-cap">Pass is ${fs(X.s.insp_pass)} or better with at least one knowledge question right. Click a name for the cadet, or a discrepancy for who had it.</p>`,
    };
  },

  evals(X) {
    const items = T("eval_items");
    const col = latestColors(sensEvals(X), items, evalWindow(X, evMode));
    const seg = `<div class="seg mt-segc" role="group" aria-label="Evaluations to show">${[["week", "Dated this week"], ["latest", "Latest to date"]].map(([k, l]) => `<button type="button" data-seg="ev:${k}" aria-pressed="${evMode === k}">${l}</button>`).join("")}</div>`;
    const cad = X.cad;
    const boxes = AS_LEVELS.filter((a) => cad.some((c) => c.as_level === a && col[c.id])).map((a) => {
      const g = groupBy(cad.filter((c) => c.as_level === a && col[c.id]), (c) => col[c.id].color);
      return `<div class="mt-box"><h3>${esc(a)}s</h3><div data-list>${[["green", "Green", "g"], ["yellow", "Yellow", "y"], ["red", "Red", "r"]].filter(([k]) => g[k]).map(([k, l, cl]) => `<p class="mt-gl ${cl}">${l} <span>${g[k].length}</span></p>${g[k].sort(by((c) => c.last_name)).map((c) => nb(X, c, col[c.id].ev.follow_up !== "none" ? ` <small title="Follow-up recommended">*</small>` : "", cl)).join("")}`).join("")}</div></div>`;
    }).join("");
    // Items rated below green most often among the evaluations shown.
    const pool = evMode === "week" ? sensEvals(X).filter((e) => e.eval_date >= ws && e.eval_date <= X.we) : Object.values(col).map((x) => x.ev);
    const f = {}; pool.forEach((e) => Object.entries(e.scores || {}).forEach(([k, v]) => { if (v === "yellow" || v === "red") f[k] = (f[k] || 0) + 1; }));
    const lab = Object.fromEntries(items.map((i) => [i.code, i.kind === "sob" ? `${i.code} ${i.label}` : i.label]));
    const top = Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const noEval = evMode === "latest" ? cad.filter((c) => c.tier === "GMC" && !col[c.id]).sort(by((c) => c.last_name)) : [];
    // Form 2s, under the evaluations.
    const F = f2Data(X), pass = F.pool.length - F.fails.length;
    const f2 = `<div class="mt-blk mt-f2"><h3>Form 2s <span class="mut">${F.pool.length ? esc(F.week ? F.events.join(", ") : "each cadet's latest this semester") : ""}</span></h3>
      ${F.pool.length ? `<div class="mt-k"><div><b>${F.pool.length}</b><span>${F.week ? "Filed" : "Cadets"}</span></div><div><b>${pct(pass / F.pool.length)}</b><span>Passed</span></div><div class="${F.fails.length ? "bad" : ""}"><b>${F.fails.length}</b><span>Failed</span></div><div><b>${f2Short(F.avg)}</b><span>Average score</span></div></div>
      <div class="mt-two"><div><div class="mt-blk"><h3>Failed <span class="mut">${F.fails.length}</span></h3>${F.fails.length ? `<div data-list>${F.fails.map((f) => nb(X, X.C[f.cadet_id], ` <small>${scoreText(f.score)}</small>`, "r")).join("")}</div>` : none("Everyone passed.")}</div></div>
        <div><div class="mt-blk"><h3>Most often −1</h3>${F.top.length ? `<div class="mt-items">${F.top.map(([k, n]) => `<button type="button" class="mt-item" data-f2="${esc(k)}"><span>${esc(f2Label(k))}</span><b>${n}</b></button>`).join("")}</div>` : none("No −1s.")}</div></div></div>
      <p class="mt-cap">+1 or better passes. Click a name for the cadet, or a competency for who got a −1.</p>`
      : none(F.week ? "No Form 2s dated this week." : "No Form 2s this semester yet.")}</div>`;
    return {
      title: "Evaluations", sub: evMode === "week" ? `Dated ${fmtDay(ws)} to ${fmtDay(X.we)}` : `Each cadet's latest through ${fmtDay(X.we)}`, tools: seg,
      body: boxes ? `<div class="mt-evw"><div class="mt-evb">${boxes}</div>
        <aside class="mt-blk"><h3>Most often below green</h3>${top.length ? `<div class="mt-items">${top.map(([k, n]) => `<button type="button" class="mt-item" data-item="${esc(k)}"><span>${esc(lab[k] || k)}</span><b>${n}</b></button>`).join("")}</div>` : none("Everything rated was green.")}
        ${noEval.length ? `<details class="mt-more"><summary>${plural(noEval.length, "GMC cadet")} with no evaluation yet</summary><div data-list>${noEval.map((c) => nb(X, c)).join("")}</div></details>` : ""}</aside></div>
        <p class="mt-cap">* follow-up recommended. Click a name for that cadet's evaluations, or an item for who struggled with it.</p>${f2}`
        : none(evMode === "week" ? "No evaluations dated this week. Switch to Latest to date to see everyone." : "No evaluations yet.") + f2,
    };
  },

  pfra(X) {
    const s = X.s;
    const tests = pfraTests(X);
    if (!tests.length) return { title: "PFRA", body: none("No PFRA tests on file yet.") };
    const P = pfaSummary(X.cad, tests, T("pfa_results"));
    const L = (c) => P.by[c.id].latest;
    const sc = X.cad.filter((c) => L(c) != null);
    const avg = sc.length ? sc.reduce((a, c) => a + L(c), 0) / sc.length : null;
    const below = X.cad.filter((c) => L(c) == null || L(c) < s.pfa_pass).sort(by((c) => (L(c) ?? -1)));
    const top = sc.filter((c) => L(c) >= s.pfa_top);
    const imp = sc.filter((c) => P.by[c.id].delta > 0).sort(by((c) => -P.by[c.id].delta)).slice(0, 6);
    const B = bins(s), cnt = B.map((b) => X.cad.filter((c) => b.has(L(c))).length), mx = Math.max(1, ...cnt);
    return {
      title: "PFRA", sub: `Latest complete score per cadet, through ${fmtDay(X.we)}`,
      body: `<div class="mt-k"><div><b>${avg == null ? "—" : fs(avg)}</b><span>Average latest</span></div><div><b>${sc.length}</b><span>With a score</span></div><div class="${below.length ? "bad" : ""}"><b>${below.length}</b><span>Below ${fs(s.pfa_pass)} or none</span></div><div><b>${top.length}</b><span>${fs(s.pfa_top)} or above</span></div></div>
        <div class="mt-pfw"><div><div class="mt-hist">${B.map((b, i) => `<button type="button" class="mt-bin ${b.cls}" data-bin="${i}" title="${cnt[i]} cadets: ${esc(b.label)}"><b>${cnt[i]}</b><i style="height:${(cnt[i] / mx) * 100}%"></i></button>`).join("")}</div><div class="mt-binl">${B.map((b) => `<span>${esc(b.label)}</span>`).join("")}</div><p class="mt-cap">Click a bar for the cadets in it.</p></div>
        <div><div class="mt-blk"><h3>Below ${fs(s.pfa_pass)} or no score</h3>${below.length ? `<div data-list>${below.map((c) => nb(X, c, L(c) != null ? ` <small>${fs(L(c))}</small>` : ` <small>none</small>`, "r")).join("")}</div>` : none("Nobody.")}</div>
        <div class="mt-blk"><h3>Most improved</h3>${imp.length ? `<div data-list>${imp.map((c) => nb(X, c, ` <small>${signed(P.by[c.id].delta)}</small>`, "g")).join("")}</div>` : none("No improvement on file yet.")}</div></div></div>`,
    };
  },

  debrief(X, D, o) {
    const title = X.nNow != null ? `Ops ${X.nNow} debrief` : "Ops debrief";
    if (o.editing) return { title, sub: "Typing saves for everyone", body: `<p class="mt-cap" style="margin-top:0">One point per line. Start a line with a dash or not; either works.</p><div class="mt-form">${DEBRIEF.map(([k, l]) => `<label class="f">${esc(l)}<textarea data-k="${k}">${esc(D[k] || "")}</textarea></label>`).join("")}</div>` };
    const wk = weekLines(X, ws, X.we, X.opNow);
    const further = DEBRIEF.slice(4).filter(([k]) => lines(D[k]).length);
    return {
      title, sub: `${fmtDay(ws)} to ${fmtDay(X.we)}`,
      body: `<div class="mt-two"><div><div class="mt-blk"><h3>Week's events</h3>${wk.length ? `<ul class="mt-wl">${wk.map((l) => `<li>${l.oe ? `<button type="button" class="linkbtn" data-oe="${l.oe.id}">${esc(l.name)}</button>` : l.ev ? `<button type="button" class="linkbtn" data-event="${l.ev.id}">${esc(l.name)}</button>` : esc(l.name)}</li>`).join("")}</ul>` : none("No events this week.")}</div>
        <div class="mt-blk"><h3>Strengths</h3>${ul(lines(D.strengths), "Nothing typed yet. Use Edit.")}</div></div>
        <div><div class="mt-blk"><h3>Weaknesses</h3>${ul(lines(D.weaknesses), "Nothing typed yet.")}</div><div class="mt-blk"><h3>Lessons learned / action items</h3>${ul(lines(D.lessons), "Nothing typed yet.")}</div></div></div>
        ${lines(D.highlights).length || further.length ? `<div class="mt-two mt-sep"><div class="mt-blk"><h3>Highlights: issues and honorable mentions</h3>${ul(lines(D.highlights))}</div><div>${further.map(([k, l]) => `<div class="mt-blk"><h3>${esc(l)}</h3>${ul(lines(D[k]))}</div>`).join("")}</div></div>` : ""}`,
    };
  },

  aar(X, D, o) { return blocks("aars", "AARs", "After-action reviews for this week's events", D, o, "Add an AAR", "No AARs this week. Use Edit to add one (EX-LLAB, FLX, a trip…)."); },
  other(X, D, o) { return blocks("other", "Other business", "Topics for wing staff", D, o, "Add a topic", "Nothing else this week. Use Edit to add a topic (GMC Takeover, a trip, a policy change…)."); },

  upcoming(X, D, o) {
    const title = X.nNext != null ? `Upcoming week · OPORD ${X.nNext}` : "Upcoming week";
    if (o.editing) return { title, sub: "Typing saves for everyone", body: `<p class="mt-cap" style="margin-top:0">Next week's OPORD or master schedule fills this in. Add anything else coming up, one per line.</p><label class="f">Also coming up<textarea data-k="upcoming">${esc(D.upcoming || "")}</textarea></label>` };
    const lst = weekLines(X, X.nws, X.nwe, X.opNext);
    return {
      title, sub: `${fmtDay(X.nws)} to ${fmtDay(X.nwe)}${X.opNext ? (X.opNext.published ? " · OPORD published" : " · OPORD in draft") : ""}`,
      body: `${lst.length ? `<div class="mt-rows">${lst.map((l) => `<${l.oe ? `button type="button" data-oe="${l.oe.id}"` : "div"} class="mt-row"><span class="d">${esc(fmtDay(l.date))}</span><span class="t">${esc(l.time || "")}</span><b>${esc(l.name)}</b><span>${esc(l.where || "")}</span><span>${esc(l.uod || "")}</span><span class="r">${l.oe && !l.oe.mandatory ? `<span class="tag">voluntary</span>` : ""}</span></${l.oe ? "button" : "div"}>`).join("")}</div>` : none("Nothing on the schedule for next week yet.")}
        ${lines(D.upcoming).length ? `<div class="mt-blk mt-sep"><h3>Also coming up</h3>${ul(lines(D.upcoming))}</div>` : ""}`,
    };
  },

  roadblocks(X, D, o) {
    if (o.editing) return { title: "Roadblocks", sub: "Typing saves for everyone", body: `<p class="mt-cap" style="margin-top:0">One directorate per line. Write the roadblock after a dash, like <b>A3 - need two more PTLs</b>. A directorate with nothing after it shows as clear.</p><label class="f">Roadblocks<textarea data-k="roadblocks" style="min-height:220px">${esc(D.roadblocks || "")}</textarea></label>` };
    const l = lines(D.roadblocks);
    return { title: "Roadblocks", sub: "By directorate", body: l.length ? `<div class="mt-rb">${l.map((x) => { const [k, v] = roadParts(x); return `<div class="${v ? "hot" : ""}"><b>${esc(k || "•")}</b><span>${v ? esc(v) : `<span class="mt-dash">Nothing raised</span>`}</span></div>`; }).join("")}</div>` : none("No directorates listed. Use Edit to add them.") };
  },

  questions(X) {
    const mine = logged.filter((x) => x.ws === ws);
    return {
      title: "Questions?",
      body: `<div class="mt-q"><p class="mt-big">Questions?</p>${mine.length ? `<div class="mt-blk"><h3>Observations logged during this meeting</h3><div data-list>${mine.map((x) => `<p class="mt-lg">${nb(X, x.c)} ${esc(x.body)}</p>`).join("")}</div></div>` : ""}</div>`,
    };
  },
};

function blocks(key, title, sub, D, o, addLabel, empty) {
  const L = D[key];
  if (o.editing) return {
    title, sub: "Typing saves for everyone",
    body: `<div class="mt-form">${L.map((a, i) => `<div class="mt-bk"><label class="f">Title<input type="text" data-blk="${key}:${i}" data-f="title" value="${esc(a.title || "")}" placeholder="${key === "aars" ? "EX-LLAB AAR" : "GMC Takeover"}"></label><label class="f">Points (one per line)<textarea data-blk="${key}:${i}" data-f="body">${esc(a.body || "")}</textarea></label><button type="button" class="btn small danger" data-del="${key}:${i}">Remove</button></div>`).join("")}
      <p><button type="button" class="btn" data-add="${key}">${esc(addLabel)}</button></p></div>`,
  };
  return { title, sub, body: L.length ? `<div class="mt-two">${L.map((a) => `<div class="mt-blk"><h3>${esc(a.title || (key === "aars" ? "AAR" : "Topic"))}</h3>${ul(lines(a.body))}</div>`).join("")}</div>` : none(empty) };
}
