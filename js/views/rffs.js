// RFFs (requests for forces): the author lists each event's staff, what they do and for how long. Everyone
// named accepts their part; then it goes up for approval (the top of the org chart, unless routed otherwise).
import { CONFIG } from "../config.js";
import { sb, S, T, need, stale, ok, isStaff, isCadre, defaultDet, termOf, myCadet } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, parseDay, by, plural, DOW, localDay } from "../lib/util.js";
import { pageHead, confirmDialog } from "../lib/ui.js";
import { opordFor, eventsOf, opordOf } from "../lib/portal.js";
import { taskingsOf, isOpen, isMine, statusPill, dueText, waitingOn, myTurn, TURN_LABEL, meCid, myLabel, orgTree, orgOf, holdsCadet, peopleOptions, picker, routeEditor, rffRoute, act, changed, jobsSetup } from "../lib/jobs.js";
import { rffAssignees, termCode } from "../lib/rff.js";
import { icon } from "../lib/icons.js";

let showAll = false;

export async function render(el, r) {
  await need("org_positions", "det_settings", "taskings");
  if (S.missing.jobs) return jobsSetup(el, "RFFs");
  const [a, b] = r.args;
  if (a === "new" || a === "edit") {
    if (!isStaff()) { location.hash = "#/rff"; return; }
    await need("cadets", "profiles", "opords", "opord_events", "schedule_items", "events");
    if (a === "new") return builder(el, null, r);
    const t = T("taskings").find((x) => x.id === b && x.kind === "rff");
    if (!t) { el.innerHTML = `<div class="panel empty" style="margin-top:30px">That RFF isn't here. <a href="#/rff">All RFFs</a></div>`; return; }
    if (!isMine(t) && !isCadre()) { location.hash = `#/tasking/${t.id}`; return; }
    if (["approved", "cancelled", "in_review"].includes(t.status)) {
      el.innerHTML = `<div class="panel empty" style="margin-top:30px">${t.status === "in_review" ? "It's out for approval, so it can't be changed unless it's sent back." : `It's ${t.status}. Reopen it to make changes.`} <a href="#/tasking/${t.id}">Open the RFF</a></div>`;
      return;
    }
    return builder(el, t, r);
  }
  list(el);
}

// ---------- the list ----------
function list(el) {
  const det = defaultDet();
  const all = taskingsOf(det).filter((t) => t.kind === "rff" && (t.status !== "draft" || isMine(t))).sort(by((t) => (t.rff && t.rff.ws) || localDay(t.created_at))).reverse();
  const shown = showAll ? all : all.filter(isOpen);
  el.innerHTML = pageHead("RFFs", "Requests for forces: who each event needs. Everyone named accepts their part, then it goes up for approval.",
    `<span class="seg" role="group" aria-label="Show"><button data-all="0" aria-pressed="${!showAll}">Open</button><button data-all="1" aria-pressed="${showAll}">All</button></span>${isStaff() ? `<a class="btn primary" href="#/rff/new">New RFF</a>` : ""}`)
    + (shown.length ? `<div class="panel tablewrap"><table class="t"><thead><tr><th>RFF</th><th>Week of</th><th>Where it is</th><th class="num">Accepted</th><th>Waiting on</th><th>By</th></tr></thead><tbody>
      ${shown.map((t) => { const n = t.assignees.length, acc = t.assignees.filter((x) => x.accepted_at).length, tn = myTurn(t); return `<tr data-href="#/tasking/${t.id}">
        <td><a href="#/tasking/${t.id}"><b>${esc(t.title)}</b></a>${tn ? ` <span class="jb-turn">${esc(TURN_LABEL[tn])}</span>` : ""}</td>
        <td class="nowrap">${t.rff && t.rff.ws ? esc(fmtDay(t.rff.ws)) : ""}</td><td class="nowrap">${statusPill(t)} ${dueText(t)}</td>
        <td class="num nowrap">${n ? `${acc} of ${n}` : "&mdash;"}</td><td>${esc(waitingOn(t))}</td><td class="nowrap">${esc(t.from_name || "")}</td></tr>`; }).join("")}
      </tbody></table></div>`
      : `<div class="panel empty">${showAll ? "No RFFs yet." : "No open RFFs."}${isStaff() ? ` <a href="#/rff/new">Write one</a>, or start from someone on the <a href="#/org">org chart</a>.` : ""}</div>`);
  el.querySelectorAll("[data-all]").forEach((b) => (b.onclick = () => { showAll = b.dataset.all === "1"; list(el); }));
}

