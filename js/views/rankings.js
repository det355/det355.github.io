import { sb, S, need, stale, T, ok, isCadre, inDet, multiDet, detName, defaultDet, cadetById, settingsFor } from "../lib/data.js";
import { esc, toast, fs, f1, f2, ord, plural, listAnd, by, fmtWhen, AS_LEVELS, debounce, lastNames } from "../lib/util.js";
import { pageHead, nameCell, asTag, editDialog, confirmDialog, exportRows, exportButtons, gcol } from "../lib/ui.js";
import { aggregate, THIRDS, pfaSummary } from "../lib/calc.js";
import { icon } from "../lib/icons.js";

export async function render(el, r) {
  await need("cadets", "ranking_cycles", "ranking_submissions", "profiles");
  const id = r.args[0];
  if (!id) return listView(el);
  const cy = T("ranking_cycles").find((c) => c.id === id);
  if (!cy) { el.innerHTML = `<div class="panel empty">That ranking cycle was not found or you don't have access to it. <a href="#/rankings">All rankings</a></div>`; return; }
  if (r.args[1] === "mine") return editorView(el, cy);
  return boardView(el, cy, r.query.get("tab") || "board");
}

// Cadets this cycle ranks
export function eligible(cy) {
  return T("cadets").filter((c) => c.status === "active" && c.tier === cy.population &&
    (!cy.as_levels || !cy.as_levels.length || cy.as_levels.includes(c.as_level)) &&
    (cy.detachment_id ? c.detachment_id === cy.detachment_id : inDet(c.detachment_id)));
}
const mySub = (cy) => T("ranking_submissions").find((s) => s.cycle_id === cy.id && s.ranker_id === S.me.id);
const cyclesHere = () => T("ranking_cycles").filter((c) => !c.detachment_id || inDet(c.detachment_id));
const who = (cy) => (cy.rankers === "cadre" ? "Cadre rank and see this" : "POC and cadre rank this");
const popLabel = (cy) => (cy.as_levels && cy.as_levels.length ? cy.as_levels.join(", ") : cy.population === "GMC" ? "All GMC" : "All POC");

