// Flights: the weekly position rotation (Flt/PTL, Flt/CC, AO, Guidon Bearer, STANDO...) for each flight.
// Staff fill it in; cadets see it read-only, with their own name picked out, and their position on This week.
import { sb, S, need, T, ok, isStaff, defaultDet, termOf, termsFor, unitsFor, myCadet } from "../lib/data.js";
import { esc, toast, today, addDays, weekStart, fmtDay, by } from "../lib/util.js";
import { pageHead } from "../lib/ui.js";
import { portalSetup } from "../lib/portal.js";

let termRef = null, flight = null;

export async function render(el) {
  await need("cadets", "det_settings", "flight_roles", "events");
  if (S.missing.portal) return portalSetup(el, "Flights");
  const det = defaultDet(), u = unitsFor(det), me = myCadet(), staff = isStaff();
  const flights = [...new Set([...u.flights, ...T("flight_roles").filter((r) => r.detachment_id === det).map((r) => r.flight)])];
  if (!flights.length) {
    el.innerHTML = pageHead("Flights", "Weekly flight positions.") + `<div class="panel empty">No flights set up yet.${staff ? " An admin adds them under Admin &rsaquo; Units, then assigns cadets to them." : ""}</div>`;
    return;
  }
  if (!flight || !flights.includes(flight)) flight = me && flights.includes(me.flight) ? me.flight : flights[0];
  const ref = termRef || today(), term = termOf(det, ref), ts = termsFor(det);
  const startW = weekStart(term.start || term.first || today());
  const nextT = ts.find((t) => t.start && t.start > (term.start || startW));
  const lastW = nextT ? addDays(weekStart(nextT.start), -7) : addDays(startW, 7 * 15);
  const weeks = []; for (let w = startW; w <= lastW && weeks.length < 20; w = addDays(w, 7)) weeks.push(w);
  const now = weekStart(today());
  const slots = u.positions.flatMap((p) => Array.from({ length: Math.max(1, p.slots || 1) }, (_, i) => ({ position: p.name, slot: i + 1, n: p.slots || 1 })));
  const roles = T("flight_roles").filter((r) => r.detachment_id === det && r.flight === flight);
  const at = (w, s) => roles.find((r) => r.week_start === w && r.position === s.position && r.slot === s.slot);
  const members = T("cadets").filter((c) => c.detachment_id === det && c.flight === flight && c.status === "active").sort(by((c) => c.last_name));
  const held = {};
  roles.filter((r) => weeks.includes(r.week_start) && r.cadet_id).forEach((r) => (held[r.cadet_id] = (held[r.cadet_id] || 0) + 1));

  const cell = (w, s) => {
    const r = at(w, s);
    const mine = me && r && r.cadet_id === me.id;
    if (!staff) return `<td class="${w === now ? "now" : ""}${mine ? " me" : ""}">${r ? esc(r.name || "") : ""}</td>`;
    const opts = [...members];
    if (r && r.cadet_id && !opts.some((c) => c.id === r.cadet_id)) { const c = T("cadets").find((x) => x.id === r.cadet_id); if (c) opts.push(c); }
    return `<td class="${w === now ? "now" : ""}"><select data-w="${w}" data-p="${esc(s.position)}" data-s="${s.slot}" aria-label="${esc(s.position)} week of ${esc(fmtDay(w))}"><option value=""></option>${opts.map((c) => `<option value="${c.id}"${r && r.cadet_id === c.id ? " selected" : ""}>C/${esc(c.last_name)}</option>`).join("")}</select></td>`;
  };

  el.innerHTML = pageHead("Flights", `${esc(term.name)}: who holds each flight position, week by week.${staff ? " Pick a name in any box; it saves right away and shows on that cadet's This week page." : ""}`,
    `${ts.length > 1 ? `<select id="term" aria-label="Semester">${[...ts].reverse().map((t) => `<option value="${t.start || t.first || "0001-01-01"}"${t.start === term.start ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>` : ""}
     <span class="seg" role="group" aria-label="Flight">${flights.map((f) => `<button data-f="${esc(f)}" aria-pressed="${f === flight}">${esc(f)}</button>`).join("")}</span>`) + `
    <div class="panel tablewrap"><table class="rot"><thead><tr><th>Position</th>${weeks.map((w, i) => `<th class="${w === now ? "now" : ""}"><b>Wk ${i + 1}</b><small>${esc(fmtDay(w))}</small></th>`).join("")}</tr></thead>
      <tbody>${slots.map((s) => `<tr><th>${esc(s.position)}${s.n > 1 ? ` <span class="mut">${s.slot}</span>` : ""}</th>${weeks.map((w) => cell(w, s)).join("")}</tr>`).join("")}</tbody></table></div>
    ${staff && members.length ? `<div class="panel"><h2>Weeks in a position · ${esc(flight)}</h2><p class="held">${members.map((c) => `<span class="${held[c.id] ? "" : "zero"}">C/${esc(c.last_name)} <b>${held[c.id] || 0}</b></span>`).join("")}</p></div>` : ""}
    ${staff && !members.length ? `<p class="note">No active cadets are in ${esc(flight)} yet. Assign flights under Admin &rsaquo; Units or on the roster.</p>` : ""}`;

  el.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { flight = b.dataset.f; render(el); }));
  el.querySelector("#term")?.addEventListener("change", (e) => { termRef = e.target.value; render(el); });
  el.querySelectorAll("select[data-w]").forEach((sel) => (sel.onchange = async () => {
    const key = { detachment_id: det, week_start: sel.dataset.w, flight, position: sel.dataset.p, slot: +sel.dataset.s };
    sel.disabled = true;
    try {
      S.t.flight_roles = T("flight_roles").filter((r) => !(r.detachment_id === det && r.week_start === key.week_start && r.flight === flight && r.position === key.position && r.slot === key.slot));
      if (sel.value) S.t.flight_roles.push(ok(await sb.from("flight_roles").upsert({ ...key, cadet_id: sel.value }, { onConflict: "detachment_id,week_start,flight,position,slot" }).select().single()));
      else ok(await sb.from("flight_roles").delete().match(key));
      // Redraw for the counts, keeping the grid where it was scrolled to.
      const wrap = el.querySelector(".tablewrap"), x = wrap ? wrap.scrollLeft : 0, y = window.scrollY;
      await render(el);
      const w2 = el.querySelector(".tablewrap"); if (w2) w2.scrollLeft = x; window.scrollTo(0, y);
    } catch (e) { toast(e.message, "err"); sel.disabled = false; }
  }));
}
