import { sb, S, need, stale, T, cadetsAll, ok, isCadre, canSeeSensitive, cadetById, termOf, defaultDet } from "../lib/data.js";
import { esc, toast, today, fmtDay, by, groupBy, AS_LEVELS, addDays, lastNames } from "../lib/util.js";
import { pageHead, filterBar, applyFilter, wireFilter, asTag, confirmDialog, exportRows, exportButtons, mi } from "../lib/ui.js";
import { RATING, FOLLOW, overallOf, suggestOverall, latestColors } from "../lib/calc.js";
import { icon } from "../lib/icons.js";

let tab = "board";
const st = { q: "", as: "", tier: "", school: "" };
let win = { from: "", to: "", mode: "all" };

export async function render(el, r) {
  await need("cadets", "evaluations", "eval_items");
  if (r.args[0] === "new") return formView(el, null, r.query.get("cadet"));
  if (r.args[0]) { const ev = T("evaluations").find((e) => e.id === r.args[0]); return formView(el, ev); }
  const items = T("eval_items").filter((i) => i.active);
  const draw = () => {
    const cad = applyFilter(cadetsAll().filter((c) => c.status === "active" && canSeeSensitive(c)), st);
    const ids = new Set(cad.map((c) => c.id));
    const evs = T("evaluations").filter((e) => ids.has(e.cadet_id) && (!win.from || e.eval_date >= win.from) && (!win.to || e.eval_date <= win.to));
    const tabs = [["board", "Green / Yellow / Red"], ["heat", "By SOB"], ["list", "Every evaluation"], ["who", "Evaluators"]];
    const WIN = [["all", "All dates"], ["3w", "Last 3 weeks"], ["term", "This semester"], ["custom", "Pick dates"]];
    el.innerHTML = pageHead("LLAB evaluations", "Each cadet's color is their latest evaluation in the dates you pick. Click a name for their profile.",
      `<a class="btn primary" href="#/evals/new">New evaluation</a>`,
      `<p>This replaces the GMC LLAB Performance Evaluation form. Green meets standard, yellow is developing, red does not meet standard. When an evaluator leaves the overall color blank, it's worked out from the ratings (marked "auto").</p><p>Each cadet reads their own evaluations, comments and follow-up included, on My record.</p><p>Google Form responses can be brought in from Import.</p>`) +
      `<div class="toolbar"><span class="seg" role="group" aria-label="View">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span></div>` +
      filterBar(cadetsAll().filter(canSeeSensitive), st, `<select id="win" aria-label="Dates">${WIN.map(([k, l]) => `<option value="${k}"${win.mode === k ? " selected" : ""}>${l}</option>`).join("")}</select>
        ${win.mode === "custom" ? `<input type="date" id="wf" value="${win.from}" aria-label="From"><span class="mut small">to</span><input type="date" id="wt" value="${win.to}" aria-label="To">` : ""}
        <span class="sp"></span>${exportButtons("evals", mi("", "Import Google Form responses", { href: "#/import" }))}`) + `<div id="eb"></div>`;
    wireFilter(el, st, draw);
    el.querySelector("#win").onchange = (e) => {
      const m = e.target.value;
      win = m === "3w" ? { from: addDays(today(), -21), to: "", mode: m } : m === "term" ? { from: termOf(defaultDet(), today()).start || "", to: "", mode: m } : m === "custom" ? { ...win, mode: m } : { from: "", to: "", mode: m };
      draw();
    };
    el.querySelector("#wf")?.addEventListener("change", (e) => { win.from = e.target.value; draw(); });
    el.querySelector("#wt")?.addEventListener("change", (e) => { win.to = e.target.value; draw(); });
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
    const eb = el.querySelector("#eb");
    if (!evs.length) { eb.innerHTML = `<div class="panel empty">No evaluations in this range. Start one with New evaluation, or import the Google Form responses on the <a href="#/import">Import page</a>.</div>`; }
    else if (tab === "heat") eb.innerHTML = heat(evs, items);
    else if (tab === "list") eb.innerHTML = list(evs, items);
    else if (tab === "who") eb.innerHTML = whoTab(evs);
    else eb.innerHTML = board(cad, evs, items);
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => {
      const C = cadetById();
      exportRows("LLAB evaluations", [["Date", "Event", "Cadet", "AS level", "Evaluator", "Overall", "Follow-up", ...items.map((i) => i.code), "Did well", "Focus on", "Comments"],
        ...[...evs].sort(by((e) => e.eval_date)).map((e) => { const c = C[e.cadet_id]; return [e.eval_date, e.event_label || "", c.last_name + ", " + c.first_name, c.as_level || "", e.evaluator_label, (RATING[overallOf(e, items)] || {}).label || "", FOLLOW[e.follow_up], ...items.map((i) => (RATING[e.scores[i.code]] || {}).label || ""), e.did_well || "", e.focus_area || "", Object.entries(e.comments || {}).map(([k, v]) => `${k}: ${v}`).join(" | ")]; })], b.dataset.fmt, "Evaluations");
    }));
  };
  draw();
}