// ---------- the builder ----------
const dayName = (d) => (d ? `${DOW[parseDay(d).getDay()]} ${fmtDay(d)}` : "");
const blankRow = () => ({ people: [], task: "", dur: "" });

// The events of a week: from its OPORD, else the master schedule, else the attendance events.
function weekEvents(det, ws) {
  const we = addDays(ws, 6), inWeek = (d) => d && d >= ws && d <= we;
  const o = opordFor(det, ws);
  let evs = o ? eventsOf(o).map((e) => ({ name: e.name, time: [dayName(e.event_date), e.time_text].filter(Boolean).join(" · ") })) : [];
  if (!evs.length) evs = T("schedule_items").filter((x) => x.detachment_id === det && inWeek(x.event_date)).sort(by((x) => x.event_date)).map((x) => ({ name: x.name, time: dayName(x.event_date) }));
  if (!evs.length) evs = T("events").filter((e) => e.detachment_id === det && inWeek(e.event_date)).sort(by((e) => e.event_date)).map((e) => ({ name: e.name, time: dayName(e.event_date) }));
  return evs.filter((e) => e.name).map((e) => ({ ...e, rows: [blankRow()] }));
}
function weekNumber(det, ws) {
  const o = opordFor(det, ws);
  if (o) return o.number;
  const op = opordOf(T("schedule_items").filter((x) => x.detachment_id === det && x.event_date >= ws && x.event_date <= addDays(ws, 6)));
  if (op != null) return op;
  const t = termOf(det, ws);
  return t.start ? Math.round((parseDay(ws) - parseDay(weekStart(t.start))) / 6048e5) + 1 : null;
}
const autoTitle = (wn, ws) => (wn ? `RFF for Week ${wn}` : `RFF for the week of ${fmtDay(ws)}`);
function defaultSig(box) {
  const c = myCadet(), label = myLabel();
  const rank = (label.match(/^C\/((?:Lt Col|Col|Maj|Capt|1st Lt|2d Lt|2nd Lt|CMSgt|SMSgt|MSgt|TSgt|SSgt|SrA|A1C|Amn))\b/) || [])[1];
  const name = c ? `${c.first_name} ${c.last_name}`.toUpperCase() : String(S.me.display_name || "").toUpperCase();
  return [`${name}${rank ? `, C/${rank}` : ""}, AFROTC`, box ? box.title : "", CONFIG.UNIT_LINE].filter(Boolean).join("\n");
}
// A person as the picker shows them.
const asOpt = (people) => (p) => (p.cadet_id ? people.find((o) => o.cadet_id === p.cadet_id) || { key: "c:" + p.cadet_id, cadet_id: p.cadet_id, label: p.label } : { key: "t:" + p.label, label: p.label });
const fromOpt = (o) => (o.cadet_id ? { cadet_id: o.cadet_id, label: o.label } : { label: o.label });

