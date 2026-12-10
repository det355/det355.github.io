import { sb, S, need, stale, T, cadetsAll, ok, isCadre, canSeeSensitive, defaultDet, multiDet, detName, STATUS_LABEL, AWAY_REASONS, statusTag, unitsFor } from "../lib/data.js";
import { esc, toast, AS_LEVELS, tierFor, uniq, by, fmtDay } from "../lib/util.js";
import { resultPill, uniformName, marksText } from "../lib/inspect.js";
import { pageHead, filterBar, applyFilter, wireFilter, nameCell, asTag, tierTag, editDialog, confirmDialog, exportRows, exportButtons, mi } from "../lib/ui.js";

const st = { q: "", as: "", tier: "", school: "", status: "" };

export async function render(el) {
  await need("cadets", "inspections");
  // Each cadet's latest inspection (POC see GMC results; cadre see everyone's).
  const lastInsp = {};
  T("inspections").forEach((i) => { const l = lastInsp[i.cadet_id]; if (!l || i.inspection_date + i.created_at > l.inspection_date + l.created_at) lastInsp[i.cadet_id] = i; });
  const draw = () => {
    const all = cadetsAll();
    const list = applyFilter(all, st).sort(by((c) => (c.school || "~") + "|" + c.last_name + "|" + c.first_name));
    const active = all.filter((c) => c.status === "active"), away = all.filter((c) => c.status === "inactive");
    el.innerHTML = pageHead("People", `${active.length} active cadets: ${active.filter((c) => c.tier === "GMC").length} GMC and ${active.filter((c) => c.tier === "POC").length} POC.${away.length ? ` ${away.length} away this semester.` : ""} Click a name for their profile.`,
      `${exportButtons("roster", mi("", "Import from a spreadsheet", { href: "#/import" }))}<a class="btn" href="#/inspections">Inspections</a><button class="btn primary" id="add">Add cadet</button>`) +
      filterBar(all, st) +
      `<div class="panel tablewrap">${list.length ? `<table class="t"><thead><tr><th>Name</th><th>AS</th><th>School</th><th>Flight</th>${multiDet() ? "<th>Det</th>" : ""}<th>Last inspection</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((c) => `<tr data-href="#/cadet/${c.id}" tabindex="0"><td>${nameCell(c)} ${tierTag(c)}</td><td>${asTag(c)}</td><td>${esc(c.school || "")}</td><td>${esc(c.flight || "")}</td>${multiDet() ? `<td>${esc(detName(c.detachment_id))}</td>` : ""}
        <td class="nowrap">${lastInsp[c.id] ? `<span title="${esc(uniformName(lastInsp[c.id].uniform) + ": " + marksText(lastInsp[c.id]))}">${resultPill(lastInsp[c.id])}</span> <span class="mut small">${esc(fmtDay(lastInsp[c.id].inspection_date))}</span>` : ""}</td>
        <td>${statusTag(c)}</td>
        <td class="num nowrap row-acts">${c.status === "active" && canSeeSensitive(c) && !S.missing.inspections ? `<a class="btn small" href="#/inspections?cadet=${c.id}" title="Score an inspection for C/${esc(c.last_name)}">Inspect</a> ` : ""}${canEdit(c) ? `<button class="btn small" data-edit="${c.id}">Edit</button>` : ""}</td></tr>`).join("")}
      </tbody></table>` : `<div class="empty">${all.length ? "No cadets match these filters." : "No cadets yet. Add them one at a time, or import your attendance tracker or PFRA file on the <a href='#/import'>Import page</a>."}</div>`}</div>`;
    wireFilter(el, st, draw);
    el.querySelector("#add").onclick = () => cadetDialog(null).then((x) => x && draw());
    el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => cadetDialog(T("cadets").find((c) => c.id === b.dataset.edit)).then((x) => x && draw())));
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows("Roster", [["last_name", "first_name", "as_level", "tier", "school", "flight", "status", "away_reason", "detachment"],
      ...list.map((c) => [c.last_name, c.first_name, c.as_level || "", c.tier, c.school || "", c.flight || "", STATUS_LABEL[c.status] || c.status, c.away_reason || "", detName(c.detachment_id)])], b.dataset.fmt, "Roster")));
  };
  draw();
}

// The away_reason column comes with the 2026-12-08 SQL update.
const hasAway = () => T("cadets").some((x) => "away_reason" in x);
const canEdit = (c) => isCadre() || c.tier === "GMC";