function board(cad, evs, items) {
  const col = latestColors(evs, items);
  // Cadets without a standard AS level get their own panel instead of dropping off the board.
  const lv = groupBy(cad.filter((c) => col[c.id]), (c) => (AS_LEVELS.includes(c.as_level) ? c.as_level : ""));
  const none = cad.filter((c) => !col[c.id]);
  return `<div class="grid3">${[...AS_LEVELS, ""].filter((a) => lv[a]).map((a) => {
    const g = groupBy(lv[a], (c) => col[c.id].color);
    return `<div class="panel"><h2>${a ? a + "s" : "Other cadets"}</h2>${["green", "yellow", "red"].map((k) => g[k] ? `<h3 style="margin-top:10px"><span class="chip ${RATING[k].cls}">${RATING[k].label}</span> ${g[k].length}</h3>${g[k].sort(by((c) => c.last_name)).map((c) => `<a href="#/cadet/${c.id}" style="display:block;padding:2px 0">C/${esc(c.last_name)}${col[c.id].ev.follow_up !== "none" ? ' <span class="tag warn">follow-up</span>' : ""}</a>`).join("")}` : "").join("")}</div>`;
  }).join("")}</div>${none.length ? `<p class="note">No evaluation in this range: ${esc(lastNames(none).join("; "))}.</p>` : ""}`;
}

