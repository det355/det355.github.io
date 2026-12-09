// POAMs: the work in motion, office by office. An office's POAM is every tasking someone in it gave out or is
// doing (an office includes the offices under it). Built from the taskings, so there's nothing to keep up by hand.
import { S, need, defaultDet } from "../lib/data.js";
import { esc, by, fmtDay, plural } from "../lib/util.js";
import { pageHead, exportRows, menu, mi } from "../lib/ui.js";
import { orgTree, orgOf, taskingsOf, logOf, isOpen, statusOf, statusPill, finalDue, whoText, waitingOn, curStep, stepWho, lateBy, pendingAccept, personLabel, meCid, holdsCadet, chainUp, KIND_LABEL, jobsSetup } from "../lib/jobs.js";

let office, show = "open", q = "";

export async function render(el, r) {
  await need("org_positions", "det_settings", "taskings", "tasking_log");
  if (S.missing.jobs) return jobsSetup(el, "POAMs");
  const det = defaultDet(), tree = orgTree(orgOf(det)), who = r.query.get("who");
  // First visit: start on your own directorate.
  if (office === undefined) {
    const mine = tree.flat.find((n) => holdsCadet(n, meCid()));
    const dir = mine && [mine, ...chainUp(mine)].find((n) => n.depth === tree.lvl);
    office = dir ? dir.id : null;
  }
  // One box at the top (the wing commander): its POAM is the whole wing's, so it isn't listed twice.
  const lone = tree.roots.length === 1 ? tree.roots[0] : null;
  if ((office && !tree.nodes.get(office)) || (lone && office === lone.id)) office = null;
  const offices = tree.flat.filter((n) => n !== lone && (n.kids.length || n.holders.some((h) => h.cadet_id)));
  const dep = (n) => n.depth - (lone ? 1 : 0);
  const off = who ? null : office; // one person's taskings span every office
  // Everyone in each office, counting the offices under it.
  const members = new Map();
  const collect = (n) => { const s = new Set(n.holders.map((h) => h.cadet_id).filter(Boolean)); n.kids.forEach((k) => collect(k).forEach((c) => s.add(c))); members.set(n.id, s); return s; };
  tree.roots.forEach(collect);
  const inSet = (t, s) => (t.from_cadet && s.has(t.from_cadet)) || t.assignees.some((a) => s.has(a.cadet_id));
  const base = taskingsOf(det).filter((t) => t.status !== "draft" && (!who || t.from_cadet === who || t.assignees.some((a) => a.cadet_id === who)));
  const scope = off ? base.filter((t) => inSet(t, members.get(off))) : base;
  const s = q.trim().toLowerCase();
  const rows = scope.filter((t) => (show === "all" || (show === "open" ? isOpen(t) : !isOpen(t)))
      && (!s || [t.title, whoText(t), t.from_name, t.from_title, waitingOn(t)].join(" ").toLowerCase().includes(s)))
    .sort((a, b) => (isOpen(b) - isOpen(a)) || (isOpen(a) ? (dueOf(a) || "9999").localeCompare(dueOf(b) || "9999") : (b.closed_at || "").localeCompare(a.closed_at || "")));
  const openN = (id) => base.filter((t) => isOpen(t) && inSet(t, members.get(id))).length;
  const node = off && tree.nodes.get(off);
  const name = who ? personLabel(who, det) : node ? node.title : "Whole wing";
  const late = scope.filter((t) => isOpen(t) && lateBy(t)).length;

  el.innerHTML = pageHead("POAMs", "Plans of action: every tasking in motion, by office. Pick an office to see its POAM.",
    `<input type="search" id="pq" placeholder="Search tasks and people" value="${esc(q)}" aria-label="Search tasks and people">
     <span class="seg" role="group" aria-label="Show">${[["open", "Open"], ["done", "Done"], ["all", "All"]].map(([k, l]) => `<button data-show="${k}" aria-pressed="${show === k}">${l}</button>`).join("")}</span>
     ${menu("Download", mi('data-export="xlsx"', "Excel spreadsheet (.xlsx)") + mi('data-export="csv"', "CSV file"))}`) + `
    <div class="poam">
      <nav class="poam-o panel" aria-label="Offices">
        <button type="button" data-o="" class="${!off && !who ? "on" : ""}"><span>Whole wing</span><b>${base.filter(isOpen).length}</b></button>
        ${offices.map((n) => `<button type="button" data-o="${n.id}" class="c-${n.cc}${off === n.id ? " on" : ""}" style="--d:${dep(n)}"><span>${esc(n.title)}</span><b>${openN(n.id) || ""}</b></button>`).join("")}
      </nav>
      <select id="po" class="poam-sel" aria-label="Office"><option value="">Whole wing</option>${offices.map((n) => `<option value="${n.id}"${off === n.id ? " selected" : ""}>${" ".repeat(dep(n))}${esc(n.title)}</option>`).join("")}</select>
      <div class="poam-b">
        <div class="poam-h"><div><span class="lbl">${who ? "Taskings for" : "POAM"}</span><h2 class="poam-name">${esc(name)}</h2>
          ${node ? `<p class="mut small">${esc(node.holders.map((h) => h.label).join(", ") || "Open")}${node.kids.length ? ` · with the ${plural(members.get(node.id).size, "person", "people")} under it` : ""}</p>` : ""}
          ${who ? `<p class="small"><a href="#/poam">Show every office</a></p>` : ""}</div>
          <div class="poam-k"><span><b>${scope.filter(isOpen).length}</b> open</span><span class="${late ? "bad" : ""}"><b>${late}</b> late</span><span><b>${scope.filter((t) => t.status === "in_review").length}</b> in review</span><span><b>${scope.filter((t) => t.status === "approved").length}</b> approved</span></div></div>
        ${rows.length ? `<div class="panel tablewrap poam-tw"><table class="t poam-t"><thead><tr><th>Task</th><th>Suspense</th><th>Final due</th><th>CIC(s)</th><th>Progress</th><th>Latest note</th></tr></thead><tbody>
          ${rows.map((t) => `<tr data-href="#/tasking/${t.id}" class="${lateBy(t) ? "late" : t.status === "approved" ? "done" : t.status === "returned" ? "back" : ""}">
            <td class="poam-task"><a href="#/tasking/${t.id}"><b>${esc(t.title)}</b></a>${t.kind === "rff" ? ` <span class="tag rff">RFF</span>` : ""}<small>From ${esc(t.from_name || "")}${t.from_title ? ` · ${esc(t.from_title)}` : ""}</small></td>
            <td class="nowrap${t.due && lateBy(t) === t.due ? " neg" : ""}">${t.due ? esc(fmtDay(t.due)) : ""}</td>
            <td class="nowrap">${finalDue(t) ? esc(fmtDay(finalDue(t))) : ""}</td>
            <td class="poam-cic"${t.assignees.length > 2 ? ` title="${esc(whoText(t))}"` : ""}>${cicText(t)}</td>
            <td class="poam-pr"><span class="nowrap">${dots(t)} ${statusPill(t)}</span>${waitSub(t) ? `<small>${esc(waitSub(t))}</small>` : ""}</td>
            <td class="poam-n">${noteHTML(t)}</td></tr>`).join("")}
        </tbody></table></div>`
        : `<div class="panel empty">${scope.length ? "Nothing matches." : `No ${show === "done" ? "finished" : show === "open" ? "open" : ""} taskings for ${esc(name)}.`}</div>`}
        <p class="poam-key mut small"><span class="pd"><i class="y"></i></span> done <span class="pd"><i class="now"></i></span> where it is now <span class="pd"><i class="x"></i></span> sent back <span class="pd"><i></i></span> still to come. Dots: accepted, submitted, then each greenlight.</p>
      </div>
    </div>`;

  el.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => { office = b.dataset.o || null; if (who) location.hash = "#/poam"; else render(el, r); }));
  el.querySelector("#po").onchange = (e) => { office = e.target.value || null; if (who) location.hash = "#/poam"; else render(el, r); };
  el.querySelectorAll("[data-show]").forEach((b) => (b.onclick = () => { show = b.dataset.show; render(el, r); }));
  const qi = el.querySelector("#pq");
  qi.addEventListener("input", () => { q = qi.value; const pos = qi.selectionStart; render(el, r).then(() => { const n = el.querySelector("#pq"); n.focus(); n.setSelectionRange(pos, pos); }); });
  el.querySelectorAll("[data-export]").forEach((b) => (b.onclick = () => exportRows(`POAM ${name}`, [
    ["Task", "Kind", "Suspense", "Final due", "CIC(s)", "Progress", "Waiting on", "Latest note", "From", "From position"],
    ...rows.map((t) => [t.title, KIND_LABEL[t.kind], t.due || "", finalDue(t) || "", whoText(t), statusOf(t).label + (lateBy(t) ? " (late)" : ""), waitingOn(t), noteOf(t), t.from_name || "", t.from_title || ""]),
  ], b.dataset.export, "POAM")));
}