// ------------------------------------------------------------------ list
function listView(el) {
  const cys = [...cyclesHere()].sort(by((c) => (c.status === "open" ? "0" : "1") + c.created_at)).reverse().sort(by((c) => (c.status === "open" ? 0 : 1)));
  el.innerHTML = pageHead("Rankings", "Build your own order for each cycle; submitted lists are combined into one ranking.",
    isCadre() ? `<button class="btn primary" id="newCy">New ranking cycle</button>` : "",
    "<p>Each POC and cadre member ranks on the site. Submitted lists are combined with the same method as the original rankings board, with a likely-rank range for each cadet. POC rankings are cadre only.</p>") +
    (cys.length ? `<div class="cards">${cys.map((cy) => {
      const subs = T("ranking_submissions").filter((s) => s.cycle_id === cy.id);
      const done = subs.filter((s) => s.status === "submitted").length;
      const m = mySub(cy);
      const mine = m ? (m.status === "submitted" ? `<span class="pill good">You submitted</span>` : `<span class="pill">Your draft is saved</span>`) : cy.status === "open" ? `<span class="pill bad">You haven't started</span>` : "";
      return `<div class="card"><h3>${esc(cy.name)}</h3><p class="mut small" style="margin:0 0 10px">${esc([cy.term, popLabel(cy), multiDet() ? (cy.detachment_id ? detName(cy.detachment_id) : "All detachments") : ""].filter(Boolean).join(" · "))}</p>
        <p class="small" style="margin:0 0 12px">${cy.status === "open" ? "Open" : "Closed"} · ${esc(who(cy))} · ${plural(done, "list")} submitted<br>${mine}</p>
        <div class="toolbar" style="margin:0">${cy.status === "open" ? `<a class="btn small primary" href="#/rankings/${cy.id}/mine">${m ? "Edit my ranking" : "Start my ranking"}</a>` : ""}<a class="btn small" href="#/rankings/${cy.id}">Combined ranking</a>${isCadre() ? `<button class="btn small" data-edit="${cy.id}">Settings</button>` : ""}</div></div>`;
    }).join("")}</div>` : `<div class="panel empty">No ranking cycles yet. ${isCadre() ? "Start one with New ranking cycle." : "Cadre start a cycle when it's time to rank."}</div>`);
  const nb = el.querySelector("#newCy");
  if (nb) nb.onclick = () => cycleDialog(null).then((x) => x && listView(el));
  el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => cycleDialog(T("ranking_cycles").find((c) => c.id === b.dataset.edit)).then((x) => x && listView(el))));
}

async function cycleDialog(cy) {
  const lv = new Set(cy ? cy.as_levels : ["AS200", "AS250"]);
  const body = `<div class="form">
    <label class="f wide">Name<input type="text" name="name" required value="${esc(cy ? cy.name : "")}" placeholder="F2026 GMC ranking"></label>
    <label class="f">Term<input type="text" name="term" value="${esc(cy ? cy.term || "" : "")}" placeholder="Fall 2026"></label>
    <label class="f">Who is ranked<select name="population" id="popSel"><option value="GMC"${!cy || cy.population === "GMC" ? " selected" : ""}>GMC</option><option value="POC"${cy && cy.population === "POC" ? " selected" : ""}>POC (cadre only)</option></select></label>
    <label class="f">Who ranks<select name="rankers" id="rkSel"><option value="staff"${!cy || cy.rankers === "staff" ? " selected" : ""}>POC and cadre</option><option value="cadre"${cy && cy.rankers === "cadre" ? " selected" : ""}>Cadre only</option></select></label>
    <label class="f">Status<select name="status"><option value="open"${!cy || cy.status === "open" ? " selected" : ""}>Open: lists can be changed</option><option value="closed"${cy && cy.status === "closed" ? " selected" : ""}>Closed: lists are locked</option></select></label>
    ${multiDet() ? `<label class="f">Detachment<select name="detachment_id"><option value="">Both / all detachments</option>${S.dets.map((d) => `<option value="${d.id}"${cy && cy.detachment_id === d.id ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select></label>` : ""}
    <div class="wide"><span class="lbl">AS levels (none ticked = everyone in the group)</span>${AS_LEVELS.map((a) => `<label class="check" style="margin-right:12px"><input type="checkbox" name="lv" value="${a}"${lv.has(a) ? " checked" : ""}>${a}</label>`).join("")}</div>
    <label class="check wide"><input type="checkbox" name="show_individual"${!cy || cy.show_individual ? " checked" : ""}> POC can see each person's list and notes. Untick to show POC only the combined ranking, with rankers shown as Ranker 1, Ranker 2...</label>
  </div>${cy ? `<p><button type="button" class="btn small danger" id="delCy">Delete this cycle and every list in it</button></p>` : ""}`;
  let changed = false;
  await editDialog(cy ? "Ranking cycle settings" : "New ranking cycle", body, async (f) => {
    const row = { name: f.name.trim(), term: (f.term || "").trim() || null, population: f.population, rankers: f.population === "POC" ? "cadre" : f.rankers,
      status: f.status, as_levels: [].concat(f.lv || []).filter(Boolean), show_individual: !!f.show_individual,
      detachment_id: multiDet() ? (f.detachment_id ? Number(f.detachment_id) : null) : cy ? cy.detachment_id : defaultDet() };
    if (cy) ok(await sb.from("ranking_cycles").update(row).eq("id", cy.id));
    else ok(await sb.from("ranking_cycles").insert(row));
    changed = true;
  }, {
    wide: true,
    onOpen: (d) => {
      const pop = d.querySelector("#popSel"), rk = d.querySelector("#rkSel");
      const sync = () => { if (pop.value === "POC") { rk.value = "cadre"; rk.disabled = true; } else rk.disabled = false; };
      pop.onchange = sync; sync();
      const del = d.querySelector("#delCy");
      if (del) del.onclick = async () => {
        d.querySelector("[data-cancel]").click();
        if (await confirmDialog(`Delete ${cy.name}?`, "Every list submitted to this cycle is deleted too. This cannot be undone.")) {
          try { ok(await sb.from("ranking_cycles").delete().eq("id", cy.id)); toast("Deleted."); } catch (e) { toast(e.message, "err"); }
          stale("ranking_cycles", "ranking_submissions"); await need("ranking_cycles", "ranking_submissions");
          location.hash = "#/rankings"; window.dispatchEvent(new HashChangeEvent("hashchange"));
        }
      };
    },
  });
  if (changed) { stale("ranking_cycles"); await need("ranking_cycles"); toast("Saved."); }
  return changed;
}

// ------------------------------------------------------------------ my ranking editor
async function editorView(el, cy) {
  const pool = eligible(cy);
  let sub = mySub(cy);
  let order = [], notes = {};
  if (sub) {
    const ents = ok(await sb.from("ranking_entries").select("*").eq("submission_id", sub.id));
    ents.filter((e) => e.position != null).sort((a, b) => a.position - b.position).forEach((e) => order.push(e.cadet_id));
    ents.forEach((e) => { if (e.note) notes[e.cadet_id] = e.note; });
  }
  const C = cadetById();
  order = order.filter((id) => C[id]);
  let q = "", status = "saved", openNote = new Set(Object.keys(notes)), dragId = null;
  const locked = cy.status !== "open";

  // One save at a time: an autosave still on its way and a Submit would otherwise both create the list, or
  // write their entries over each other. Resolves true when saved.
  let saving = Promise.resolve();
  const save = (submit) => (saving = saving.then(() => saveNow(submit)));
  const saveNow = async (submit) => {
    if (locked) return false;
    status = "saving"; paintStatus();
    try {
      const group = S.me.staff_group || (isCadre() ? "Cadre" : S.me.display_name);
      const row = { cycle_id: cy.id, ranker_id: S.me.id, ranker_label: S.me.display_name, group_label: group };
      if (submit === true) { row.status = "submitted"; row.submitted_at = new Date().toISOString(); }
      if (submit === "draft") { row.status = "draft"; row.submitted_at = null; }
      if (!sub) sub = ok(await sb.from("ranking_submissions").insert({ ...row, status: row.status || "draft" }).select().single());
      else sub = ok(await sb.from("ranking_submissions").update(row).eq("id", sub.id).select().single());
      const rows = order.map((cid, i) => ({ submission_id: sub.id, cadet_id: cid, position: i + 1, note: (notes[cid] || "").trim() || null }));
      if (rows.length) ok(await sb.from("ranking_entries").upsert(rows, { onConflict: "submission_id,cadet_id" }));
      let del = sb.from("ranking_entries").delete().eq("submission_id", sub.id);
      if (order.length) del = del.not("cadet_id", "in", `(${order.join(",")})`);
      ok(await del);
      const i = S.t.ranking_submissions.findIndex((s) => s.id === sub.id);
      if (i >= 0) S.t.ranking_submissions[i] = sub; else S.t.ranking_submissions.push(sub);
      status = "saved"; placed.clear();
    } catch (e) { status = "error"; toast(e.message, "err"); }
    paintStatus();
    if (submit) draw();
    return status === "saved";
  };
  const autosave = debounce(() => save(false), 1200);
  const changed = () => { status = "unsaved"; paintStatus(); autosave(); };

  const paintStatus = () => {
    const s = el.querySelector("#saveSt"); if (!s) return;
    s.textContent = locked ? "This cycle is closed. Your list is read only." : { saving: "Saving…", saved: sub ? `Saved ${fmtWhen(sub.updated_at)}` : "Nothing saved yet", unsaved: "Unsaved changes", error: "Not saved. Check your connection and try again." }[status];
  };

  const draw = () => {
    const inList = new Set(order);
    const left = pool.filter((c) => !inList.has(c.id) && (!q || (c.last_name + " " + c.first_name).toLowerCase().includes(q.toLowerCase()))).sort(by((c) => c.last_name + c.first_name));
    const submitted = sub && sub.status === "submitted";
    el.innerHTML = `<div class="ph"><div><p style="margin:0"><a href="#/rankings">Rankings</a> · <a href="#/rankings/${cy.id}">Combined ranking</a></p><h1>My ranking</h1><p>${esc(cy.name)}. Put your best cadet at 1. Leave a cadet out only if you have no basis to rank them. Notes are optional and go with your list. ${cy.show_individual || cy.rankers === "cadre" ? "Others who can see this cycle can read your list and notes." : "POC see only the combined ranking; cadre can see each list."}</p></div></div>
      <div class="savebar"><b>${order.length} of ${pool.length} ranked</b><span class="st" id="saveSt"></span><span style="flex:1"></span>
        ${locked ? "" : submitted ? `<span class="pill good">Submitted ${esc(fmtWhen(sub.submitted_at))}</span><span class="mut small">Changes save into your submitted list.</span><button class="btn small" id="unsub">Take back to draft</button>` : `<button class="btn primary" id="submit" ${order.length < 2 ? "disabled" : ""}>Submit my ranking</button>`}</div>
      <div class="rk-edit">
        <div class="pool"><h3>Not ranked yet (${left.length})</h3><input type="search" id="poolQ" placeholder="Search" value="${esc(q)}" style="width:100%;margin-bottom:8px">
          <ul>${left.map((c) => `<li data-add="${c.id}" tabindex="0" title="Add to the bottom of my list"><span>${nameCell(c)}</span><span>${asTag(c)} ${locked ? "" : '<span class="btn small">Add</span>'}</span></li>`).join("") || '<li class="mut">Everyone is ranked.</li>'}</ul></div>
        <div class="mylist"><h3>My order</h3>${order.length ? `<ol>${order.map((cid, i) => { const c = C[cid]; return `<li draggable="${!locked}" data-id="${cid}">
          <span class="pn" title="Drag to move">${i + 1}</span><span>${nameCell(c)} ${asTag(c)}${notes[cid] && !openNote.has(cid) ? ' <span class="tag">note</span>' : ""}</span>
          ${locked ? "" : `<span class="acts"><button data-up="${cid}" title="Move up" aria-label="Move ${esc(c.last_name)} up">${icon("chevu")}</button><button data-dn="${cid}" title="Move down" aria-label="Move ${esc(c.last_name)} down">${icon("chevd")}</button><button data-to="${cid}" title="Move to a position" aria-label="Move ${esc(c.last_name)} to a position">#</button><button data-nt="${cid}" title="Note" aria-label="Note on ${esc(c.last_name)}">✎</button><button data-rm="${cid}" title="Take off my list" aria-label="Take ${esc(c.last_name)} off my list">${icon("x")}</button></span>`}
          ${openNote.has(cid) ? `<textarea data-note="${cid}" placeholder="Optional note on ${esc(c.last_name)}" ${locked ? "readonly" : ""}>${esc(notes[cid] || "")}</textarea>` : ""}</li>`; }).join("")}</ol>` : `<p class="mut">Click names on the left to add them here, best first. Then drag, or use the arrows, to fine tune.</p>`}</div>
      </div>`;
    paintStatus();
    const pq = el.querySelector("#poolQ");
    pq.oninput = () => { q = pq.value; draw(); const n = el.querySelector("#poolQ"); n.focus(); n.setSelectionRange(q.length, q.length); };
    if (locked) return;
    el.querySelectorAll("[data-add]").forEach((li) => { const f = () => { order.push(li.dataset.add); changed(); draw(); }; li.onclick = f; li.onkeydown = (e) => { if (e.key === "Enter") f(); }; });
    const move = (cid, to) => { const i = order.indexOf(cid); order.splice(i, 1); order.splice(Math.max(0, Math.min(order.length, to)), 0, cid); changed(); draw(); };
    el.querySelectorAll("[data-up]").forEach((b) => (b.onclick = () => { const i = order.indexOf(b.dataset.up); if (i > 0) move(b.dataset.up, i - 1); }));
    el.querySelectorAll("[data-dn]").forEach((b) => (b.onclick = () => { const i = order.indexOf(b.dataset.dn); if (i < order.length - 1) move(b.dataset.dn, i + 1); }));
    el.querySelectorAll("[data-to]").forEach((b) => (b.onclick = () => { const n = parseInt(prompt(`Move ${C[b.dataset.to].last_name} to position (1 to ${order.length}):`), 10); if (n >= 1) move(b.dataset.to, n - 1); }));
    el.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { order = order.filter((x) => x !== b.dataset.rm); changed(); draw(); }));
    el.querySelectorAll("[data-nt]").forEach((b) => (b.onclick = () => { const id = b.dataset.nt; openNote.has(id) ? openNote.delete(id) : openNote.add(id); draw(); const t = el.querySelector(`[data-note="${id}"]`); if (t) t.focus(); }));
    el.querySelectorAll("[data-note]").forEach((t) => (t.oninput = () => { notes[t.dataset.note] = t.value; changed(); }));
    el.querySelectorAll(".mylist li[draggable]").forEach((li) => {
      li.addEventListener("dragstart", (e) => { dragId = li.dataset.id; li.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; });
      li.addEventListener("dragend", () => { li.classList.remove("drag"); dragId = null; });
      li.addEventListener("dragover", (e) => { e.preventDefault(); li.classList.add("over"); });
      li.addEventListener("dragleave", () => li.classList.remove("over"));
      li.addEventListener("drop", (e) => { e.preventDefault(); li.classList.remove("over"); if (dragId && dragId !== li.dataset.id) { const to = order.indexOf(li.dataset.id); order.splice(order.indexOf(dragId), 1); order.splice(to, 0, dragId); changed(); draw(); } });
    });
    const sb2 = el.querySelector("#submit"); if (sb2) sb2.onclick = () => save(true).then((ok1) => ok1 && toast("Ranking submitted. Thank you."));
    const ub = el.querySelector("#unsub"); if (ub) ub.onclick = () => save("draft").then((ok1) => ok1 && toast("Back to draft. It no longer counts until you submit again."));
  };
  draw();
}

// ------------------------------------------------------------------ combined board
const bst = { weight: "ranker", thr: 7 };
async function boardView(el, cy, tab) {
  await need("pfa_tests", "pfa_results", "det_settings");
  const rows = ok(await sb.rpc("cycle_results", { p_cycle: cy.id }));
  const elig = eligible(cy);
  const C = cadetById();
  // The combined ranking (400 re-rankings) is worked out once per weighting, not on every redraw.
  const agg = {};
  const pfa = pfaSummary(elig, T("pfa_tests").filter((t) => inDet(t.detachment_id)), T("pfa_results"));
  const st = settingsFor(cy.detachment_id || defaultDet());
  const draw = () => {
    const R = (agg[bst.weight] ||= aggregate(rows, elig.map((c) => c.id), { weight: bst.weight }));
    const tabs = [["board", "Combined ranking"], ["stats", "Agreement and outliers"], ["lists", "Every list"], ["subs", "Who has submitted"]];
    el.innerHTML = `<div class="ph"><div><p style="margin:0"><a href="#/rankings">Rankings</a></p><h1>${esc(cy.name)}</h1><p>${esc([cy.term, popLabel(cy), who(cy)].filter(Boolean).join(" · "))}. ${R.rankers.length ? `${plural(R.rankers.length, "submitted list")} from ${plural(R.groups.length, "group")}, ${R.N} cadets ranked.` : "No lists submitted yet."}</p></div>
      <div class="toolbar" style="margin:0">${cy.status === "open" ? `<a class="btn primary" href="#/rankings/${cy.id}/mine">${mySub(cy) ? "Edit my ranking" : "Start my ranking"}</a>` : '<span class="pill">Closed</span>'}</div></div>
      <div class="toolbar"><span class="seg" role="group">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span><span class="sp"></span>
        <span class="lbl" style="margin:0">Average</span><span class="seg" role="group" aria-label="Average weighting"><button data-w="ranker" aria-pressed="${bst.weight === "ranker"}">Each ranker equal</button><button data-w="group" aria-pressed="${bst.weight === "group"}">Each group equal</button></span>
        ${tab === "board" ? exportButtons("board") : ""}</div><div id="tb"></div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; history.replaceState(null, "", `#/rankings/${cy.id}?tab=${tab}`); draw(); }));
    el.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { bst.weight = b.dataset.w; draw(); }));
    const tb = el.querySelector("#tb");
    if (tab === "stats") statsTab(tb, R, C, draw);
    else if (tab === "lists") listsTab(tb, R, C);
    else if (tab === "subs") subsTab(tb, cy, R);
    else boardTab(tb, R, C, pfa, st, cy);
  };
  draw();
}

