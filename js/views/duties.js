// Settings > To-do owners: which office on the org chart gets each standing duty (attendance to take, inspections
// to score, the roster, flight rotations, next week's OPORD). Admins change it; the rest of the staff can see it.
import { sb, S, T, need, stale, ok, isAdmin, defaultDet } from "../lib/data.js";
import { esc, toast, uniq } from "../lib/util.js";
import { pageHead } from "../lib/ui.js";
import { orgTree, orgOf } from "../lib/jobs.js";
import { DUTIES, ownerOf, ownerLabel, ownerPeople, ownerBoxes, DUTY_TABLES } from "../lib/duties.js";

export async function render(el) {
  await need("org_positions", "profiles", ...DUTY_TABLES);
  const det = defaultDet(), admin = isAdmin();
  const flat = orgTree(orgOf(det)).flat;
  const who = (n) => n.holders.map((h) => h.label).filter(Boolean).join(", ");
  const opts = (d, o) => [
    `<option value=""${!o.fltcc && !o.box ? " selected" : ""}>All staff</option>`,
    d.fltcc ? `<option value="fltcc"${o.fltcc ? " selected" : ""}>Each flight's commander</option>` : "",
    ...flat.map((n) => `<option value="${n.id}"${o.box === n.id ? " selected" : ""}>${" ".repeat(n.depth)}${esc(n.title)}${who(n) ? ` · ${esc(who(n))}` : " · open"}</option>`),
  ].join("");
  const now = (d) => {
    const o = ownerOf(det, d.key);
    if (o.fltcc) return "Whoever commands each flight (Admin › Units, or the flight's CC box on the org chart).";
    if (!o.box) return "Everyone on staff.";
    const ppl = uniq(ownerPeople(det, d.key).map((h) => h.label));
    return ppl.length ? esc(ppl.join(", ")) : `<span class="neg">Nobody holds ${esc(ownerBoxes(det, { ...o, under: false })[0]?.title || "it")} yet, so all staff see it.</span>`;
  };
  const draw = () => {
    el.innerHTML = pageHead("To-do owners", "Some to-dos come from the site itself: attendance nobody has taken, a flight with open positions, no OPORD for next week. Each one goes only to the office picked here, on their To-do, Today and the staff Overview. Anyone on staff can still do the work.",
      "", "<p>Pick an office from the org chart. With <b>and the offices under it</b> ticked, everyone in that directorate gets it; untick it to send it to that one office (one POC, or the two sharing it).</p><p>An office nobody holds yet sends the to-do to all staff, so nothing is missed. Cadre and admins get these only if they hold the office.</p>")
      + (admin ? "" : `<p class="note">Only admins can change these.</p>`)
      + `<div class="panel"><table class="t dty"><thead><tr><th>To-do</th><th>Goes to</th><th>Right now that's</th></tr></thead><tbody>
        ${DUTIES.map((d) => { const o = ownerOf(det, d.key); return `<tr data-k="${d.key}">
          <td><b>${esc(d.label)}</b><small>${esc(d.what)}</small></td>
          <td><select aria-label="Who gets ${esc(d.label)}"${admin ? "" : " disabled"}>${opts(d, o)}</select>
            ${o.box ? `<label class="check"><input type="checkbox" data-under${o.under ? " checked" : ""}${admin ? "" : " disabled"}> and the offices under it</label>` : ""}</td>
          <td class="dty-w">${now(d)}</td></tr>`; }).join("")}
      </tbody></table>
      ${flat.length ? "" : `<p class="note">There's no org chart yet, so everything goes to all staff. An admin builds it from <a href="#/org">Wing › Org chart</a>.</p>`}</div>`;
    if (!admin) return;
    el.querySelectorAll("tr[data-k]").forEach((tr) => {
      const save = async () => {
        const v = tr.querySelector("select").value, u = tr.querySelector("[data-under]");
        const o = v === "fltcc" ? { fltcc: true } : { box: v || null, under: u ? u.checked : true };
        const raw = (T("det_settings").find((x) => x.detachment_id === det) || {}).data || {};
        const data = { ...raw, duty_owners: { ...(raw.duty_owners || {}), [tr.dataset.k]: o } };
        try {
          ok(await sb.from("det_settings").upsert({ detachment_id: det, data }, { onConflict: "detachment_id" }));
          stale("det_settings"); await need("det_settings");
          toast(`${DUTIES.find((d) => d.key === tr.dataset.k).label}: ${ownerLabel(det, tr.dataset.k)}.`);
          document.dispatchEvent(new Event("jobs-changed")); draw();
        } catch (e) { toast(e.message || String(e), "err"); draw(); }
      };
      tr.querySelector("select").onchange = save;
      tr.querySelector("[data-under]")?.addEventListener("change", save);
    });
  };
  draw();
}
