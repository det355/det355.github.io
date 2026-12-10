// Flights: the weekly position rotation (Flt/PTL, Flt/CC, AO, Guidon Bearer, STANDO...) for each flight.
// Each flight's commander fills in their own flight and sets which positions it has (cadre and admins can
// step in on any flight). Everyone else sees it read-only, cadets with their own name picked out.
// The page opens on this week's positions as one card per flight; the week-by-week grid is a click away.
import { sb, S, need, T, ok, isStaff, isCadre, isAdmin, defaultDet, termOf, termsFor, unitsFor, myCadet, flightRow, flightPositions, canRunFlight, DEFAULT_POSITIONS } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, parseDay, by, plural } from "../lib/util.js";
import { pageHead, editDialog } from "../lib/ui.js";
import { icon } from "../lib/icons.js";
import { portalSetup } from "../lib/portal.js";

let termRef = null, flight = null;

export async function render(el, r) {
  await need("cadets", "det_settings", "flight_roles", "events", "flights", ...(isStaff() ? ["profiles"] : []));
  if (S.missing.portal) return portalSetup(el, "Flights");
  const det = defaultDet(), u = unitsFor(det), me = myCadet(), staff = isStaff();
  const flights = u.fromChart ? u.flights : [...new Set([...u.flights, ...T("flight_roles").filter((r) => r.detachment_id === det).map((r) => r.flight)])];
  if (!flights.length) {
    el.innerHTML = pageHead("Flights", "Weekly flight positions.") + `<div class="panel empty">No flights set up yet.${staff ? " An admin adds them to the <a href='#/org'>org chart</a> (a box like <b>Alpha Flight/CC</b>, with its commander in it). Then staff put GMC cadets in flights here." : ""}</div>`;
    return;
  }
  if (r && r.query.get("view") === "members" && staff) return flightMembers(el, det, flights);
  if (!r || r.query.get("view") !== "grid") return cards(el, r, det, flights, me);
  const mineCmd = S.missing.flights ? [] : flights.filter((f) => flightRow(det, f)?.commander_id === S.me.id);
  const want = r && r.query.get("f");
  if (want && flights.includes(want)) flight = want;
  if (!flight || !flights.includes(flight)) flight = mineCmd[0] || (me && flights.includes(me.flight) ? me.flight : flights[0]);
  const row = flightRow(det, flight), edit = canRunFlight(det, flight);
  const cmd = row && row.commander_id ? T("profiles").find((p) => p.id === row.commander_id) : null;
  const ref = termRef || today(), term = termOf(det, ref), ts = termsFor(det);
  const startW = weekStart(term.start || term.first || today()), now = weekStart(today());
  const nextT = ts.find((t) => t.start && t.start > (term.start || startW));
  // To the week before the next semester; with none set yet, 16 weeks, or on to two weeks past this one.
  let lastW = nextT ? addDays(weekStart(nextT.start), -7) : addDays(startW, 7 * 15);
  if (!nextT && lastW < addDays(now, 14)) lastW = addDays(now, 14);
  const weeks = []; for (let w = startW; w <= lastW; w = addDays(w, 7)) weeks.push(w);
  if (weeks.length > 20) weeks.splice(0, weeks.length - 20); // the last 20 weeks of a long one
  const wkNo = (w) => Math.round((parseDay(w) - parseDay(startW)) / 6048e5) + 1;
  const positions = flightPositions(det, flight);
  const slots = positions.flatMap((p) => Array.from({ length: Math.max(1, p.slots || 1) }, (_, i) => ({ position: p.name, slot: i + 1, n: p.slots || 1 })));
  const roles = T("flight_roles").filter((r) => r.detachment_id === det && r.flight === flight);
  const byCell = new Map(roles.map((r) => [`${r.week_start}|${r.position}|${r.slot}`, r]));
  const at = (w, s) => byCell.get(`${w}|${s.position}|${s.slot}`);
  const members = T("cadets").filter((c) => c.detachment_id === det && c.flight === flight && c.status === "active").sort(by((c) => c.last_name));
  const held = {};
  roles.filter((r) => weeks.includes(r.week_start) && r.cadet_id && slots.some((s) => s.position === r.position && s.slot === r.slot)).forEach((r) => (held[r.cadet_id] = (held[r.cadet_id] || 0) + 1));

  const cell = (w, s) => {
    const r = at(w, s);
    const mine = me && r && r.cadet_id === me.id;
    if (!edit) return `<td class="${w === now ? "now" : ""}${mine ? " me" : ""}">${r ? esc(r.name || "") : ""}</td>`;
    const opts = [...members];
    if (r && r.cadet_id && !opts.some((c) => c.id === r.cadet_id)) { const c = T("cadets").find((x) => x.id === r.cadet_id); if (c) opts.push(c); }
    return `<td class="${w === now ? "now" : ""}"><select data-w="${w}" data-p="${esc(s.position)}" data-s="${s.slot}" aria-label="${esc(s.position)} week of ${esc(fmtDay(w))}"><option value=""></option>${opts.map((c) => `<option value="${c.id}"${r && r.cadet_id === c.id ? " selected" : ""}>C/${esc(c.last_name)}</option>`).join("")}</select></td>`;
  };
  const who = cmd ? esc(cmd.display_name) : null;
  const lead = S.missing.flights ? "" : edit
    ? (row && row.commander_id === S.me.id ? `You command ${esc(flight)}. Pick a name in any box; it saves right away and shows in that cadet's Calendar.` : `You can edit any flight as ${isAdmin() ? "an admin" : "cadre"}${who ? `; ${who} commands ${esc(flight)}` : ""}.`)
    : staff ? (who ? `Only ${esc(flight)}'s commander, ${who}, can change this rotation.` : `${esc(flight)} has no commander yet${isAdmin() ? "; put them in its box on the <a href=\"#/org\">org chart</a>" : ""}.`) : "";

  el.innerHTML = pageHead(`Rotation · ${flight}`, `${esc(term.name)}: who holds each flight position, week by week.`,
    `<a class="btn" href="#/flights">${icon("back")}This week</a>${ts.length > 1 ? `<select id="term" aria-label="Semester">${[...ts].reverse().map((t) => `<option value="${t.start || t.first || "0001-01-01"}"${t.start === term.start ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>` : ""}
     <span class="seg" role="group" aria-label="Flight">${flights.map((f) => `<button data-f="${esc(f)}" aria-pressed="${f === flight}"${mineCmd.includes(f) ? ' title="Your flight"' : ""}>${esc(f)}${mineCmd.includes(f) ? `<span class="mut"> · yours</span>` : ""}</button>`).join("")}</span>`) + `
    <div class="flt-h"><div><span class="lbl">Flight</span><b>${esc(flight)}</b></div>
      ${S.missing.flights ? "" : `<div><span class="lbl">Commander</span><b>${who || (staff ? "None yet" : "&mdash;")}</b></div>`}
      <div><span class="lbl">Positions</span><b>${plural(slots.length, "slot")}</b></div>${staff ? `<div><span class="lbl">Cadets</span><b>${members.length}</b></div>` : ""}
      <span class="sp"></span>${edit && !S.missing.flights ? `<button class="btn" id="pos">Edit positions</button>` : ""}</div>
    ${lead ? `<p class="note">${lead}</p>` : ""}
    <div class="panel tablewrap"><table class="rot"><thead><tr><th>Position</th>${weeks.map((w) => `<th class="${w === now ? "now" : ""}"><b>Wk ${wkNo(w)}</b><small>${esc(fmtDay(w))}</small></th>`).join("")}</tr></thead>
      <tbody>${slots.map((s) => `<tr><th>${esc(s.position)}${s.n > 1 ? ` <span class="mut">${s.slot}</span>` : ""}</th>${weeks.map((w) => cell(w, s)).join("")}</tr>`).join("")}</tbody></table></div>
    ${staff && members.length ? `<div class="panel"><h2>Weeks in a position · ${esc(flight)}</h2><p class="held">${members.map((c) => `<span class="${held[c.id] ? "" : "zero"}"><a href="#/cadet/${c.id}">C/${esc(c.last_name)}</a> <b>${held[c.id] || 0}</b></span>`).join("")}</p></div>` : ""}
    ${staff && !members.length ? `<p class="note">No active cadets are in ${esc(flight)} yet. Put cadets in flights with <a href="#/flights?view=members">Put cadets in flights</a>.</p>` : ""}`;

  el.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { flight = b.dataset.f; location.hash = `#/flights?view=grid&f=${encodeURIComponent(flight)}`; }));
  el.querySelector("#term")?.addEventListener("change", (e) => { termRef = e.target.value; render(el, r); });
  el.querySelector("#pos")?.addEventListener("click", async () => { if (await positionsDialog(det, flight, positions)) render(el, r); });
  el.querySelectorAll("select[data-w]").forEach((sel) => (sel.onchange = async () => {
    const key = { detachment_id: det, week_start: sel.dataset.w, flight, position: sel.dataset.p, slot: +sel.dataset.s };
    sel.disabled = true;
    try {
      const saved = sel.value ? ok(await sb.from("flight_roles").upsert({ ...key, cadet_id: sel.value }, { onConflict: "detachment_id,week_start,flight,position,slot" }).select().single()) : (ok(await sb.from("flight_roles").delete().match(key)), null);
      S.t.flight_roles = [...T("flight_roles").filter((r) => !(r.detachment_id === det && r.week_start === key.week_start && r.flight === flight && r.position === key.position && r.slot === key.slot)), ...(saved ? [saved] : [])];
      // Redraw for the counts, keeping the grid where it was scrolled to.
      const wrap = el.querySelector(".tablewrap"), x = wrap ? wrap.scrollLeft : 0, y = window.scrollY;
      await render(el, r);
      const w2 = el.querySelector(".tablewrap"); if (w2) w2.scrollLeft = x; window.scrollTo(0, y);
    } catch (e) { toast(e.message, "err"); sel.disabled = false; }
  }));
}

// This week (or ?w=) for every flight at once: one card each, your own name picked out.
function cards(el, r, det, flights, me) {
  const now = weekStart(today()), want = r && r.query.get("w");
  const ws = /^\d{4}-\d{2}-\d{2}$/.test(want || "") ? weekStart(want) : now, cur = ws === now;
  const roles = T("flight_roles").filter((x) => x.detachment_id === det && x.week_start === ws);
  const order = [...flights].sort((a, b) => (me && a === me.flight ? -1 : me && b === me.flight ? 1 : 0));
  const card = (f) => {
    const slots = flightPositions(det, f).flatMap((p) => Array.from({ length: Math.max(1, p.slots || 1) }, (_, i) => ({ position: p.name, slot: i + 1, n: p.slots || 1 })));
    const held = (s) => roles.find((x) => x.flight === f && x.position === s.position && x.slot === s.slot);
    const filled = slots.filter(held).length, edit = canRunFlight(det, f), mine = me && me.flight === f;
    return `<section class="panel fc${mine ? " mine" : ""}"><div class="fc-h"><h2>${esc(f)}</h2>${mine ? `<span class="tag">Your flight</span>` : ""}<span class="sp"></span><span class="mut small">${filled} of ${plural(slots.length, "position")} filled</span></div>
      <dl class="fc-l">${slots.map((s) => { const x = held(s), me1 = me && x && x.cadet_id === me.id; return `<div class="${me1 ? "you" : ""}${x ? "" : " open"}"><dt>${esc(s.position)}${s.n > 1 ? ` <span class="mut">${s.slot}</span>` : ""}</dt><dd>${x ? esc(x.name || "") + (me1 ? " <b>(you)</b>" : "") : "Open"}</dd></div>`; }).join("")}</dl>
      <a class="btn small" href="#/flights?view=grid&amp;f=${encodeURIComponent(f)}">${edit ? "Edit rotation" : "Whole rotation"}</a></section>`;
  };
  el.innerHTML = pageHead("Flights", `Who holds each flight position the week of ${esc(fmtDay(ws))}${cur ? " (this week)" : ""}.`,
    `${isStaff() ? `<a class="btn" href="#/flights?view=members">Put cadets in flights</a>` : ""}<span class="seg" role="group" aria-label="Week"><button id="fwPrev" aria-label="Previous week" title="Previous week">${icon("chevl")}</button>${cur ? "" : `<button id="fwNow">This week</button>`}<button id="fwNext" aria-label="Next week" title="Next week">${icon("chev")}</button></span>`) +
    `<div class="fcs">${order.map(card).join("")}</div>`;
  const go = (w) => { location.hash = w === now ? "#/flights" : `#/flights?w=${w}`; };
  el.querySelector("#fwPrev").onclick = () => go(addDays(ws, -7));
  el.querySelector("#fwNext").onclick = () => go(addDays(ws, 7));
  el.querySelector("#fwNow")?.addEventListener("click", () => go(now));
}

// Staff: which flight each GMC cadet is in. The flights themselves, and their commanders, come from the org chart.
function flightMembers(el, det, flights) {
  const cs = T("cadets").filter((c) => c.detachment_id === det && c.status === "active" && c.tier === "GMC")
    .sort(by((c) => (c.flight && flights.includes(c.flight) ? "1" + c.flight : "0") + c.last_name + c.first_name));
  const none = cs.filter((c) => !c.flight || !flights.includes(c.flight)).length;
  const count = (f) => cs.filter((c) => c.flight === f).length;
  el.innerHTML = pageHead("Put cadets in flights", `${plural(cs.length, "GMC cadet")}${none ? `, ${none} not in a flight yet` : ", all in a flight"}. Changes save as you pick.`,
    `<a class="btn" href="#/flights">${icon("back")}Flights</a>`,
    "<p>Flights come from the org chart: any box like <b>Alpha Flight/CC</b>, or marked <b>#flight</b>. The cadet in that box commands the flight. A cadet's flight decides which rotation they're on and which posts aimed at a flight reach them.</p>")
    + `<p class="fm-n">${flights.map((f) => `<span><b>${esc(f)}</b> ${count(f)}</span>`).join("")}</p>
    <div class="panel tablewrap"><table class="t"><thead><tr><th>Cadet</th><th>Class</th><th>Flight</th></tr></thead><tbody>
      ${cs.map((c) => `<tr><td><a href="#/cadet/${c.id}"><b>${esc(c.last_name)}</b></a>${c.first_name ? ` <span class="mut">${esc(c.first_name)}</span>` : ""}</td><td>${esc(c.as_level || "")}</td>
        <td><select data-c="${c.id}" aria-label="Flight for ${esc(c.last_name)}"><option value="">Not in a flight</option>${flights.map((f) => `<option${c.flight === f ? " selected" : ""}>${esc(f)}</option>`).join("")}${c.flight && !flights.includes(c.flight) ? `<option selected>${esc(c.flight)}</option>` : ""}</select></td></tr>`).join("")}
    </tbody></table></div>`;
  el.querySelectorAll("select[data-c]").forEach((s) => (s.onchange = async () => {
    try {
      ok(await sb.from("cadets").update({ flight: s.value || null }).eq("id", s.dataset.c));
      const c = T("cadets").find((x) => x.id === s.dataset.c); if (c) c.flight = s.value || null;
      el.querySelector(".fm-n").innerHTML = flights.map((f) => `<span><b>${esc(f)}</b> ${count(f)}</span>`).join("");
      toast(s.value ? `C/${c ? c.last_name : ""} is in ${s.value}.` : "Taken out of their flight.");
    } catch (x) { toast(x.message, "err"); }
  }));
}

// One position per line; "x2" (or "×2") at the end for a position more than one cadet holds each week.
const toText = (list) => list.map((p) => (p.slots > 1 ? `${p.name} x${p.slots}` : p.name)).join("\n");
function parse(text) {
  const out = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/^(.*?)(?:\s*[x×]\s*(\d+))?$/i);
    const name = m[1].trim().slice(0, 60), slots = Math.min(6, Math.max(1, +(m[2] || 1)));
    if (name && !out.some((p) => p.name.toLowerCase() === name.toLowerCase())) out.push({ name, slots });
  }
  return out;
}
async function positionsDialog(det, name, cur) {
  const r0 = flightRow(det, name);
  const custom = !!(r0 && Array.isArray(r0.positions) && r0.positions.length);
  const std = unitsFor(det).positions || DEFAULT_POSITIONS;
  return editDialog(`Positions in ${name}`, `<p class="note">One position per line, in the order they should appear. Add <b>x2</b> or <b>x3</b> for a position more than one cadet holds each week. Taking a position out hides it from the rotation; weeks already filled in come back if you add it again.</p>
    <label class="f">Positions<textarea name="list" rows="13" style="font-family:var(--mono);font-size:13.5px">${esc(toText(cur))}</textarea></label>
    ${custom ? `<label class="check" style="margin-top:10px"><input type="checkbox" name="reset"> Go back to the detachment's standard list (${plural(std.length, "position")})</label>` : ""}`, async (f) => {
    const list = f.reset ? null : parse(f.list);
    if (list && !list.length) throw new Error("Add at least one position.");
    if (list && list.length > 30) throw new Error("That's more than 30 positions.");
    const row = flightRow(det, name);
    let saved;
    if (row) saved = ok(await sb.from("flights").update({ positions: list }).eq("id", row.id).select().single());
    else if (isCadre()) saved = ok(await sb.from("flights").insert({ detachment_id: det, name, positions: list }).select().single());
    else throw new Error("This flight has no commander yet. An admin puts them in the flight's box on the org chart.");
    S.t.flights = [...T("flights").filter((x) => x.id !== saved.id), saved];
    toast(list ? `${name} has ${plural(list.reduce((n, p) => n + p.slots, 0), "slot")} now.` : `${name} uses the standard list again.`);
  }, { okText: "Save positions" });
}