function strip(R, cid, w = 260, h = 22) {
  const m = R.M[cid], pad = 7, cy = h / 2, N = R.N;
  const x = (v) => pad + (N > 1 ? ((v - 1) * (w - 2 * pad)) / (N - 1) : 0);
  const G = R.groups.length;
  let s = `<svg class="strip" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><rect class="s-band" x="${x(m.lo) - 4}" y="${cy - 8}" width="${Math.max(8, x(m.hi) - x(m.lo) + 8)}" height="16" rx="8"/><line class="s-axis" x1="${pad}" x2="${w - pad}" y1="${cy}" y2="${cy}"/>`;
  Object.entries(R.SC[cid]).forEach(([k, v]) => { const g = R.RK[k].group, gi = R.groups.indexOf(g); const off = G > 1 ? (gi - (G - 1) / 2) * Math.min(2.6, (h - 12) / G) : 0; s += `<circle class="s-dot ${gcol(R.groups, g)}" cx="${x(v).toFixed(1)}" cy="${(cy + off).toFixed(1)}" r="2.6"/>`; });
  return s + `<rect class="s-avg" x="${(x(m.avg) - 1.5).toFixed(1)}" y="${cy - 9}" width="3" height="18" rx="1.5"/></svg>`;
}
const rangeTxt = (m) => (m.lo === m.hi ? ord(m.lo) : `${ord(m.lo)} to ${ord(m.hi)}`);

