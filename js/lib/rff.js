// RFFs (requests for forces): each event, who it needs, what they do and for how long, in the detachment's
// RFF layout. Shared by the RFF builder, the tasking page and To-do.
import { CONFIG } from "../config.js";
import { esc } from "./util.js";
import { sig } from "./jobs.js";
import { icon } from "./icons.js";

// "Fall 2026" -> "F2026"
export const termCode = (name) => { const m = String(name || "").match(/^(spring|summer|fall|winter)\s+(\d{4})$/i); return m ? m[1][0].toUpperCase() + m[2] : String(name || ""); };

// Someone's part of an RFF: every row they're named on.
export function rffLinesFor(t, cid) {
  const out = [];
  ((t.rff && t.rff.events) || []).forEach((e) => (e.rows || []).forEach((r) => {
    if ((r.people || []).some((p) => p.cadet_id === cid)) out.push({ event: (e.name || "Event") + (e.time ? ` · ${e.time}` : ""), task: r.task || "", dur: r.dur || "" });
  }));
  return out;
}
export const rffLinesHTML = (lines) => `<ul class="wt-l">${lines.map((l) => `<li><b>${esc(l.event)}</b><span>${esc(l.task || "No task written")}${l.dur ? ` <i>${esc(l.dur)}</i>` : ""}</span></li>`).join("")}</ul>`;

// Everyone an RFF names, each with a fingerprint of their part: change someone's part and they're asked to accept again.
export function rffAssignees(rff) {
  const m = new Map();
  (rff.events || []).forEach((e) => (e.rows || []).forEach((r) => (r.people || []).forEach((p) => { if (p.cadet_id && !m.has(p.cadet_id)) m.set(p.cadet_id, p.label); })));
  return [...m].map(([cadet_id, label]) => ({ cadet_id, label, sig: sig(rffLinesFor({ rff }, cadet_id)) }));
}

// The RFF as a document. marks: show who has accepted (on screen; not printed).
export function rffDoc(t, { marks = false } = {}) {
  const f = t.rff || {};
  const acc = new Map(t.assignees.map((a) => [a.cadet_id, a]));
  const who = (p) => {
    const a = p.cadet_id && acc.get(p.cadet_id);
    const m = marks && a ? (a.accepted_at ? `<i class="rd-m ok" title="Accepted" role="img" aria-label="Accepted">${icon("check")}</i>` : a.declined_at ? `<i class="rd-m no" title="Declined" role="img" aria-label="Declined">${icon("x")}</i>` : `<i class="rd-m" title="Not accepted yet" role="img" aria-label="Not accepted yet">?</i>`) : "";
    return esc(p.label) + m;
  };
  const events = (f.events || []).filter((e) => e.name || (e.rows || []).length);
  return `<article class="doc rffd">
    <div class="d-h"><div class="d-u">Request for Forces</div><div class="d-w" style="margin-top:6px">${esc(CONFIG.UNIT_LINE.toUpperCase())}${f.term ? ` · ${esc(f.term)}` : ""}</div><h1>${esc(t.title)}</h1></div>
    <h2 class="d-s">1. Mission</h2>
    <p class="rd-p">${f.mission ? esc(f.mission).replace(/\n/g, "<br>") : `<span class="mut">No mission statement.</span>`}</p>
    <h2 class="d-s">2. Task organization</h2>
    ${events.length ? events.map((e) => `<div class="d-ev"><h3>${esc(e.name || "Event")}${e.time ? ` <span>${esc(e.time)}</span>` : ""}</h3>
      <table class="d-tb"><thead><tr><th style="width:32%">Staff</th><th>Task</th><th style="width:20%">Duration needed</th></tr></thead><tbody>
      ${(e.rows || []).length ? e.rows.map((r) => `<tr><td>${(r.people || []).map(who).join(", ") || "&mdash;"}</td><td>${esc(r.task || "")}</td><td>${esc(r.dur || "")}</td></tr>`).join("") : `<tr><td colspan="3">No staff needed.</td></tr>`}
      </tbody></table></div>`).join("") : `<p class="rd-p">No events listed.</p>`}
    ${f.sig ? `<div class="rd-sig">${esc(f.sig).replace(/\n/g, "<br>")}</div>` : ""}
  </article>`;
}
