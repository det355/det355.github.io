// Attendance writes. Each one saves, turns a database error into a readable one (ok() throws it for the page to
// show), then changes the cached attendance rows in place, so the sheet redraws without reading the table again.
// Who may mark whom (staff everyone, a flight's attendance taker their flight) is decided by the database.
import { sb, S, ok } from "../lib/data.js";

const ON = { onConflict: "event_id,cadet_id" };
const row = (eid, cid, status) => ({ event_id: eid, cadet_id: cid, status, updated_by: S.me.id });

// One cached mark: changed, added, or (patch null) removed.
export function patchLocal(eid, cid, patch) {
  const rows = S.t.attendance;
  const i = rows.findIndex((a) => a.event_id === eid && a.cadet_id === cid);
  if (!patch) { if (i >= 0) rows.splice(i, 1); return; }
  if (i >= 0) Object.assign(rows[i], patch);
  else rows.push({ event_id: eid, cadet_id: cid, note: null, ...patch });
}

// Sets one cadet's status at an event, or clears it when status is empty.
export async function setMark(eid, cid, status) {
  if (!status) ok(await sb.from("attendance").delete().eq("event_id", eid).eq("cadet_id", cid));
  else ok(await sb.from("attendance").upsert(row(eid, cid, status), ON));
  patchLocal(eid, cid, status ? { status } : null);
}
export const clearMark = (eid, cid) => setMark(eid, cid, "");
// Check-in mode: a tap is Present.
export const checkIn = (eid, cid) => setMark(eid, cid, "present");

// Marks every given cadet Present in one write. Returns how many.
export async function markPresent(eid, cids) {
  if (!cids.length) return 0;
  ok(await sb.from("attendance").upsert(cids.map((cid) => row(eid, cid, "present")), ON));
  cids.forEach((cid) => patchLocal(eid, cid, { status: "present" }));
  return cids.length;
}

// A blank note is stored as none.
export async function saveNote(eid, cid, text) {
  const note = (text || "").trim() || null;
  ok(await sb.from("attendance").update({ note }).eq("event_id", eid).eq("cadet_id", cid));
  patchLocal(eid, cid, { note });
}