function heat(evs, items) {
  return `<div class="panel tablewrap"><p class="note">Share of evaluations at each level, not counting "not observed". Use it to see which skills the class as a whole needs more time on.</p><table class="t heat"><thead><tr><th>SOB / trait</th><th class="num">Observed</th>${["green", "yellow", "red"].map((k) => `<th class="num">${RATING[k].label}</th>`).join("")}<th class="num">Not observed</th></tr></thead><tbody>
  ${items.map((i) => {
    const v = evs.map((e) => e.scores[i.code]).filter(Boolean);
    const obs = v.filter((x) => x !== "not_observed");
    const p = (k) => obs.length ? obs.filter((x) => x === k).length / obs.length : 0;
    const cell = (k) => { const x = p(k); return `<td class="h num" style="background:color-mix(in srgb,var(--${k === "green" ? "green" : k === "yellow" ? "yellow" : "red"}) ${Math.round(x * 45)}%,transparent)">${obs.length ? Math.round(x * 100) + "%" : ""}</td>`; };
    return `<tr><td><b>${esc(i.code)}</b> <span class="mut small">${i.kind === "sob" ? esc(i.label) : ""}</span></td><td class="num">${obs.length}</td>${cell("green")}${cell("yellow")}${cell("red")}<td class="num mut">${v.length - obs.length}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

function list(evs, items) {
  const C = cadetById();
  return `<div class="panel tablewrap"><table class="t"><thead><tr><th>Date</th><th>Cadet</th><th>Event</th><th>Evaluator</th><th>Overall</th><th>Follow-up</th><th>Focus on</th></tr></thead><tbody>
  ${[...evs].sort(by((e) => e.eval_date + e.created_at)).reverse().map((e) => { const c = C[e.cadet_id], o = overallOf(e, items); return `<tr data-href="#/evals/${e.id}"><td class="nowrap">${esc(fmtDay(e.eval_date))}</td><td><a href="#/cadet/${c.id}" title="Open C/${esc(c.last_name)}'s profile"><b>C/${esc(c.last_name)}</b></a> ${asTag(c)}</td><td>${esc(e.event_label || "")}</td><td>${esc(e.evaluator_label)}</td><td>${o ? `<span class="chip ${RATING[o].cls}">${RATING[o].label}</span>${e.overall ? "" : ' <span class="mut small">auto</span>'}` : ""}</td><td>${e.follow_up === "none" ? "" : `<span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${e.follow_up}</span>`}</td><td class="small">${esc((e.focus_area || "").slice(0, 120))}</td></tr>`; }).join("")}</tbody></table></div>`;
}

function whoTab(evs) {
  const g = groupBy(evs, (e) => e.evaluator_label);
  return `<div class="panel tablewrap"><table class="t"><thead><tr><th>Evaluator</th><th class="num">Evaluations</th><th class="num">Cadets</th><th>Latest</th></tr></thead><tbody>
  ${Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td class="num">${v.length}</td><td class="num">${new Set(v.map((e) => e.cadet_id)).size}</td><td>${esc(fmtDay(v.map((e) => e.eval_date).sort().pop()))}</td></tr>`).join("")}</tbody></table></div>`;
}

// ------------------------------------------------------------------ form
function formView(el, ev, preCadet) {
  const items = T("eval_items").filter((i) => i.active || (ev && ev.scores[i.code]));
  const pick = ev ? ev.cadet_id : preCadet;
  const cad = cadetsAll().filter((c) => (c.status === "active" || c.id === pick) && canSeeSensitive(c)).sort(by((c) => c.last_name + c.first_name));
  const mine = !ev || ev.evaluator_id === S.me.id || isCadre();
  const v = (k) => esc(ev ? ev[k] || "" : "");
  const rate = (code) => `<span class="stat-row" role="radiogroup" aria-label="${esc(code)}">${Object.entries(RATING).map(([k, r]) => `<label class="check" style="gap:4px;margin-right:6px"><input type="radio" name="s_${esc(code)}" value="${k}"${ev && ev.scores[code] === k ? " checked" : ""}${!ev && k === "not_observed" ? " checked" : ""}><span class="chip ${r.cls}">${r.label}</span></label>`).join("")}</span>`;
  el.innerHTML = `<div class="ph"><div><h1>${ev ? "Evaluation" : "New evaluation"}</h1><p>${ev ? `By ${esc(ev.evaluator_label)}, ${esc(fmtDay(ev.eval_date))}.` : `Evaluator: ${esc(S.me.display_name)}.`} Green meets standard, Yellow is developing, Red does not meet standard. The cadet reads this on their My record page, comments included.</p></div><div class="toolbar" style="margin:0"><span id="profLink"></span><a class="btn" href="#/evals">${icon("back")}Evaluations</a></div></div>
    <form id="evf" class="panel"><div class="form">
      <label class="f">Cadet<select name="cadet_id" required><option value="">Choose a cadet</option>${cad.map((c) => `<option value="${c.id}"${pick === c.id ? " selected" : ""}>${esc(c.last_name)}, ${esc(c.first_name)} (${esc(c.as_level || "")})</option>`).join("")}</select></label>
      <label class="f">Date<input type="date" name="eval_date" required value="${ev ? ev.eval_date : today()}"></label>
      <label class="f">LLAB or training event<input type="text" name="event_label" value="${v("event_label")}" placeholder="LLAB 9"></label>
      <label class="f wide">Primary SOBs for this LLAB<input type="text" name="sob_focus" value="${v("sob_focus")}" placeholder="7.1-7.6, 8.1-8.2"></label>
    </div>
    <h2 style="margin-top:8px">SOBs</h2><table class="t"><tbody>${items.filter((i) => i.kind === "sob").map((i) => `<tr><td style="width:46%"><b>${esc(i.code)}</b> ${esc(i.label)}</td><td>${rate(i.code)}</td></tr>`).join("")}</tbody></table>
    <h2 style="margin-top:20px">Traits</h2><table class="t"><tbody>${items.filter((i) => i.kind === "trait").map((i) => `<tr><td style="width:22%"><b>${esc(i.label)}</b></td><td>${rate(i.code)}<textarea name="c_${esc(i.code)}" placeholder="Comments on ${esc(i.label.toLowerCase())}" style="margin-top:6px;min-height:46px">${esc(ev ? (ev.comments || {})[i.code] || "" : "")}</textarea></td></tr>`).join("")}</tbody></table>
    <div class="form" style="margin-top:18px">
      <label class="f wide">What did this cadet do particularly well?<textarea name="did_well">${v("did_well")}</textarea></label>
      <label class="f wide">One area this cadet should focus on developing<textarea name="focus_area">${v("focus_area")}</textarea></label>
      <label class="f">POC follow-up<select name="follow_up">${Object.entries(FOLLOW).map(([k, l]) => `<option value="${k}"${ev && ev.follow_up === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="f">Overall<select name="overall"><option value="">Work it out from the ratings</option>${["green", "yellow", "red"].map((k) => `<option value="${k}"${ev && ev.overall === k ? " selected" : ""}>${RATING[k].label}</option>`).join("")}</select><span class="mut small" id="sugg"></span></label>
      <label class="f wide">Additional comments<textarea name="additional">${v("additional")}</textarea></label>
    </div>
    ${mine ? `<div class="toolbar"><button class="btn primary" type="submit">${ev ? "Save changes" : "Submit evaluation"}</button>${ev ? `<button class="btn danger" type="button" id="del">Delete</button>` : ""}<a class="btn" href="#/evals">Cancel</a></div>` : `<p class="mut">Only the evaluator or cadre can change this evaluation.</p>`}
    </form>`;
  const f = el.querySelector("#evf");
  const collect = () => {
    const fd = new FormData(f), scores = {}, comments = {};
    items.forEach((i) => { const s = fd.get("s_" + i.code); if (s) scores[i.code] = s; const c = (fd.get("c_" + i.code) || "").trim(); if (c) comments[i.code] = c; });
    const g = (k) => (fd.get(k) || "").trim() || null;
    return { cadet_id: fd.get("cadet_id"), eval_date: fd.get("eval_date"), event_label: g("event_label"), sob_focus: g("sob_focus"), scores, comments, did_well: g("did_well"), focus_area: g("focus_area"), follow_up: fd.get("follow_up") || "none", overall: fd.get("overall") || null, additional: g("additional") };
  };
  const sugg = () => { const s = suggestOverall(collect(), items); el.querySelector("#sugg").textContent = s ? `From the ratings: ${RATING[s].label}` : ""; };
  f.addEventListener("change", sugg); sugg();
  // A link to the cadet's profile: every evaluation, PFRA, attendance and comment in one place.
  const prof = () => { const c = T("cadets").find((x) => x.id === f.cadet_id.value); el.querySelector("#profLink").innerHTML = c ? `<a class="btn" href="#/cadet/${c.id}">C/${esc(c.last_name)}'s profile</a>` : ""; };
  f.cadet_id.addEventListener("change", prof); prof();
  if (!mine) { f.querySelectorAll("input,select,textarea").forEach((i) => (i.disabled = true)); return; }
  f.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });
  const btn = f.querySelector("[type=submit]");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const row = collect();
    if (!row.cadet_id) return toast("Choose a cadet.", "err");
    btn.disabled = true;
    try {
      if (ev) ok(await sb.from("evaluations").update(row).eq("id", ev.id));
      else ok(await sb.from("evaluations").insert({ ...row, evaluator_id: S.me.id, evaluator_label: S.me.display_name }));
      stale("evaluations"); await need("evaluations");
      toast(ev ? "Saved." : "Evaluation submitted.");
      if (ev) location.hash = "#/evals";
      else {
        // A fresh form for the next cadet.
        if (location.hash === "#/evals/new") formView(el, null); else location.hash = "#/evals/new";
        scrollTo(0, 0);
      }
    } catch (x) { toast(x.message, "err"); btn.disabled = false; }
  };
  const del = el.querySelector("#del");
  if (del) del.onclick = async () => { if (await confirmDialog("Delete this evaluation?", "This cannot be undone.")) { try { ok(await sb.from("evaluations").delete().eq("id", ev.id)); stale("evaluations"); location.hash = "#/evals"; } catch (x) { toast(x.message, "err"); } } };
}
