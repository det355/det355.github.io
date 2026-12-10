import { sb, S, need, stale, T, cadetsAll, ok, isCadre, canSeeSensitive } from "../lib/data.js";
import { esc, toast, today, fmtDay, by } from "../lib/util.js";
import { pageHead, editDialog, confirmDialog, exportRows, exportButtons } from "../lib/ui.js";

export async function render(el) {
  await need("cadets", "discipline");
  const draw = () => {
    const C = Object.fromEntries(cadetsAll().map((c) => [c.id, c]));
    const rows = T("discipline").filter((d) => C[d.cadet_id]).sort(by((d) => d.incident_date + d.created_at)).reverse();
    el.innerHTML = pageHead("Discipline", "Every incident and the action taken. The staff meeting's Discipline Tracking slide comes from this log.", `${exportButtons("disc")}<button class="btn primary" id="add">Add entry</button>`, "<p>POC see entries for GMC cadets; cadre see everyone. Each entry also shows on the cadet's profile.</p>") +
      `<div class="panel tablewrap">${rows.length ? `<table class="t"><thead><tr><th>Date</th><th>OPORD</th><th>Cadet</th><th>Reason</th><th>Action</th><th></th></tr></thead><tbody>
      ${rows.map((d) => `<tr><td class="nowrap">${esc(fmtDay(d.incident_date))}</td><td>${esc(d.opord || "")}</td><td><a href="#/cadet/${d.cadet_id}"><b>C/${esc(C[d.cadet_id].last_name)}</b></a></td><td>${esc(d.reason)}</td><td>${esc(d.action)}</td><td class="num">${d.entered_by === S.me.id || isCadre() ? `<button class="btn small" data-edit="${d.id}">Edit</button>` : ""}</td></tr>`).join("")}
      </tbody></table>` : `<div class="empty">Nothing logged. That's the goal.</div>`}</div>`;
    el.querySelector("#add").onclick = () => discDialog(null).then((x) => x && draw());
    el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => discDialog(rows.find((d) => d.id === b.dataset.edit)).then((x) => x && draw())));
    el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows("Discipline", [["Date", "OPORD", "Last name", "First name", "Reason", "Action"], ...rows.map((d) => [d.incident_date, d.opord || "", C[d.cadet_id].last_name, C[d.cadet_id].first_name, d.reason, d.action])], b.dataset.fmt, "Discipline")));
  };
  draw();
}

// preset: values to start a new entry with (date, reason, action, opord), e.g. from a failed inspection.
export async function discDialog(d, cadetId, preset = {}) {
  const pick = d ? d.cadet_id : cadetId;
  const cad = cadetsAll().filter((c) => canSeeSensitive(c) && (c.status === "active" || c.id === pick)).sort(by((c) => c.last_name));
  let changed = false;
  await editDialog(d ? "Edit entry" : "Add a discipline entry", `<div class="form">
    <label class="f">Cadet<select name="cadet_id" required><option value="">Choose</option>${cad.map((c) => `<option value="${c.id}"${pick === c.id ? " selected" : ""}>${esc(c.last_name)}, ${esc(c.first_name)}</option>`).join("")}</select></label>
    <label class="f">Date<input type="date" name="incident_date" required value="${d ? d.incident_date : preset.incident_date || today()}"></label>
    <label class="f">OPORD #<input type="text" name="opord" value="${esc(d ? d.opord || "" : preset.opord || "")}" placeholder="8"></label>
    <label class="f wide">Reason<input type="text" name="reason" required value="${esc(d ? d.reason : preset.reason || "")}" placeholder="Failed knowledge on inspection"></label>
    <label class="f wide">Action<input type="text" name="action" required value="${esc(d ? d.action : preset.action || "")}" placeholder="Verbal, first level of counseling"></label>
  </div>${d ? `<p><button type="button" class="btn small danger" id="delD">Delete entry</button></p>` : ""}`, async (f) => {
    const row = { cadet_id: f.cadet_id, incident_date: f.incident_date, opord: f.opord.trim() || null, reason: f.reason.trim(), action: f.action.trim() };
    if (d) ok(await sb.from("discipline").update(row).eq("id", d.id));
    else ok(await sb.from("discipline").insert(row));
    changed = true;
  }, {
    wide: true,
    onOpen: (dlg) => {
      const b = dlg.querySelector("#delD");
      if (b) b.onclick = async () => { dlg.querySelector("[data-cancel]").click(); if (await confirmDialog("Delete this entry?", "This cannot be undone.")) { try { ok(await sb.from("discipline").delete().eq("id", d.id)); stale("discipline"); await need("discipline"); toast("Deleted."); window.dispatchEvent(new HashChangeEvent("hashchange")); } catch (e) { toast(e.message, "err"); } } };
    },
  });
  if (changed) { stale("discipline"); await need("discipline"); toast("Saved."); }
  return changed;
}
