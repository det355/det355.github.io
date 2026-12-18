// Inspection writes. Each one saves, turns a database error into a readable one (ok() throws it for the page to
// show), then reads the inspections table again so every list on the page has the change.
// Who may change which inspection (the inspector or cadre) is decided by the database.
import { sb, ok, stale, need } from "../lib/data.js";

const reload = async () => { stale("inspections"); await need("inspections"); };

// A new inspection: the scoring plus its cadet, date, event and inspector. Returns the saved row.
export async function addInspection(row) {
  const saved = ok(await sb.from("inspections").insert(row).select().single());
  await reload();
  return saved;
}
// A fix changes the scoring only: the inspection keeps its own event, date and inspector. Returns the saved row.
export async function updateInspection(id, score) {
  const saved = ok(await sb.from("inspections").update(score).eq("id", id).select().single());
  await reload();
  return saved;
}
// Delete, and Undo of the one just saved.
export async function deleteInspection(id) {
  ok(await sb.from("inspections").delete().eq("id", id));
  await reload();
}
export const undoInspection = deleteInspection;