function boardTab(el, R, C, pfa, st, cy) {
  if (!R.N) { el.innerHTML = `<div class="panel empty">The combined ranking appears once someone submits a list.</div>`; return; }
  let h = `<div class="legend">${R.groups.map((g) => `<span class="${gcol(R.groups, g)}"><span class="sw"></span>${esc(g)}</span>`).join("")}<span class="mut">Dots: each placement. Bar: average. Band: likely rank (middle 80% of 400 re-rankings).</span></div>
    <div class="panel tablewrap"><table class="t"><thead><tr><th class="num">#</th><th>Cadet</th><th>AS</th><th>Placements</th><th>Likely rank</th><th class="num">Average</th><th class="num">Spread</th><th class="num">Lists</th><th class="num">PFRA</th></tr></thead><tbody>`;
  R.order.forEach((id, i) => {
    if (i === 0 || R.thirdOf[id] !== R.thirdOf[R.order[i - 1]]) { const n = R.order.filter((x) => R.thirdOf[x] === R.thirdOf[id]).length; h += `<tr class="sep"><td colspan="9"><b>${THIRDS[R.thirdOf[id]]}</b>${plural(n, "cadet")}</td></tr>`; }
    const c = C[id], m = R.M[id], p = pfa.by[id];
    const pf = p && p.latest != null ? `<span class="pill ${p.latest < st.pfa_pass ? "bad" : p.latest >= st.pfa_top ? "top" : ""}">${fs(p.latest)}</span>` : `<span class="mut">none</span>`;
    h += `<tr data-href="#/cadet/${id}" tabindex="0"><td class="rk">${m.rank}</td><td>${nameCell(c)}${R.notes[id] ? ` <span class="tag" title="${R.notes[id].length} notes">${R.notes[id].length} note${R.notes[id].length > 1 ? "s" : ""}</span>` : ""}</td><td>${asTag(c)}</td><td style="width:270px">${strip(R, id)}</td><td class="nowrap">${rangeTxt(m)}</td><td class="num">${f1(m.avg)}</td><td class="num">${R.rankers.length > 1 ? f1(m.sd) : ""}</td><td class="num">${m.n}</td><td class="num">${pf}</td></tr>`;
  });
  h += `</tbody></table></div>`;
  if (R.unranked.length) h += `<p class="note" style="margin-top:12px">Not on any submitted list: ${listAnd(lastNames(R.unranked.map((id) => C[id])).map(esc))}.</p>`;
  el.innerHTML = h;
  const exp = document.querySelectorAll("[data-export=board]");
  exp.forEach((b) => (b.onclick = () => exportRows(cy.name, [
    ["Rank", "Last name", "First name", "AS level", "Third", "Average placement", "Likely rank from", "Likely rank to", "Spread", "Lists", "Latest PFRA", ...R.rankers.map((r) => `${r.name} (${r.group})`)],
    ...R.order.map((id) => { const c = C[id], m = R.M[id], p = pfa.by[id]; return [m.rank, c.last_name, c.first_name, c.as_level || "", THIRDS[R.thirdOf[id]], Math.round(m.avg * 100) / 100, m.lo, m.hi, Math.round(m.sd * 100) / 100, m.n, p && p.latest != null ? p.latest : "", ...R.rankers.map((r) => r.raw[id] == null ? "" : r.raw[id])]; }),
  ], b.dataset.fmt, "Ranking")));
}