const dueOf = (t) => (curStep(t) && curStep(t).due) || t.due || finalDue(t);
// The latest thing anyone wrote on it, else the start of its details.
// The latest note anyone left on it (a greenlight, a send-back or a plain note).
const lastNote = (t) => logOf(t.id).filter((x) => x.note).sort(by((x) => x.at)).pop() || null;
const clip = (s, n = 110) => (s.length > n ? s.slice(0, n) + "…" : s);
function noteOf(t) { const l = lastNote(t); return l ? `${l.who ? l.who + ": " : ""}${l.note}` : ""; }
function noteHTML(t) { const l = lastNote(t); return l ? `${l.who ? `<b>${esc(l.who)}:</b> ` : ""}${esc(clip(l.note))}` : ""; }
// Who's on it: two names, then "+3" (all of them on hover). An RFF: how many people.
function cicText(t) {
  if (t.kind === "rff") return plural(t.assignees.length, "person", "people");
  const n = t.assignees.map((a) => a.label);
  return esc(n.length > 2 ? `${n.slice(0, 2).join(", ")} +${n.length - 2}` : n.join(", "));
}
// Under the status: who it's waiting on, when that isn't just the people doing it.
function waitSub(t) {
  const cur = curStep(t);
  if (cur) return stepWho(cur) !== cur.label ? stepWho(cur) : "";
  const w = waitingOn(t);
  return w && w !== whoText(t) ? w : "";
}
// One dot per stage: accepted, submitted (tasks), then each greenlight.
function dots(t) {
  const d = [];
  const acc = t.kind === "rff" ? t.assignees.length > 0 && !pendingAccept(t).length : t.assignees.some((a) => a.accepted_at);
  const past = ["in_review", "approved"].includes(t.status);
  d.push(acc || past ? "y" : t.status === "assigned" ? "now" : "");
  if (t.kind === "task") d.push(past ? "y" : ["in_progress", "returned"].includes(t.status) ? (t.status === "returned" ? "x" : "now") : "");
  t.route.forEach((s, i) => d.push(s.state === "approved" ? "y" : s.state === "returned" ? "x" : t.status === "in_review" && i === t.step ? "now" : ""));
  return `<span class="pd" aria-hidden="true">${d.map((c) => `<i class="${c}"></i>`).join("")}</span>`;
}
