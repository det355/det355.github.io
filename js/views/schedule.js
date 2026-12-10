// The semester view of the Calendar (the master schedule): every event by OPORD week. Everyone sees it read-only;
// staff flip on Edit to type straight into it.
import { sb, S, need, stale, T, ok, defaultDet, multiDet, detName, isAdmin, isStaff, termsFor, termOf, sameTerm } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, parseDay, plural } from "../lib/util.js";
import { pageHead, confirmDialog, editDialog, exportRows, readWorkbook, menu, mi } from "../lib/ui.js";
import { parseSchedule } from "../lib/schedparse.js";
import { CONFIG } from "../config.js";
import { newSemester } from "./admin.js";
import { icon } from "../lib/icons.js";
import { opordFor } from "../lib/portal.js";

let termRef = null; // a date inside the semester on screen (null = the current one)
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export async function render(el, opts = {}) {
  await need("schedule_items", "events", "det_settings", "opords");
  const H = opts.head || ((sub, right, help) => pageHead("Master schedule", sub, right, help));
  if (S.missing.schedule_items) return setupView(el);
  const det = defaultDet();
  let reorder = false;

  const curStart = () => termOf(det, today()).start;
  const viewing = () => termOf(det, termRef || today());
  const items = () => {
    const all = T("schedule_items").filter((x) => x.detachment_id === det);
    const isCur = viewing().start === curStart();
    // Undated lines show with the current semester until they get a date.
    return [...sameTerm(all.filter((x) => x.event_date), termRef || today()), ...(isCur ? all.filter((x) => !x.event_date) : [])];
  };
  const groups = () => {
    const g = {};
    for (const x of items()) (g[x.opord ?? "none"] ||= []).push(x);
    const first = (list) => list.map((x) => x.event_date).filter(Boolean).sort()[0] || "9999";
    return Object.entries(g).map(([k, list]) => ({ opord: k === "none" ? null : +k, list: list.sort((a, b) => (a.event_date || "9999").localeCompare(b.event_date || "9999") || a.created_at.localeCompare(b.created_at)), first: first(list) }))
      .sort((a, b) => a.first.localeCompare(b.first) || (a.opord ?? -1) - (b.opord ?? -1));
  };

  const draw = (focusId) => {
    const gs = groups(), ts = termsFor(det), v = viewing(), now = weekStart(today());
    if (!isStaff() || !opts.edit) return readOnly(gs, ts, v, now);
    const n = items().length;
    const picker = ts.length > 1 ? `<label class="f" style="flex-direction:row;align-items:center;gap:8px">Semester <select id="term">${[...ts].reverse().map((t) => `<option value="${t.start || t.first || "0001-01-01"}"${t.start === v.start ? " selected" : ""}>${esc(t.name)}${t.start === curStart() ? " (current)" : t.start > today() ? " (upcoming)" : ""}</option>`).join("")}</select></label>` : "";
    el.innerHTML = H(`Editing ${esc(v.name)}${multiDet() ? ` · ${esc(detName(det))}` : ""}: ${plural(n, "event")} across ${plural(gs.filter((g) => g.opord != null).length, "OPORD")}. Type straight into it; changes save as you go.`,
      `${picker}${menu("More", (isAdmin() && !ts.some((t) => t.start > today()) ? mi('id="plan"', "Plan next semester") : "") + mi('id="upload"', "Upload a schedule file") + "<hr>" + mi('data-export="sched" data-fmt="xlsx"', "Download as Excel") + mi('data-export="sched" data-fmt="csv"', "Download as CSV"))}<button class="btn" id="newOp">${icon("plus")}Add OPORD</button><a class="btn primary" href="#/calendar?view=semester">Done</a>`,
      `<p>Each block is one OPORD week. Enter adds the next line; an empty line disappears when you leave it. Everyone else sees it read-only, and so do you until you click Edit. When you write a week's OPORD, its events come from here.</p>`) +
      `<input type="file" id="file" accept=".xlsx,.xls,.csv" hidden>
      <div class="sched">${gs.length ? gs.map((g) => {
        const ws = g.first !== "9999" ? weekStart(g.first) : null;
        const cls = ws === now ? " now" : ws && ws < now ? " past" : "";
        return `<section class="op${cls}" data-op="${g.opord ?? ""}">
          <div class="op-n"><small>${g.opord != null ? "OPORD" : "No OPORD"}</small><b>${g.opord != null ? String(g.opord).padStart(2, "0") : "—"}</b><small>${ws ? `${esc(fmtDay(ws))} to ${esc(fmtDay(addDays(ws, 6)))}` : "No dates yet"}${cls === " now" ? `<br><span class="op-now">This week</span>` : ""}</small></div>
          <div class="op-rows">${g.list.map(row).join("")}
            <button type="button" class="op-add" data-add="${g.opord ?? ""}">${icon("plus")}Add event${g.opord != null ? ` to OPORD ${g.opord}` : ""}</button></div></section>`;
      }).join("") : `<div class="panel empty">Nothing on the ${esc(v.name)} schedule yet. Click <b>Add OPORD</b> to start with OPORD 1, or upload your master schedule spreadsheet.</div>`}</div>
      ${gs.length ? `<p style="margin-top:14px"><button class="btn" id="newOp2">${icon("plus")}Add OPORD ${nextOp()}</button></p>` : ""}`;
    wire();
    if (focusId) { const i = el.querySelector(`[data-id="${focusId}"] input.nm`); if (i) { i.focus(); i.scrollIntoView({ block: "nearest" }); } }
  };
  const row = (x) => `<div class="srow" data-id="${x.id}">
      <span class="dow">${x.event_date ? DOW[parseDay(x.event_date).getDay()] : ""}</span>
      <input type="date" class="dt" value="${x.event_date || ""}" aria-label="Date">
      <input type="text" class="nm" value="${esc(x.name)}" placeholder="Event" maxlength="120" aria-label="Event">
      <label class="opn" title="OPORD number">OPORD<input type="number" class="opi" min="0" max="99" value="${x.opord ?? ""}" aria-label="OPORD number"></label>
      <button type="button" class="del" title="Remove" aria-label="Remove">${icon("x")}</button></div>`;
  // Read-only: everyone's view, and staff's until they click Edit.
  const readOnly = (gs, ts, v, now) => {
    const picker = ts.length > 1 ? `<select id="term" aria-label="Semester">${[...ts].reverse().map((t) => `<option value="${t.start || t.first || "0001-01-01"}"${t.start === v.start ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>` : "";
    const dated = gs.filter((g) => g.list.some((x) => x.event_date));
    el.innerHTML = H(`${esc(v.name)}: every event by OPORD week.`, `${picker}<a class="btn" href="#/opord">All OPORDs</a>${isStaff() ? `<a class="btn primary" href="#/calendar?view=semester&amp;edit=1">Edit</a>` : ""}`) +
      `<div class="sched">${dated.map((g) => {
        const ws = weekStart(g.first), o = opordFor(det, ws);
        const cls = ws === now ? " now" : ws < now ? " past" : "";
        return `<section class="op${cls}"><a class="op-n" href="#/calendar?w=${ws}" title="Open this week"><small>${g.opord != null ? "OPORD" : "Other"}</small><b>${g.opord != null ? String(g.opord).padStart(2, "0") : "—"}</b><small>${esc(fmtDay(ws))} to ${esc(fmtDay(addDays(ws, 6)))}${cls === " now" ? `<br><span class="op-now">This week</span>` : ""}</small></a>
          <div class="op-rows">${g.list.filter((x) => x.event_date).map((x) => `<div class="srow ro"><span class="dow">${DOW[parseDay(x.event_date).getDay()]}</span><span class="dt">${esc(fmtDay(x.event_date))}</span><span class="nm">${esc(x.name || "Untitled")}</span></div>`).join("")}
            <p class="op-links"><a href="#/calendar?w=${ws}">Open the week</a>${o ? `<a href="#/opord/${o.id}">Read OPORD ${esc(o.number)}</a>` : ""}</p></div></section>`;
      }).join("") || `<div class="panel empty">Nothing on the ${esc(v.name)} schedule yet.${isStaff() ? ` Click <b>Edit</b> to add OPORD 1, or upload your master schedule spreadsheet.` : ""}</div>`}</div>`;
    const t = el.querySelector("#term"); if (t) t.onchange = () => { termRef = t.value; draw(); };
  };
  const nextOp = () => Math.max(0, ...items().map((x) => x.opord ?? 0)) + 1;

  const local = (id) => S.t.schedule_items.find((x) => x.id === id);
  const save = async (id, patch) => {
    const x = local(id);
    if (!x || Object.entries(patch).every(([k, v]) => (x[k] ?? null) === v)) return;
    try {
      const r = ok(await sb.from("schedule_items").update(patch).eq("id", id).select().single());
      Object.assign(x, r);
    } catch (e) { toast(e.message, "err"); }
  };
  const add = async (opord, date, name = "") => {
    try {
      const r = ok(await sb.from("schedule_items").insert({ detachment_id: det, opord, name, event_date: date }).select().single());
      S.t.schedule_items.push(r);
      return r;
    } catch (e) { toast(e.message, "err"); }
  };
  // A new line goes in the same OPORD, dated like its last line until someone changes it.
  const addTo = async (opord) => {
    const list = items().filter((x) => (x.opord ?? null) === opord).map((x) => x.event_date).filter(Boolean).sort();
    const r = await add(opord, list.length ? list[list.length - 1] : null);
    if (r) draw(r.id);
  };
  const newOpord = async () => {
    const dated = items().filter((x) => x.event_date && x.opord != null).sort((a, b) => a.event_date.localeCompare(b.event_date));
    const last = dated[dated.length - 1];
    const v = viewing();
    const mon = last ? addDays(weekStart(last.event_date), 7) : weekStart(v.start && v.start > today() ? v.start : today());
    const r = await add(nextOp(), addDays(mon, 2)); // Wednesday: LLAB day
    if (r) draw(r.id);
  };

  const wire = () => {
    const t = el.querySelector("#term"); if (t) t.onchange = () => { termRef = t.value; draw(); };
    el.querySelector("#newOp").onclick = newOpord;
    // Add next semester now (with its first day) so its schedule can be built before it starts.
    el.querySelector("#plan")?.addEventListener("click", async () => { const start = await newSemester(det, () => {}); if (start) { termRef = start; draw(); } });
    el.querySelector("#newOp2")?.addEventListener("click", newOpord);
    el.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => addTo(b.dataset.add === "" ? null : +b.dataset.add)));
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows(`Master schedule ${viewing().name}`, [["OPORD", "Event", "Date", "Day"],
      ...groups().flatMap((g) => g.list.map((x) => [x.opord ?? "", x.name, x.event_date || "", x.event_date ? DOW[parseDay(x.event_date).getDay()] : ""]))], b.dataset.fmt, "Schedule")));
    el.querySelector("#upload").onclick = () => el.querySelector("#file").click();
    el.querySelector("#file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) upload(f); };
    el.querySelectorAll(".srow").forEach((r) => {
      const id = r.dataset.id;
      r.querySelector(".nm").addEventListener("change", (e) => save(id, { name: e.target.value.trim() }));
      r.querySelector(".dt").addEventListener("change", async (e) => {
        await save(id, { event_date: e.target.value || null });
        const x = local(id); r.querySelector(".dow").textContent = x && x.event_date ? DOW[parseDay(x.event_date).getDay()] : "";
        reorder = true;
      });
      r.querySelector(".opi").addEventListener("change", async (e) => { const v = e.target.value === "" ? null : Math.max(0, Math.min(99, parseInt(e.target.value, 10))); await save(id, { opord: Number.isNaN(v) ? null : v }); reorder = true; });
      // Re-sort once focus leaves the line, so typing a date doesn't jump the line away mid-edit.
      r.addEventListener("focusout", (e) => { if (reorder && !r.contains(e.relatedTarget)) { reorder = false; setTimeout(() => draw(), 0); } });
      r.querySelector(".nm").addEventListener("keydown", async (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        await save(id, { name: e.target.value.trim() });
        const next = r.nextElementSibling;
        if (next && next.classList.contains("srow")) return next.querySelector(".nm").focus();
        const x = local(id);
        if (!x.name) return;
        const nr = await add(x.opord ?? null, x.event_date);
        if (nr) draw(nr.id);
      });
      r.querySelector(".del").onclick = async () => {
        const x = local(id);
        if (x.name && !(await confirmDialog(`Remove ${x.name}?`, "It comes off the master schedule. Attendance isn't affected.", "Remove"))) return;
        try { ok(await sb.from("schedule_items").delete().eq("id", id)); S.t.schedule_items = S.t.schedule_items.filter((y) => y.id !== id); draw(); } catch (err) { toast(err.message, "err"); }
      };
    });
  };

  const upload = async (file) => {
    let found;
    try {
      const { X, wb } = await readWorkbook(file, { cellDates: false });
      found = parseSchedule(wb.SheetNames.map((n) => {
        const ws = wb.Sheets[n]; if (!ws["!ref"]) return { name: n, rows: [], merges: [] };
        const o = X.utils.decode_range(ws["!ref"]).s;
        return { name: n, rows: X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", blankrows: true }), merges: (ws["!merges"] || []).map((m) => ({ s: { r: m.s.r - o.r, c: m.s.c - o.c }, e: { r: m.e.r - o.r, c: m.e.c - o.c } })) };
      }));
    } catch (e) { return toast(`Couldn't read that file: ${e.message}`, "err"); }
    if (!found.length) return toast("No events found. The file needs rows labeled OPORD #, Event Description and Event Date, or columns named Event, Date and OPORD.", "err");
    const dates = found.map((x) => x.date).filter(Boolean).sort();
    const tName = dates.length ? termOf(det, dates[0]).name : viewing().name;
    const existing = dates.length ? sameTerm(T("schedule_items").filter((x) => x.detachment_id === det && x.event_date), dates[0]) : [];
    const ops = found.map((x) => x.opord).filter((n) => n != null);
    let added = 0;
    await editDialog(`Upload ${file.name}`, `<p class="note">Found ${plural(found.length, "event")}${ops.length ? ` in OPORD ${Math.min(...ops)} to ${Math.max(...ops)}` : ""}${dates.length ? `, ${esc(fmtDayY(dates[0]))} to ${esc(fmtDayY(dates[dates.length - 1]))}` : ""}. Check them, then add them to the ${esc(tName)} schedule. You can edit anything afterwards.</p>
      <div class="tablewrap" style="max-height:46vh;overflow:auto;margin:10px 0"><table class="t"><thead><tr><th>OPORD</th><th>Date</th><th>Event</th></tr></thead><tbody>${found.map((x) => `<tr><td class="num">${x.opord ?? ""}</td><td class="nowrap">${x.date ? `${DOW[parseDay(x.date).getDay()]} ${esc(fmtDay(x.date))}` : '<span class="mut">no date</span>'}</td><td>${esc(x.name)}</td></tr>`).join("")}</tbody></table></div>
      ${existing.length ? `<label class="check"><input type="checkbox" name="replace" checked> Replace the ${plural(existing.length, "event")} already on the ${esc(tName)} schedule</label>` : ""}`, async (f) => {
      if (f.replace && existing.length) ok(await sb.from("schedule_items").delete().in("id", existing.map((x) => x.id)));
      for (let i = 0; i < found.length; i += 200) ok(await sb.from("schedule_items").insert(found.slice(i, i + 200).map((x) => ({ detachment_id: det, opord: x.opord, name: x.name.slice(0, 120), event_date: x.date }))));
      added = found.length;
    }, { okText: `Add ${plural(found.length, "event")}`, wide: true });
    if (added) { stale("schedule_items"); await need("schedule_items"); if (dates.length) termRef = dates[0]; toast(`${plural(added, "event")} added to the schedule.`); draw(); }
  };

  draw();
}

// Before the one-time SQL update runs, explain it (admins get the SQL and a link to the editor).
async function setupView(el) {
  const ref = new URL(CONFIG.SUPABASE_URL).hostname.split(".")[0];
  let sql = "";
  if (isAdmin()) try { sql = await (await fetch("./supabase/migrations/20261208000000_schedule_away.sql", { cache: "no-store" })).text(); } catch { sql = ""; }
  el.innerHTML = pageHead("Calendar", "One-time setup needed.") + (isAdmin()
    ? `<div class="panel"><h2>Finish setting up the schedule</h2><ol class="steps">
        <li>Open the <a href="https://supabase.com/dashboard/project/${esc(ref)}/sql/new" target="_blank" rel="noopener">Supabase SQL Editor</a> (signed in to the Det 355 project).</li>
        <li><button class="btn small" id="copy">Copy the SQL</button>, paste it into the editor and click <b>Run</b>. It adds the schedule table and the "why away" field on the roster. It's safe to run twice.</li>
        <li><button class="btn small primary" id="again">Check again</button></li></ol>
        <pre class="sql">${esc(sql || "Couldn't load the SQL file. It's in the repository at supabase/migrations/20261208000000_schedule_away.sql.")}</pre></div>`
    : `<div class="panel empty">The schedule isn't set up yet. An admin needs to open this page once to finish it.</div>`);
  el.querySelector("#copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(sql); toast("SQL copied."); } catch { toast("Copy didn't work. Select the SQL below and copy it.", "err"); } });
  el.querySelector("#again")?.addEventListener("click", async () => { stale("schedule_items", "cadets"); await need("schedule_items", "cadets"); render(el); });
}
