// Inspections: score a line of cadets fast. Pick the event once. For each cadet everything starts
// correct: tap only the discrepancies, mark a knowledge question they missed, then Save and next.
// The list on the left is the roster (in flight order), minus anyone marked absent at the event.
import { sb, S, need, stale, T, ok, isCadre, canSeeSensitive, cadetsActive, defaultDet, settingsFor, termOf, unitsFor } from "../lib/data.js";
import { esc, toast, today, addDays, fmtDay, fs, plural, by, AS_LEVELS } from "../lib/util.js";
import { pageHead, exportRows, exportButtons, confirmDialog } from "../lib/ui.js";
import { UNIFORMS, UNIFORM_KEYS, itemsOf, perItem, scoreOf, uniformFromText, resultPill, uniformName, marksText, DA_POINTS, Q_POINTS, QUESTIONS } from "../lib/inspect.js";
import { discDialog } from "./discipline.js";

// Kept between visits so a POC can step away and come back to the same line.
const st = { ev: null, date: null, who: "", flt: "", as: "", q: "", view: "event" };
let cur = null;  // the scoresheet on screen: { cadetId, uniform, marks: Set, wrong: [bool, bool], comments, editId }
let last = null; // the inspection just saved, for Undo and Log discipline

const ABSENT = new Set(["excused", "unexcused", "pending"]);
const canEdit = (i) => isCadre() || i.inspector_id === S.me.id;
const cname = (c) => `C/${c.last_name}`;

// Today's event (an LLAB first), else the latest LLAB in the past week, else the latest event in it.
function pickEvent(evs, now) {
  const on = evs.filter((e) => e.event_date === now);
  if (on.length) return (on.find((e) => e.kind === "LLAB") || on[0]).id;
  const wk = evs.filter((e) => e.event_date < now && e.event_date >= addDays(now, -7));
  const l = wk.find((e) => e.kind === "LLAB") || wk[0];
  return l ? l.id : "";
}

// The uniform a cadet most likely wore: the event's uniform of the day, except that a new cadet who
// has been in comparative dress stays in it; with no uniform of the day, whatever they wore last.
function guessUniform(c, uod) {
  const mine = T("inspections").filter((i) => i.cadet_id === c.id).sort(by((i) => i.inspection_date + i.created_at));
  const lastU = mine.length ? mine[mine.length - 1].uniform : null;
  const u = uniformFromText(uod);
  if (u === "comparative") return u;
  if (lastU === "comparative" && c.as_level === "AS100") return "comparative";
  return u || lastU || (c.as_level === "AS100" ? "comparative" : "ocp");
}

