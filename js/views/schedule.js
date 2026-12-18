// The semester view of the Calendar (the master schedule): every event by OPORD week. Everyone sees it read-only;
// staff flip on Edit to type straight into it.
import { sb, S, need, stale, T, ok, defaultDet, multiDet, detName, isAdmin, isStaff, termsFor, termOf, sameTerm } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, fmtDayY, parseDay, plural, DOW } from "../lib/util.js";
import { pageHead, confirmDialog, editDialog, exportRows, readWorkbook, menu, mi } from "../lib/ui.js";
import { parseSchedule } from "../lib/schedparse.js";
import { newSemester } from "./admin.js";
import { icon } from "../lib/icons.js";
import { opordFor, portalSetup } from "../lib/portal.js";

let termRef = null; // a date inside the semester on screen (null = the current one)

export async function render(el, opts = {}) {
  await need("schedule_items", "events", "det_settings", "opords");
  const H = opts.head || ((sub, right, help) => pageHead("Master schedule", sub, right, help));
  if (S.missing.schedule_items) return portalSetup(el, "Calendar", { file: "20261208000000_schedule_away.sql", heading: "Finish setting up the schedule", what: ' It adds the schedule table and the "why away" field on the roster.', tables: ["schedule_items", "cadets"] });
  const det = defaultDet();
  let reorder = false;
  if (opts.term) termRef = opts.term; // Admin > Settings links to an earlier semester with ?term=its first day

  const curStart = () => termOf(det, today()).start;
  const viewing = () => termOf(det, termRef || today());
  const items = () => {
    const all = T("schedule_items").filter((x) => x.detachment_id === det);
    const isCur = viewing().start === curStart();
    // Undated lines show with the current semester until they get a date.
    return [...sameTerm(all.filter((x) => x.event_date), termRef || today()), ...(isCur ? all.filter((x) => !x.event_date) : [])];
  };
  const groups = (its = items()) => {
    const g = {};
    for (const x of its) (g[x.opord ?? "none"] ||= []).push(x);
    const first = (list) => list.map((x) => x.event_date).filter(Boolean).sort()[0] || "9999";
    return Object.entries(g).map(([k, list]) => ({ opord: k === "none" ? null : +k, list: list.sort((a, b) => (a.event_date || "9999").localeCompare(b.event_date || "9999") || a.created_at.localeCompare(b.created_at)), first: first(list) }))
      .sort((a, b) => a.first.localeCompare(b.first) || (a.opord ?? -1) - (b.opord ?? -1));
  };

  // focus: [line id, which field] to put the cursor back in after the redraw.
  const draw = (focusId, field = "nm") => {
    const its = items(), gs = groups(its), ts = termsFor(det), v = viewing(), now = weekStart(today());
    if (!isStaff() || !opts.edit) return readOnly(gs, ts, v, now);
    const n = its.length;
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
      ${gs.length ? `<p style="margin-top:14px"><button class="btn" id="newOp2">${icon("plus")}Add OPORD ${nextOp(its)}</button></p>` : ""}`;
    wire();
    if (focusId) { const i = el.querySelector(`[data-id="${focusId}"] .${field}`); if (i) { i.focus(); i.scrollIntoView({ block: "nearest" }); } }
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
  const nextOp = (its = items()) => Math.max(0, ...its.map((x) => x.opord ?? 0)) + 1;

  // Redraws that happen when focus leaves a line wait until a click that moved it has landed, so the click
  // isn't lost to a redrawn page.
  let down = false;
  const queued = [];
  el.addEventListener("pointerdown", () => {
    down = true;
    document.addEventListener("pointerup", () => setTimeout(() => { down = false; queued.splice(0).forEach((f) => f()); }, 0), { once: true });
  });
  const later = (f) => (down ? queued.push(f) : setTimeout(f, 0));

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
      // Once focus leaves the line: an empty line goes, and a changed date or OPORD re-sorts the list (not while
      // typing, so the line doesn't jump away mid-edit). The cursor stays where it went.
      r.addEventListener("focusout", (e) => {
        if (r.contains(e.relatedTarget)) return;
        const to = e.relatedTarget?.closest?.(".srow"), back = to ? [to.dataset.id, e.relatedTarget.classList[0]] : [];
        const x = local(id);
        if (x && !x.name && !r.querySelector(".nm").value.trim()) {
          later(async () => {
            if (!document.hasFocus() && !e.relatedTarget) return; // switched to another window: keep it for now
            try { ok(await sb.from("schedule_items").delete().eq("id", id)); S.t.schedule_items = S.t.schedule_items.filter((y) => y.id !== id); } catch (err) { return toast(err.message, "err"); }
            draw(...back);
          });
        } else if (reorder) { reorder = false; later(() => draw(...back)); }
      });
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
      // The new lines go in first and the old ones come out after, so a failed upload leaves the schedule as it was.
      const made = [];
      try {
        for (let i = 0; i < found.length; i += 200) made.push(...ok(await sb.from("schedule_items").insert(found.slice(i, i + 200).map((x) => ({ detachment_id: det, opord: x.opord != null && x.opord >= 0 && x.opord <= 99 ? x.opord : null, name: x.name.slice(0, 120), event_date: x.date }))).select("id")).map((x) => x.id));
      } catch (e) {
        if (made.length) await sb.from("schedule_items").delete().in("id", made);
        throw e;
      }
      if (f.replace && existing.length) ok(await sb.from("schedule_items").delete().in("id", existing.map((x) => x.id)));
      added = found.length;
    }, { okText: `Add ${plural(found.length, "event")}`, wide: true });
    if (added) { stale("schedule_items"); await need("schedule_items"); if (dates.length) termRef = dates[0]; toast(`${plural(added, "event")} added to the schedule.`); draw(); }
  };

  draw();
}