export async function cadetDialog(c) {
  await need("cadets");
  const schools = uniq(T("cadets").map((x) => x.school).filter(Boolean)).sort();
  const v = (k) => esc(c ? c[k] || "" : "");
  const det = c ? c.detachment_id : defaultDet();
  const body = `<div class="form">
    <label class="f">Last name<input type="text" name="last_name" required value="${v("last_name")}"></label>
    <label class="f">First name<input type="text" name="first_name" value="${v("first_name")}"></label>
    <label class="f">AS level<select name="as_level"><option value="">Not set</option>${[...new Set([...AS_LEVELS, ...(c && c.as_level ? [c.as_level] : [])])].map((a) => `<option${c && c.as_level === a ? " selected" : ""}>${esc(a)}</option>`).join("")}</select></label>
    ${isCadre() ? `<label class="f">GMC or POC<select name="tier"><option value="">From AS level</option><option${c && c.tier === "GMC" ? " selected" : ""}>GMC</option><option${c && c.tier === "POC" ? " selected" : ""}>POC</option></select></label>` : ""}
    <label class="f">School<input type="text" name="school" list="schoolList" value="${v("school")}"><datalist id="schoolList">${schools.map((s) => `<option value="${esc(s)}">`).join("")}</datalist></label>
    <label class="f">Flight<select name="flight"><option value="">Not in a flight</option>${[...new Set([...unitsFor(det).flights, ...(c && c.flight ? [c.flight] : [])])].map((x) => `<option${c && c.flight === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
    <label class="f">Status<select name="status">${["active", "inactive", "dropped"].map((s) => `<option value="${s}"${c && c.status === s ? " selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}</select></label>
    ${hasAway() ? `<label class="f" data-away${c && c.status === "inactive" ? "" : " hidden"}>Why away<input type="text" name="away_reason" list="awayList" maxlength="80" value="${v("away_reason")}" placeholder="Study abroad, co-op, ..."><datalist id="awayList">${AWAY_REASONS.map((r) => `<option value="${esc(r)}">`).join("")}</datalist></label>` : ""}
    ${multiDet() ? `<label class="f">Detachment<select name="detachment_id">${S.dets.map((d) => `<option value="${d.id}"${d.id === det ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select></label>` : ""}
    <label class="f wide">Roster notes<textarea name="notes">${v("notes")}</textarea></label>
  </div>${isCadre() ? "" : `<p class="note">POC can add and edit GMC. Cadre add and edit POC.</p>`}`;
  const saved = await editDialog(c ? `Edit ${c.last_name}` : "Add a cadet", body, async (f) => {
    // Without a GMC/POC choice (cadre only), tier follows the AS level only when the AS level changes.
    const sameAS = c && (f.as_level || null) === (c.as_level || null);
    const row = {
      last_name: f.last_name.trim(), first_name: (f.first_name || "").trim(), as_level: f.as_level || null,
      tier: f.tier || (sameAS ? c.tier : tierFor(f.as_level)), school: (f.school || "").trim() || null, flight: (f.flight || "").trim() || null,
      status: f.status, notes: (f.notes || "").trim() || null,
      detachment_id: f.detachment_id ? Number(f.detachment_id) : det,
    };
    if (hasAway()) row.away_reason = f.status === "inactive" ? (f.away_reason || "").trim() || null : null;
    if (c) ok(await sb.from("cadets").update(row).eq("id", c.id));
    else ok(await sb.from("cadets").insert(row));
    stale("cadets"); await need("cadets");
  }, { wide: true, onOpen: (d) => { const st = d.querySelector("[name=status]"), aw = d.querySelector("[data-away]"); if (aw) st.onchange = () => (aw.hidden = st.value !== "inactive"); } });
  if (saved) toast(c ? "Saved." : "Cadet added.");
  return saved;
}

export async function deleteCadet(c) {
  if (!(await confirmDialog(`Delete ${c.last_name}?`, `This removes ${esc(c.last_name)} and every attendance mark, PFRA score, evaluation, note and ranking placement for them. To keep their history, set their status to Dropped instead.`))) return false;
  try { ok(await sb.from("cadets").delete().eq("id", c.id)); } catch (e) { toast(e.message, "err"); return false; }
  stale("cadets", "attendance", "pfa_results", "evaluations", "cadet_notes", "discipline", "inspections", "profiles");
  toast("Deleted.");
  return true;
}