export async function render(el, r) {
  await need("cadets", "events", "attendance", "inspections", "det_settings", "opord_events");
  const det = defaultDet(), s = settingsFor(det), now = today();
  const evs = T("events").filter((e) => e.detachment_id === det && e.event_date >= addDays(now, -42) && e.event_date <= addDays(now, 7))
    .sort((a, b) => b.event_date.localeCompare(a.event_date) || (a.kind === "LLAB" ? -1 : b.kind === "LLAB" ? 1 : a.name.localeCompare(b.name)));
  if (st.ev == null || (st.ev && !evs.some((e) => e.id === st.ev))) st.ev = pickEvent(evs, now);
  if (!st.who) st.who = S.me.display_name;

  const ctx = () => {
    const ev = st.ev ? T("events").find((e) => e.id === st.ev) : null;
    if (ev) st.date = ev.event_date; else if (!st.date) st.date = now;
    const oe = ev ? T("opord_events").find((o) => o.event_id === ev.id) : null;
    return { ev, uod: oe ? oe.uod : "" };
  };
  let X = ctx();
  const fresh = (id, keep) => { const c = T("cadets").find((x) => x.id === id); return { cadetId: id, uniform: keep || guessUniform(c, X.uod), marks: new Set(), wrong: [false, false], comments: "", editId: null }; };
  const load = (i) => ({ cadetId: i.cadet_id, uniform: i.uniform, marks: new Set(i.marks || []), wrong: [i.missed >= 1, i.missed >= 2], comments: i.comments || "", editId: i.id });

  // From the roster or a profile: #/inspections?cadet=<id>
  const want = r.query.get("cadet");
  if (want && T("cadets").some((c) => c.id === want)) { cur = fresh(want); history.replaceState(null, "", "#/inspections"); }

  const help = `<p><b>Set up once:</b> pick the event (it defaults to today's LLAB) and check the inspector name. The list is the roster in flight order; tap a cadet to score them. Anyone marked absent at the event is set aside, and cadets drop to <b>Done</b> as you save them.</p>
    <p><b>Each cadet:</b> every item starts correct. Tap only what's wrong (tap again to undo), tap <b>Wrong</b> for a knowledge question they missed, then <b>Save and next</b> (or press Enter). The uniform is picked for you from the uniform of the day and what the cadet wore last; change it if it's wrong.</p>
    <p><b>Scoring:</b> appearance is ${DA_POINTS} points split evenly across the uniform's items (${UNIFORM_KEYS.map((u) => `${UNIFORMS[u].label} ${fs(perItem(u))} each`).join(", ")}). Each of the ${QUESTIONS} knowledge questions is ${Q_POINTS} points. Both questions wrong, or a total under ${fs(s.insp_pass)}, is a fail. Admins set the pass mark on Admin &rsaquo; Settings.</p>
    <p>Results show on the cadet's profile, on their My record page, in the staff meeting and on the Overview. You can fix or delete your own; cadre can fix anyone's.</p>`;

  el.innerHTML = `<div class="insp-page">` + pageHead("Inspections", "Score uniform inspections at the line. Tap only what's wrong.", exportButtons("insp"), help) +
    (S.missing.inspections ? `<div class="panel section"><p class="note" style="margin:0">The inspections update hasn't been run on the database yet. An admin runs <b>supabase/migrations/20261210000000_inspections.sql</b> in the Supabase SQL Editor; then this page saves.</p></div>` : "") +
    `<div class="toolbar insp-set">
      <label class="f">Event<select id="ev"><option value="">No event (just the date)</option>${evs.map((e) => `<option value="${e.id}"${e.id === st.ev ? " selected" : ""}>${esc(e.name)} · ${esc(fmtDay(e.event_date))}</option>`).join("")}</select></label>
      <label class="f">Date<input type="date" id="dt" value="${st.date || now}"></label>
      <label class="f">Inspector<input type="text" id="who" value="${esc(st.who)}" maxlength="60"></label>
    </div>
    <div id="last"></div>
    <div class="insp"><aside class="panel insp-q" id="queue"></aside><section class="panel insp-card" id="card" tabindex="-1"></section></div>
    <section class="panel section" id="log"></section></div>`;

  // Handlers go on this page's own wrapper, so they leave with it when you open another page.
  const root = el.querySelector(".insp-page");
  const $ = (sel) => root.querySelector(sel);
  const here = (i) => (X.ev ? i.event_id === X.ev.id : !i.event_id && i.inspection_date === st.date);

  const lists = () => {
    const at = T("inspections").filter(here), done = {};
    at.forEach((i) => (done[i.cadet_id] = i));
    const absent = new Set(X.ev ? T("attendance").filter((a) => a.event_id === X.ev.id && ABSENT.has(a.status)).map((a) => a.cadet_id) : []);
    const q = st.q.trim().toLowerCase();
    const pool = cadetsActive().filter((c) => canSeeSensitive(c) && (!st.flt || (c.flight || "") === st.flt) && (!st.as || c.as_level === st.as) && (!q || (c.last_name + " " + c.first_name).toLowerCase().includes(q)))
      .sort(by((c) => (c.flight || "~") + "|" + c.last_name + "|" + c.first_name));
    return { done, todo: pool.filter((c) => !done[c.id] && !absent.has(c.id)), away: pool.filter((c) => !done[c.id] && absent.has(c.id)), fin: pool.filter((c) => done[c.id]) };
  };

  const drawQueue = () => {
    const L = lists();
    const flights = unitsFor(det).flights, levels = AS_LEVELS.filter((a) => cadetsActive().some((c) => c.as_level === a && canSeeSensitive(c)));
    const item = (c, extra = "") => `<button type="button" class="insp-qi${cur && cur.cadetId === c.id ? " on" : ""}" data-pick="${c.id}"><b>${esc(cname(c))}</b><span>${esc([c.as_level, c.flight].filter(Boolean).join(" · "))}</span>${extra}</button>`;
    $("#queue").innerHTML = `<div class="insp-qf"><input type="search" id="qq" placeholder="Find a cadet" value="${esc(st.q)}" aria-label="Find a cadet">
        ${flights.length ? `<select id="qf" aria-label="Flight"><option value="">All flights</option>${flights.map((f) => `<option${st.flt === f ? " selected" : ""}>${esc(f)}</option>`).join("")}</select>` : ""}
        <select id="qa" aria-label="AS level"><option value="">All AS</option>${levels.map((a) => `<option${st.as === a ? " selected" : ""}>${a}</option>`).join("")}</select></div>
      <h3>To inspect <span>${L.todo.length}</span></h3><div class="insp-ql">${L.todo.map((c) => item(c)).join("") || `<p class="mut small">${L.fin.length ? "Everyone here is done." : "Nobody matches."}</p>`}</div>
      ${L.away.length ? `<details class="insp-qd"><summary>Marked absent <span>${L.away.length}</span></summary><div class="insp-ql">${L.away.map((c) => item(c, `<i class="tag">absent</i>`)).join("")}</div></details>` : ""}
      ${L.fin.length ? `<h3>Done <span>${L.fin.length}</span></h3><div class="insp-ql">${L.fin.map((c) => item(c, resultPill(L.done[c.id]))).join("")}</div>` : ""}`;
  };

  const result = () => scoreOf(cur.uniform, [...cur.marks], cur.wrong.filter(Boolean).length, s.insp_pass);
  const barHtml = () => {
    const x = result(), editing = !!cur.editId;
    const mine = editing ? T("inspections").find((i) => i.id === cur.editId) : null, ro = mine && !canEdit(mine);
    return `<div class="insp-sc ${x.passed ? "ok" : "bad"}"><b>${fs(x.score)}</b><span>${x.passed ? "Pass" : "Fail"}</span></div>
      <div class="insp-bd">Appearance <b>${fs(x.da)}</b> of ${DA_POINTS}${x.bad ? ` (${plural(x.bad, "discrepancy", "discrepancies")})` : ""}<br>Knowledge <b>${x.kn}</b> of ${Q_POINTS * QUESTIONS}${x.why ? `<br><b class="neg">${esc(x.why)}</b>` : ""}</div>
      <span class="sp"></span>
      ${ro ? `<span class="mut small">Scored by ${esc(mine.inspector_label)}. Only they or cadre can change it.</span>` : editing
        ? `<button type="button" class="btn danger" id="del">Delete</button><button type="button" class="btn" id="cancel">Cancel</button><button type="button" class="btn primary" id="save">Save changes</button>`
        : `<button type="button" class="btn" id="skip">Skip</button><button type="button" class="btn primary" id="save">Save and next</button>`}`;
  };

  const drawCard = () => {
    const box = $("#card");
    // Nobody picked: no scoresheet, and the list spreads across the page.
    const idle = !cur || !T("cadets").some((c) => c.id === cur.cadetId);
    $(".insp").classList.toggle("idle", idle);
    box.hidden = idle;
    if (idle) { box.innerHTML = ""; return; }
    const c = T("cadets").find((x) => x.id === cur.cadetId), U = UNIFORMS[cur.uniform];
    const hist = T("inspections").filter((i) => i.cadet_id === c.id && i.id !== cur.editId).sort(by((i) => i.inspection_date + i.created_at)).reverse().slice(0, 4);
    box.innerHTML = `<header class="insp-h"><div><h2>${esc(c.last_name)}${c.first_name ? `<span>, ${esc(c.first_name)}</span>` : ""}</h2>
        <p class="mut small">${esc([cur.editId ? "Editing" : "Inspecting", X.ev && X.ev.name, fmtDay(st.date)].filter(Boolean).join(" · "))}</p>
        <p class="mut small">${esc([c.as_level, c.flight && c.flight + " Flight", c.school].filter(Boolean).join(" · "))} · <a href="#/cadet/${c.id}">Profile</a></p></div>
        ${hist.length ? `<div class="insp-hist"><span>Before</span>${hist.map((i) => `<span title="${esc(fmtDay(i.inspection_date) + " · " + (i.event_label || "") + " · " + uniformName(i.uniform) + ": " + marksText(i))}">${resultPill(i)}<small>${esc(i.event_label || fmtDay(i.inspection_date))}</small></span>`).join("")}</div>` : ""}</header>
      <div class="seg insp-u" role="group" aria-label="Uniform">${UNIFORM_KEYS.map((u) => `<button type="button" data-uni="${u}" aria-pressed="${u === cur.uniform}">${esc(UNIFORMS[u].label)}</button>`).join("")}</div>
      <p class="mut small insp-tip">Tap what's wrong. ${itemsOf(cur.uniform).length} items, ${fs(perItem(cur.uniform))} points each.</p>
      <div class="insp-gs">${U.groups.map(([g, l]) => `<div class="insp-g"><h4>${esc(g)}</h4>${l.map((i) => { const k = `${g}: ${i}`; return `<button type="button" class="insp-i" data-mark="${esc(k)}" aria-pressed="${cur.marks.has(k)}">${esc(i)}</button>`; }).join("")}</div>`).join("")}</div>
      <div class="insp-kq"><h4>Knowledge</h4>${cur.wrong.map((w, n) => `<div class="insp-k"><span>Question ${n + 1}</span><span class="seg" role="group" aria-label="Question ${n + 1}"><button type="button" data-q="${n}:0" aria-pressed="${!w}">Right</button><button type="button" data-q="${n}:1" aria-pressed="${w}" class="wr">Wrong</button></span></div>`).join("")}</div>
      <label class="f insp-cm">Comments <span class="mut">(optional)</span><input type="text" id="cm" value="${esc(cur.comments)}" maxlength="300" placeholder="Gig line off, missed rank insignia…"></label>
      <div class="insp-bar" id="bar">${barHtml()}</div>`;
  };

  const drawLast = () => {
    const i = last && T("inspections").find((x) => x.id === last.id);
    const c = i && T("cadets").find((x) => x.id === i.cadet_id);
    $("#last").innerHTML = i && c ? `<div class="insp-last${i.passed ? "" : " bad"}"><span>Saved <b>${esc(cname(c))}</b> ${resultPill(i)} ${esc(uniformName(i.uniform))}</span><span class="sp"></span>${i.passed ? "" : `<button type="button" class="btn small" id="lastDisc">Log discipline</button>`}<button type="button" class="btn small" id="undo">Undo</button></div>` : "";
  };

  const drawLog = () => {
    const termStart = termOf(det, st.date || now).start || "";
    const C = Object.fromEntries(T("cadets").map((c) => [c.id, c]));
    const list = T("inspections").filter((i) => C[i.cadet_id] && C[i.cadet_id].detachment_id === det && (st.view === "event" ? here(i) : i.inspection_date >= termStart))
      .sort((a, b) => (b.inspection_date + b.created_at).localeCompare(a.inspection_date + a.created_at));
    const fails = list.filter((i) => !i.passed).length, avg = list.length ? list.reduce((a, i) => a + +i.score, 0) / list.length : null;
    $("#log").innerHTML = `<div class="insp-lh"><h2>Results</h2><span class="seg" role="group" aria-label="Show">${[["event", X.ev ? X.ev.name : fmtDay(st.date)], ["term", termOf(det, st.date || now).name]].map(([k, l]) => `<button type="button" data-view="${k}" aria-pressed="${st.view === k}">${esc(l)}</button>`).join("")}</span>
        <span class="mut small">${plural(list.length, "inspection")}${list.length ? ` · ${fails} failed · average ${fs(avg)}` : ""}</span></div>
      ${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Date</th><th>Cadet</th><th>Uniform</th><th>Score</th><th>Discrepancies</th><th>Inspector</th><th></th></tr></thead><tbody>
        ${list.map((i) => { const c = C[i.cadet_id]; return `<tr${i.passed ? "" : ' class="insp-fail"'}><td class="nowrap">${esc(fmtDay(i.inspection_date))}<div class="mut small">${esc(i.event_label || "")}</div></td><td><a href="#/cadet/${c.id}"><b>${esc(cname(c))}</b></a> <span class="mut small">${esc(c.as_level || "")}</span></td><td>${esc(UNIFORMS[i.uniform] ? UNIFORMS[i.uniform].short : i.uniform)}</td><td>${resultPill(i)}</td>
          <td class="small">${esc(marksText(i))}${i.comments ? `<div class="mut">${esc(i.comments)}</div>` : ""}</td><td class="small">${esc(i.inspector_label)}</td><td class="num">${canEdit(i) ? `<button type="button" class="btn small" data-edit="${i.id}">Edit</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="mut" style="margin:0">Nothing scored ${st.view === "event" ? "here" : "this semester"} yet.</p>`}`;
    return list;
  };

  const drawAll = () => { drawQueue(); drawCard(); drawLast(); drawLog(); };
  const pick = (id) => {
    const i = T("inspections").filter(here).filter((x) => x.cadet_id === id).sort(by((x) => x.created_at)).pop();
    cur = i ? load(i) : fresh(id);
    drawQueue(); drawCard();
    if (window.matchMedia("(max-width:860px)").matches) $("#card").scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const nextAfter = (id) => {
    const L = lists(), i = L.todo.findIndex((c) => c.id === id);
    return (i >= 0 ? L.todo[i + 1] : null) || L.todo.find((c) => c.id !== id) || null;
  };

  const save = async (advance) => {
    if (!cur) return;
    const btn = $("#save"); if (btn) btn.disabled = true;
    const x = result(), c = T("cadets").find((y) => y.id === cur.cadetId);
    const score = { uniform: cur.uniform, marks: itemsOf(cur.uniform).filter((k) => cur.marks.has(k)), missed: cur.wrong.filter(Boolean).length, score: x.score, passed: x.passed, comments: ($("#cm").value || "").trim() || null };
    // The next cadet in line, worked out while this one is still in it.
    const nx = advance ? nextAfter(c.id) : null;
    try {
      let saved;
      // A fix changes the scoring only: the inspection keeps its own event, date and inspector.
      if (cur.editId) saved = ok(await sb.from("inspections").update(score).eq("id", cur.editId).select().single());
      else saved = ok(await sb.from("inspections").insert({ ...score, cadet_id: c.id, inspection_date: st.date || now, event_id: X.ev ? X.ev.id : null, event_label: X.ev ? X.ev.name : null, inspector_label: (st.who || "").trim() || S.me.display_name }).select().single());
      stale("inspections"); await need("inspections");
      last = cur.editId ? null : saved;
      toast(`${cname(c)}: ${x.passed ? "Pass" : "Fail"} ${fs(x.score)}`);
      cur = nx ? fresh(nx.id) : null;
      drawAll();
      // Focus the scoresheet itself, so Enter saves the next cadet instead of pressing its first item.
      if (nx) $("#card").focus({ preventScroll: true });
    } catch (e) { toast(e.message, "err"); if (btn) btn.disabled = false; }
  };

  // ---- one click handler for the page
  root.onclick = async (e) => {
    const t = e.target.closest("button,[data-pick]"); if (!t || !root.contains(t)) return;
    if (t.dataset.pick) return pick(t.dataset.pick);
    if (t.dataset.mark) { const k = t.dataset.mark; cur.marks.has(k) ? cur.marks.delete(k) : cur.marks.add(k); t.setAttribute("aria-pressed", cur.marks.has(k)); $("#bar").innerHTML = barHtml(); return; }
    if (t.dataset.q) { const [n, v] = t.dataset.q.split(":").map(Number); cur.wrong[n] = !!v; t.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === t)); $("#bar").innerHTML = barHtml(); return; }
    if (t.dataset.uni) { cur.comments = $("#cm").value; cur.uniform = t.dataset.uni; const keep = new Set(itemsOf(cur.uniform)); cur.marks = new Set([...cur.marks].filter((m) => keep.has(m))); drawCard(); return; }
    if (t.dataset.view) { st.view = t.dataset.view; drawLog(); return; }
    if (t.dataset.edit) { const i = T("inspections").find((x) => x.id === t.dataset.edit); if (i) { cur = load(i); drawQueue(); drawCard(); $("#card").scrollIntoView({ block: "start", behavior: "smooth" }); } return; }
    if (t.dataset.export) {
      const C = Object.fromEntries(T("cadets").map((c) => [c.id, c]));
      const list = drawLog();
      exportRows(`Inspections ${st.view === "event" ? (X.ev ? X.ev.name : st.date) : termOf(det, st.date || now).name}`, [["Date", "Event", "Last name", "First name", "AS", "Uniform", "Score", "Result", "Discrepancies", "Knowledge wrong", "Comments", "Inspector"],
        ...list.map((i) => [i.inspection_date, i.event_label || "", C[i.cadet_id].last_name, C[i.cadet_id].first_name, C[i.cadet_id].as_level || "", uniformName(i.uniform), +i.score, i.passed ? "Pass" : "Fail", (i.marks || []).join("; "), i.missed, i.comments || "", i.inspector_label])], t.dataset.fmt, "Inspections");
      return;
    }
    switch (t.id) {
      case "save": return save(!cur.editId);
      case "skip": { const nx = nextAfter(cur.cadetId); cur = nx ? fresh(nx.id) : null; drawQueue(); drawCard(); return; }
      case "cancel": cur = null; drawQueue(); drawCard(); return;
      case "del": {
        const i = T("inspections").find((x) => x.id === cur.editId);
        if (!i || !(await confirmDialog("Delete this inspection?", `${esc(cname(T("cadets").find((c) => c.id === i.cadet_id)))}, ${esc(fmtDay(i.inspection_date))}. This cannot be undone.`))) return;
        try { ok(await sb.from("inspections").delete().eq("id", i.id)); stale("inspections"); await need("inspections"); cur = null; toast("Deleted."); drawAll(); } catch (err) { toast(err.message, "err"); }
        return;
      }
      case "undo": {
        const i = last && T("inspections").find((x) => x.id === last.id); if (!i) return;
        try { ok(await sb.from("inspections").delete().eq("id", i.id)); stale("inspections"); await need("inspections"); last = null; cur = { ...load(i), editId: null }; toast("Undone. Fix it and save again."); drawAll(); } catch (err) { toast(err.message, "err"); }
        return;
      }
      case "lastDisc": {
        const i = last && T("inspections").find((x) => x.id === last.id); if (!i) return;
        const why = i.missed >= QUESTIONS ? "both knowledge questions wrong" : `score ${fs(+i.score)}`;
        if (await discDialog(null, i.cadet_id, { incident_date: i.inspection_date, reason: `Failed ${uniformName(i.uniform)} inspection${i.event_label ? ` at ${i.event_label}` : ""} (${why})` })) { last = null; drawLast(); }
        return;
      }
    }
  };
  root.oninput = (e) => {
    if (e.target.id === "qq") { st.q = e.target.value; drawQueue(); const q = $("#qq"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    else if (e.target.id === "who") st.who = e.target.value;
    else if (e.target.id === "cm" && cur) cur.comments = e.target.value;
  };
  root.onchange = (e) => {
    const id = e.target.id;
    if (id === "ev") { st.ev = e.target.value; X = ctx(); $("#dt").value = st.date; if (cur && !cur.editId) cur = fresh(cur.cadetId); drawAll(); }
    else if (id === "dt") { if (!e.target.value) return; st.date = e.target.value; if (X.ev && X.ev.event_date !== st.date) { st.ev = ""; $("#ev").value = ""; } X = ctx(); drawAll(); }
    else if (id === "qf") { st.flt = e.target.value; drawQueue(); }
    else if (id === "qa") { st.as = e.target.value; drawQueue(); }
  };
  // Enter saves and moves on, unless typing somewhere else than the comment box.
  const keys = (e) => {
    if (!root.isConnected) { document.removeEventListener("keydown", keys); return; }
    if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]") || !cur) return;
    const t = e.target;
    if (t.closest && t.closest("textarea,select,input:not(#cm)")) return;
    if (t.closest && t.closest("button") && t.id !== "save") return; // Enter on a focused toggle keeps toggling it
    e.preventDefault();
    const b = $("#save"); if (b && !b.disabled) b.click();
  };
  document.removeEventListener("keydown", window.__inspKeys || (() => {}));
  window.__inspKeys = keys; document.addEventListener("keydown", keys);

  drawAll();
}