function statsTab(el, R, C, redraw) {
  if (R.rankers.length < 2) { el.innerHTML = `<div class="panel empty">Agreement and outliers need at least two submitted lists.</div>`; return; }
  const ids = Object.keys(R.agree).filter((k) => !isNaN(R.agree[k])).sort((a, b) => R.agree[b] - R.agree[a]);
  const W = 640, L = 130, Rt = 50, Tp = 10, rh = 23, H = Tp + ids.length * rh + 30;
  const lo = Math.min(0.5, Math.floor(Math.min(...ids.map((k) => R.agree[k])) * 10) / 10), hi = 1;
  const x = (v) => L + ((v - lo) * (W - L - Rt)) / (hi - lo);
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="How closely each list matches the rest">`;
  for (let v = lo; v <= 1.0001; v += 0.1) svg += `<line class="grid" x1="${x(v)}" x2="${x(v)}" y1="${Tp}" y2="${H - 26}"/><text x="${x(v)}" y="${H - 10}" text-anchor="middle">${f2(v)}</text>`;
  ids.forEach((k, i) => { const r = R.RK[k], v = R.agree[k], cy = Tp + i * rh + rh / 2; svg += `<text class="lab" x="${L - 10}" y="${cy + 4}" text-anchor="end">${esc(r.name)}</text><line class="lol" x1="${x(lo)}" x2="${x(v)}" y1="${cy}" y2="${cy}"/><circle class="pd ${gcol(R.groups, r.group)}" cx="${x(v)}" cy="${cy}" r="6"/><text x="${x(v) + 10}" y="${cy + 4}">${f2(v)}</text>`; });
  svg += `</svg>`;
  const out = R.devs.filter((d) => Math.abs(d.diff) >= bst.thr).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  el.innerHTML = `<div class="grid2"><div class="panel"><h2>Agreement</h2><p class="note">How closely each list's order matches the average of everyone else (Spearman correlation; 1.00 is the same order).</p>${svg}</div>
    <div class="panel"><h2>Outliers</h2><div class="toolbar"><label class="f" style="flex-direction:row;align-items:center;gap:10px">Placements at least <input type="range" id="thr" min="3" max="20" value="${bst.thr}"> <b>${bst.thr}</b> spots from the rest</label></div>
    ${out.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Ranker</th><th>Cadet</th><th class="num">Their #</th><th class="num">Rest avg</th><th>Direction</th></tr></thead><tbody>${out.map((d) => { const r = R.RK[d.rk]; return `<tr data-href="#/cadet/${d.cid}"><td><span class="${gcol(R.groups, r.group)}"><span class="sw"></span></span>${esc(r.name)}</td><td><b>${esc(C[d.cid].last_name)}</b> <span class="mut">wing ${R.M[d.cid].rank}</span></td><td class="num">${fs(d.raw)}</td><td class="num">${f1(d.rest)}</td><td class="${d.diff < 0 ? "pos" : "neg"}">${fs(Math.round(Math.abs(d.diff)))} ${d.diff < 0 ? "higher" : "lower"}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="mut">No placements are ${bst.thr} or more spots from the rest.</p>`}</div></div>`;
  // The number follows the slider as it moves; the table when it's let go.
  const thr = el.querySelector("#thr");
  thr.oninput = () => { thr.nextElementSibling.textContent = thr.value; };
  thr.onchange = () => { bst.thr = +thr.value; redraw(); };
}

function listsTab(el, R, C) {
  if (!R.rankers.length) { el.innerHTML = `<div class="panel empty">No submitted lists yet.</div>`; return; }
  const N = R.N;
  let h = `<p class="note">Each column is one person's list. Darker is higher. Orange outline: ${bst.thr}+ spots from the rest of the lists. nr: not ranked by that person.</p><div class="panel tablewrap"><table class="matrix"><thead><tr><th></th><th></th>${R.rankers.map((r) => `<th class="ev" title="${esc(r.group)}"><span class="${gcol(R.groups, r.group)}"><span class="sw"></span></span>${esc(r.name)}</th>`).join("")}</tr></thead><tbody>`;
  R.order.forEach((id) => {
    h += `<tr><td class="rk" style="font-size:16px">${R.M[id].rank}</td><td class="nm"><a href="#/cadet/${id}">${esc(C[id].last_name)}</a></td>`;
    R.rankers.forEach((r) => {
      if (r.pos[id] == null) { h += `<td class="cell nr">nr</td>`; return; }
      const s = R.SC[id][r.key], a = Math.round(90 - (N > 1 ? ((s - 1) * 84) / (N - 1) : 0)), d = R.DEV[r.key + "|" + id];
      h += `<td class="cell${a >= 52 ? " strong" : ""}${d && Math.abs(d.diff) >= bst.thr ? " out" : ""}" style="--a:${a}" title="${esc(r.name)}: ${ord(Math.round(r.raw[id]))} of ${r.n}${d ? `. Rest average ${f1(d.rest)}` : ""}">${fs(r.raw[id])}</td>`;
    });
    h += `</tr>`;
  });
  h += `</tbody></table></div>`;
  const withNotes = R.order.filter((id) => R.notes[id]);
  if (withNotes.length) h += `<div class="panel" style="margin-top:18px"><h2>Notes on lists</h2>${withNotes.map((id) => `<div style="margin:0 0 12px"><b><a href="#/cadet/${id}">${esc(C[id].last_name)}</a></b>${R.notes[id].map((n) => `<div class="fb ${gcol(R.groups, n.group)}" style="--c:var(--${gcol(R.groups, n.group).replace("c", "g")})"><span class="by">${esc(n.by)}${n.by !== n.group ? ` · ${esc(n.group)}` : ""}${n.draft ? " · draft" : ""}</span><p>${esc(n.text)}</p></div>`).join("")}</div>`).join("")}</div>`;
  el.innerHTML = h;
}

function subsTab(el, cy, R) {
  const subs = T("ranking_submissions").filter((s) => s.cycle_id === cy.id);
  const people = T("profiles").filter((p) => p.active && (cy.rankers === "cadre" ? ["cadre", "admin"].includes(p.role) : ["poc", "cadre", "admin"].includes(p.role)) && (!cy.detachment_id || p.all_detachments || p.detachment_id === cy.detachment_id));
  const bySub = Object.fromEntries(subs.filter((s) => s.ranker_id).map((s) => [s.ranker_id, s]));
  const rows = people.map((p) => ({ p, s: bySub[p.id] })).sort(by((x) => (x.s ? (x.s.status === "submitted" ? 2 : 1) : 0) + (x.p.staff_group || "") + x.p.display_name));
  const missing = rows.filter((x) => !x.s || x.s.status !== "submitted");
  const imported = subs.filter((s) => !s.ranker_id);
  el.innerHTML = `<div class="facts"><div class="fact good"><div class="v">${rows.length - missing.length}</div><div class="l">Submitted</div></div><div class="fact"><div class="v">${rows.filter((x) => x.s && x.s.status === "draft").length}</div><div class="l">Draft saved</div></div><div class="fact bad"><div class="v">${rows.filter((x) => !x.s).length}</div><div class="l">Not started</div></div>${imported.length ? `<div class="fact"><div class="v">${imported.length}</div><div class="l">Imported lists</div></div>` : ""}</div>
    <div class="panel tablewrap"><div class="toolbar"><span class="mut small">Still owe a list: ${missing.length ? esc(missing.map((x) => x.p.display_name).join(", ")) : "nobody"}</span><span class="sp"></span>${missing.length ? `<button class="btn small" id="copyMiss">Copy names</button>` : ""}</div>
    <table class="t"><thead><tr><th>Name</th><th>Group</th><th>Role</th><th>Status</th><th>Updated</th></tr></thead><tbody>
    ${rows.map(({ p, s }) => `<tr><td><b>${esc(p.display_name)}</b> <span class="mut">${esc(p.username)}</span></td><td>${esc(p.staff_group || "")}</td><td>${esc(p.role)}</td><td>${s ? (s.status === "submitted" ? `<span class="pill good">Submitted</span>` : `<span class="pill">Draft</span>`) : `<span class="pill bad">Not started</span>`}</td><td class="mut small">${s ? esc(fmtWhen(s.updated_at)) : ""}</td></tr>`).join("")}
    ${imported.map((s) => `<tr><td><b>${esc(s.ranker_label)}</b> <span class="mut">imported</span></td><td>${esc(s.group_label)}</td><td></td><td><span class="pill ${s.status === "submitted" ? "good" : ""}">${s.status === "submitted" ? "Counted" : "Draft"}</span></td><td class="mut small">${esc(fmtWhen(s.updated_at))}${isCadre() ? ` <button class="btn small danger" data-delsub="${s.id}">Remove</button>` : ""}</td></tr>`).join("")}
    </tbody></table></div>`;
  const cm = el.querySelector("#copyMiss"); if (cm) cm.onclick = () => navigator.clipboard.writeText(missing.map((x) => x.p.display_name).join(", ")).then(() => toast("Copied."));
  el.querySelectorAll("[data-delsub]").forEach((b) => (b.onclick = async () => {
    const s = imported.find((x) => x.id === b.dataset.delsub);
    if (!(await confirmDialog(`Remove ${s.ranker_label}'s imported list?`, "It stops counting toward the combined ranking."))) return;
    try { ok(await sb.from("ranking_submissions").delete().eq("id", s.id)); stale("ranking_submissions"); await need("ranking_submissions"); toast("Removed."); window.dispatchEvent(new HashChangeEvent("hashchange")); } catch (e) { toast(e.message, "err"); }
  }));
}

// For profiles: a cadet's place in each cycle the viewer can see.
// A cycle's results are the same on every cadet's profile, so stepping through cadets reuses them for a minute.
// Saving a list clears them; the key holds the account, so a different sign-in never sees another's results.
const placed = new Map();
export async function placementsFor(cid) {
  await need("ranking_cycles", "cadets");
  const found = await Promise.all(cyclesHere().map((cy) => {
    const elig = eligible(cy);
    if (!elig.some((c) => c.id === cid)) return null;
    const key = [S.me.id, cy.updated_at, ...elig.map((c) => c.id)].join("|");
    let hit = placed.get(cy.id);
    if (!hit || hit.key !== key || Date.now() - hit.at > 60000) {
      // A failed load is not kept, so the next look asks again.
      const R = sb.rpc("cycle_results", { p_cycle: cy.id }).then(({ data, error }) => {
        if (error) { if (placed.get(cy.id)?.R === R) placed.delete(cy.id); throw error; }
        return aggregate(data, elig.map((c) => c.id), { boot: 200 });
      });
      hit = { key, at: Date.now(), R };
      placed.set(cy.id, hit);
    }
    return hit.R.then((R) => R && { cy, R });
  }));
  return found.filter(Boolean);
}
export { strip, rangeTxt };