function builder(el, t, r) {
  const det = t ? t.detachment_id : defaultDet();
  let savedId = t && t.id;
  const tree = orgTree(orgOf(det)), boxes = tree.flat.filter((n) => holdsCadet(n, meCid()));
  const people = peopleOptions(det);
  const f0 = t ? JSON.parse(JSON.stringify(t.rff || {})) : {};
  let ws = f0.ws || weekStart(r.query.get("week") || addDays(today(), 7));
  let wn = t ? f0.week ?? null : weekNumber(det, ws);
  const st = {
    title: t ? t.title : autoTitle(wn, ws), due: t ? t.due || "" : "", mission: f0.mission || "",
    events: t ? (f0.events || []).map((e) => ({ name: e.name || "", time: e.time || "", rows: (e.rows || []).map((x) => ({ people: x.people || [], task: x.task || "", dur: x.dur || "" })) })) : weekEvents(det, ws),
    sig: t ? f0.sig || "" : defaultSig(boxes[0]), term: t ? f0.term || "" : termCode(termOf(det, ws).name),
  };
  let titleAuto = !t || st.title === autoTitle(wn, ws), dirty = false;
  const add = r.query.get("add");
  if (add) {
    const o = people.find((x) => x.cadet_id === add);
    if (o) {
      if (!st.events.length) st.events.push({ name: "", time: "", rows: [] });
      const e = st.events[0], emptyRow = e.rows.find((x) => !x.people.length && !x.task && !x.dur);
      if (!e.rows.some((x) => x.people.some((p) => p.cadet_id === add))) { if (emptyRow) emptyRow.people = [fromOpt(o)]; else e.rows.push({ people: [fromOpt(o)], task: "", dur: "" }); }
      dirty = true;
    }
  }
  const sent = t && t.status !== "draft";
  el.innerHTML = pageHead(t ? `Edit ${t.title}` : "New RFF", "List each event's staff, what they do and for how long. Everyone you name from the roster is asked to accept their part.", "")
    + `<div class="savebar rb-bar"><span class="st" id="rbst"></span><span style="flex:1"></span><a class="btn" href="${t ? `#/tasking/${t.id}` : "#/rff"}">Cancel</a>
        ${!sent ? `<button class="btn" data-save="draft">Save draft</button><button class="btn primary" data-save="send">Send for acceptance</button>`
          : t.status === "returned" ? `<button class="btn" data-save="draft">Save</button><button class="btn primary" data-save="send">Send again</button>`
          : `<button class="btn primary" data-save="draft">Save changes</button>`}</div>
    ${t && t.status === "assigned" ? `<p class="note">It's out for acceptance. Anyone whose part you change is asked to accept again; everyone else keeps their acceptance.</p>` : ""}
    <div class="rb">
      <div class="rb-main">
        <div class="panel"><div class="form">
          <label class="f">Week of<input type="date" id="rbws" value="${esc(ws)}"></label>
          <label class="f">Title<input type="text" id="rbtitle" maxlength="160" required value="${esc(st.title)}"></label>
          <label class="f">Accept by <span class="mut">(optional)</span><input type="date" id="rbdue" value="${esc(st.due)}"></label>
          <label class="f">Semester<input type="text" id="rbterm" maxlength="20" value="${esc(st.term)}" placeholder="F2026"></label>
          <label class="f wide">1. Mission<textarea id="rbmission" rows="3" maxlength="3000" placeholder="What the week is for, and what the staff below make happen">${esc(st.mission)}</textarea></label>
        </div></div>
        <div class="panel"><h2>2. Task organization</h2>
          <p class="note">One table per event. In <b>Staff</b>, type a name or a position; anything that isn't on the roster (like “All POC”) is kept as written.</p>
          <div id="rbevs"></div>
          <div class="rb-ea"><button type="button" class="btn small" id="rbaddev">${icon("plus")}Add an event</button><button type="button" class="btn small" id="rbfill">Fill events from the week of <span id="rbwk">${esc(fmtDay(ws))}</span></button></div>
        </div>
      </div>
      <aside class="rb-side">
        <div class="panel"><h2>Then approved by</h2><p class="note">Once everyone has accepted, it goes to each of these in turn for a greenlight.</p><div id="rbroute"></div></div>
        <div class="panel"><h2>Named · <span id="rbn">0</span></h2><ul class="tk-ppl" id="rbwho"></ul></div>
        <div class="panel"><h2>Signature block</h2>
          ${!t && boxes.length > 1 ? `<label class="f" style="margin-bottom:10px">Sending as<select id="rbas">${boxes.map((n) => `<option value="${n.id}">${esc(n.title)}</option>`).join("")}</select></label>` : ""}
          <textarea id="rbsig" rows="3" maxlength="300">${esc(st.sig)}</textarea></div>
      </aside>
    </div>`;

  const evBox = el.querySelector("#rbevs"), who = el.querySelector("#rbwho");
  const top = rffRoute(det), rt = routeEditor(el.querySelector("#rbroute"), t ? t.route : top.route, det, top.more, { onChange: () => { dirty = true; } });
  const status = () => {
    const as = rffAssignees({ events: st.events });
    el.querySelector("#rbn").textContent = as.length;
    who.innerHTML = as.length ? as.map((a) => {
      const old = t && t.assignees.find((x) => x.cadet_id === a.cadet_id), keeps = old && old.accepted_at && old.sig === a.sig;
      const tag = !t || t.status === "draft" ? "" : keeps ? `<span class="tag good">Accepted</span>`
        : old && old.accepted_at ? `<span class="tag warn">Will be asked again</span>` : old ? `<span class="tag">Waiting</span>` : `<span class="tag warn">Will be asked</span>`;
      return `<li><b>${esc(a.label)}</b>${tag}</li>`;
    }).join("") : `<li class="mut">No one from the roster yet.</li>`;
    el.querySelector("#rbst").textContent = `${plural(st.events.length, "event")} · ${plural(as.length, "person", "people")} named${dirty ? " · not saved" : ""}`;
  };
  const drawEvents = () => {
    evBox.innerHTML = st.events.length ? st.events.map((e, i) => `<div class="rb-ev" data-e="${i}">
        <div class="rb-eh"><input type="text" data-k="name" value="${esc(e.name)}" placeholder="Event, like LLAB 14" aria-label="Event name" maxlength="120"><input type="text" data-k="time" value="${esc(e.time)}" placeholder="When, like Thu 17 Dec · 0600-0800" aria-label="When" maxlength="80"><button type="button" class="btn small danger" data-rme="${i}" aria-label="Remove this event">Remove</button></div>
        <div class="rb-rows"><div class="rb-hd"><span>Staff</span><span>Task</span><span>Duration needed</span><span></span></div>
          ${e.rows.map((x, j) => `<div class="rb-row" data-r="${j}"><div class="rb-pk" aria-label="Staff"></div><input type="text" data-k="task" value="${esc(x.task)}" placeholder="What they do" aria-label="Task" maxlength="300"><input type="text" data-k="dur" value="${esc(x.dur)}" placeholder="0600-0800" aria-label="Duration needed" maxlength="60"><button type="button" class="btn small" data-rmr="${j}" aria-label="Remove this row">${icon("x")}</button></div>`).join("")}
        </div><button type="button" class="chip-add" data-addr="${i}">${icon("plus")}Add a row</button></div>`).join("")
      : `<p class="mut">No events yet. Add one, or fill them from the week's OPORD or schedule.</p>`;
    evBox.querySelectorAll(".rb-ev").forEach((ev) => {
      const e = st.events[+ev.dataset.e];
      ev.querySelectorAll(".rb-row").forEach((row) => {
        const x = e.rows[+row.dataset.r];
        picker(row.querySelector(".rb-pk"), people, x.people.map(asOpt(people)), { allowText: true, placeholder: "Name or position", onChange: (v) => { x.people = v.map(fromOpt); dirty = true; status(); } });
      });
    });
    status();
  };
  evBox.addEventListener("input", (e) => {
    const k = e.target.dataset.k, ev = e.target.closest("[data-e]");
    if (!k || !ev) return;
    const row = e.target.closest("[data-r]");
    if (row) st.events[+ev.dataset.e].rows[+row.dataset.r][k] = e.target.value; else st.events[+ev.dataset.e][k] = e.target.value;
    dirty = true; status();
  });
  evBox.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rme],[data-rmr],[data-addr]");
    if (!b) return;
    if (b.dataset.rme != null) st.events.splice(+b.dataset.rme, 1);
    else if (b.dataset.addr != null) st.events[+b.dataset.addr].rows.push(blankRow());
    else st.events[+b.closest("[data-e]").dataset.e].rows.splice(+b.dataset.rmr, 1);
    dirty = true; drawEvents();
    if (b.dataset.addr != null) evBox.querySelector(`[data-e="${b.dataset.addr}"] .rb-row:last-child .ppk-in`)?.focus();
  });
  el.querySelector("#rbaddev").onclick = () => { st.events.push({ name: "", time: "", rows: [blankRow()] }); dirty = true; drawEvents(); evBox.querySelector(".rb-ev:last-child [data-k=name]").focus(); };
  el.querySelector("#rbfill").onclick = () => {
    const evs = weekEvents(det, ws);
    if (!evs.length) { toast(`Nothing's on the OPORD or schedule for the week of ${fmtDay(ws)}.`, "err"); return; }
    const have = new Set(st.events.map((e) => e.name.trim().toLowerCase()));
    const fresh = evs.filter((e) => !have.has(e.name.trim().toLowerCase()));
    const blank = st.events.every((e) => e.rows.every((x) => !x.people.length && !x.task && !x.dur));
    st.events = blank ? evs : [...st.events, ...fresh];
    toast(blank ? `${plural(evs.length, "event")} filled in.` : fresh.length ? `${plural(fresh.length, "event")} added.` : "Those events are already here.");
    dirty = true; drawEvents();
  };
  const wsIn = el.querySelector("#rbws"), titleIn = el.querySelector("#rbtitle");
  wsIn.addEventListener("change", () => {
    if (!wsIn.value) return;
    ws = weekStart(wsIn.value); wsIn.value = ws; wn = weekNumber(det, ws);
    el.querySelector("#rbwk").textContent = fmtDay(ws);
    if (titleAuto) titleIn.value = autoTitle(wn, ws);
    el.querySelector("#rbterm").value = termCode(termOf(det, ws).name) || el.querySelector("#rbterm").value;
    if (st.events.every((e) => e.rows.every((x) => !x.people.length && !x.task && !x.dur))) { st.events = weekEvents(det, ws); drawEvents(); }
    dirty = true; status();
  });
  titleIn.addEventListener("input", () => { titleAuto = false; });
  el.querySelectorAll("#rbtitle,#rbdue,#rbterm,#rbmission,#rbsig").forEach((x) => x.addEventListener("input", () => { dirty = true; status(); }));
  el.querySelector("#rbas")?.addEventListener("change", (e) => { const box = tree.nodes.get(e.target.value); const s = el.querySelector("#rbsig"); s.value = defaultSig(box); });
  window.onbeforeunload = () => (dirty ? true : undefined);
  window.addEventListener("hashchange", () => { window.onbeforeunload = null; }, { once: true });

  el.querySelectorAll("[data-save]").forEach((b) => (b.onclick = async () => {
    const send = b.dataset.save === "send";
    const title = titleIn.value.trim();
    if (!title) { toast("Give it a title.", "err"); titleIn.focus(); return; }
    const events = st.events.map((e) => ({ name: e.name.trim(), time: e.time.trim(), rows: e.rows.filter((x) => x.people.length || x.task.trim() || x.dur.trim()).map((x) => ({ people: x.people, task: x.task.trim(), dur: x.dur.trim() })) })).filter((e) => e.name || e.rows.length);
    const rff = { ws, week: wn, term: el.querySelector("#rbterm").value.trim(), opord: (opordFor(det, ws) || {}).number ?? null, mission: el.querySelector("#rbmission").value.trim(), events, sig: el.querySelector("#rbsig").value.trim() };
    const assignees = rffAssignees(rff), route = rt.get();
    if (send && !route.length) { toast("Add who approves it (usually the wing commander) before sending.", "err"); return; }
    if (send && !assignees.length && !(await confirmSend())) return;
    const row = { title, due: el.querySelector("#rbdue").value || null, rff, assignees, route };
    el.querySelectorAll("[data-save]").forEach((x) => (x.disabled = true));
    try {
      // Set once the RFF exists, so trying again after a failure further on updates it, never adds a second.
      if (savedId) ok(await sb.from("taskings").update(row).eq("id", savedId));
      else {
        const box = (el.querySelector("#rbas") && tree.nodes.get(el.querySelector("#rbas").value)) || boxes[0];
        savedId = ok(await sb.from("taskings").insert({ ...row, detachment_id: det, kind: "rff", status: "draft", from_cadet: meCid(), from_name: myLabel(), from_title: box ? box.title : isCadre() ? "Cadre" : "" }).select("id").single()).id;
      }
      stale("taskings", "tasking_log");
      await need("taskings", "tasking_log");
      const id = savedId, now = T("taskings").find((x) => x.id === id);
      // Sending, or an RFF out for acceptance where everyone has now accepted: move it along.
      if (now && (send || (now.status === "assigned" && now.assignees.every((x) => x.accepted_at)))) await act(now, "submit");
      dirty = false; window.onbeforeunload = null;
      changed();
      toast(send ? (assignees.length ? `Sent. ${plural(assignees.length, "person is", "people are")} asked to accept.` : "Sent for approval.") : "Saved.");
      location.hash = `#/tasking/${id}`;
    } catch (x) { toast(x.message, "err"); } finally { el.querySelectorAll("[data-save]").forEach((y) => (y.disabled = false)); }
  }));
  drawEvents();
  if (add) evBox.querySelector(".rb-row [data-k=task]")?.focus();
}

const confirmSend = () => confirmDialog("Send with no one named?", "No one from the roster is named, so no one is asked to accept. It goes straight to approval.", "Send it");
