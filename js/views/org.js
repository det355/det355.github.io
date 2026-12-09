// Org chart: everyone's position on the wing, drawn for all to see. Click a name to task that person or put
// them on an RFF. An admin changes the chart at #/org/edit by typing an indented outline, with a live preview.
import { sb, S, T, need, stale, ok, isStaff, isAdmin, defaultDet, unitsFor } from "../lib/data.js";
import { esc, toast, debounce, plural, fmtWhen } from "../lib/util.js";
import { pageHead, confirmDialog } from "../lib/ui.js";
import { orgOf, orgTitle, orgTree, chainUp, meCid, holdsCadet, positionsOf, jobsAccess, taskingsOf, isOpen, isMine, isOpenLabel, jobsSetup } from "../lib/jobs.js";
import { parseOutline, toOutline, SAMPLE, NAMED_COLORS } from "../lib/orgtext.js";
import { taskDialog } from "../lib/taskform.js";

let mode = null, q = "", zoom = null; // zoom null: fit the chart to the screen

export async function render(el, r) {
  await need("org_positions", "det_settings");
  if (S.missing.jobs) return jobsSetup(el, "Org chart");
  if (r.args[0] === "edit") {
    if (!isAdmin()) { location.hash = "#/org"; return; }
    await need("cadets", "flights");
    return editor(el);
  }
  await need("taskings", ...(isStaff() ? ["cadets"] : []));
  show(el, r);
}

// ---------- drawing ----------
const openBox = (n) => !n.holders.length || n.holders.every((h) => !h.cadet_id && isOpenLabel(h.label));
function whoHTML(n) {
  if (!n.holders.length) return `<span class="ocn slot">Open</span>`;
  return n.holders.map((h) => (h.cadet_id
    ? `<button type="button" class="ocn" data-cid="${esc(h.cadet_id)}">${esc(h.label)}</button>`
    : `<span class="ocn ${isOpenLabel(h.label) ? "slot" : "txt"}">${esc(h.label)}</span>`)).join("");
}
function boxHTML(n, live) {
  const me = live && holdsCadet(n, meCid());
  const cls = ["ob", "c-" + n.cc, n.cc === "navy" ? "cmd" : "", openBox(n) ? "open" : "", me ? "me" : ""].filter(Boolean).join(" ");
  const fl = n.flight ? (live ? `<a class="ob-f" href="#/flights?f=${encodeURIComponent(n.flight)}">${esc(n.flight)} Flight</a>` : `<span class="ob-f">${esc(n.flight)} Flight</span>`) : "";
  return `<div class="${cls}" data-id="${esc(n.id)}">${n.line === "opcon" ? `<span class="ob-op">OPCON</span>` : ""}${me ? `<span class="ob-you">You</span>` : ""}<span class="ob-t">${esc(n.title)}</span><span class="ob-p">${whoHTML(n)}</span>${fl}</div>`;
}
// Boxes as nested lists; CSS draws the lines. Three or more boxes with nothing under them stack in two
// columns on a spine, so a big directorate doesn't stretch the chart sideways. OPCON boxes with nothing under
// them hang beside their commander's line on a dashed line, the way staff positions are drawn.
export function chartHTML(tree, { live = true } = {}) {
  const cls = (n) => (n.line === "opcon" ? ' class="opc"' : "");
  const side = (k) => k.line === "opcon" && !k.kids.length;
  const staff = (n) => {
    const s = n.kids.filter(side);
    if (!s.length) return "";
    const col = (odd) => s.filter((_, i) => i % 2 === odd).map((k) => boxHTML(k, live)).join("");
    return `<div class="oc-st${n.kids.every(side) ? " end" : ""}"><div class="st-l">${col(0)}</div><div class="st-r">${col(1)}</div></div>`;
  };
  const li = (n) => `<li${cls(n)}>${boxHTML(n, live)}${staff(n)}${kids(n)}</li>`;
  const spine = (list) => `<ul class="sp">${list.map((k) => `<li${cls(k)}>${boxHTML(k, live)}</li>`).join("")}</ul>`;
  const kids = (n) => {
    const main = n.kids.filter((k) => !side(k));
    if (!main.length) return "";
    const leaves = main.filter((k) => !k.kids.length);
    if (leaves.length >= 3 && leaves.length === main.length) return spine(leaves);
    if (leaves.length >= 3) return `<ul><li class="grp">${spine(leaves)}</li>${main.filter((k) => k.kids.length).map(li).join("")}</ul>`;
    return `<ul>${main.map(li).join("")}</ul>`;
  };
  return `<ul class="oc-r">${tree.roots.map(li).join("")}</ul>`;
}
const listHTML = (tree) => `<ol class="ocl">${tree.flat.map((n) => `<li class="c-${n.cc}${holdsCadet(n, meCid()) ? " me" : ""}${openBox(n) ? " open" : ""}" data-id="${esc(n.id)}" style="--d:${n.depth}">
    <span class="ocl-t">${esc(n.title)}${n.line === "opcon" ? ` <small>OPCON</small>` : ""}${n.linked.length ? `<small class="ocl-l">&harr; ${n.linked.map((m) => esc(m.title)).join(", ")}</small>` : ""}</span><span class="ocl-p">${whoHTML(n)}</span>${n.flight ? `<a class="ob-f" href="#/flights?f=${encodeURIComponent(n.flight)}">${esc(n.flight)} Flight</a>` : ""}${holdsCadet(n, meCid()) ? `<span class="tag warn">You</span>` : ""}</li>`).join("")}</ol>`;

// Shrink a wide chart to fit its box (zoom null), or show it at a set size.
function fit(box, z = zoom, min = 0.5) {
  const c = box && box.querySelector(".oc-c");
  if (!c) return;
  c.style.zoom = "";
  const natural = c.offsetWidth, room = box.clientWidth - 40;
  c.style.zoom = z != null ? z : natural > room ? Math.max(min, room / natural) : 1;
  drawLinks(box);
}
// Pairs of box ids joined by a communication line, each pair once.
const linkPairs = (tree) => tree.flat.flatMap((n) => n.linked.filter((m) => tree.flat.indexOf(m) > tree.flat.indexOf(n)).map((m) => [n.id, m.id]));
// The dotted communication lines, drawn over the chart's scroll box in screen pixels, so zoom doesn't matter.
// They sit under the boxes and show in the gaps between them.
function drawLinks(box, pairs) {
  if (!box) return;
  if (pairs) box._links = pairs;
  box.querySelector(":scope > svg.oc-ln")?.remove();
  if (!box._links || !box._links.length) return;
  const br = box.getBoundingClientRect(), ox = box.scrollLeft - br.left, oy = box.scrollTop - br.top;
  const at = (id) => box.querySelector(`.ob[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  const r = (v) => Math.round(v);
  const paths = box._links.map(([a, b]) => {
    let p = at(a), q = at(b);
    if (!p || !q) return "";
    if (p.left > q.left) [p, q] = [q, p];
    const py = p.top + p.height / 2 + oy, qy = q.top + q.height / 2 + oy;
    if (q.left - p.right > 12) { // side by side: right edge to left edge
      const x1 = p.right + ox, x2 = q.left + ox, c = Math.max(24, (x2 - x1) / 2);
      return `<path data-a="${esc(a)}" data-b="${esc(b)}" d="M${r(x1)} ${r(py)} C${r(x1 + c)} ${r(py)} ${r(x2 - c)} ${r(qy)} ${r(x2)} ${r(qy)}"/>`;
    }
    const x1 = p.right + ox, x2 = q.right + ox, c = 28 + Math.abs(qy - py) / 6; // one above the other: bow out to the right
    return `<path data-a="${esc(a)}" data-b="${esc(b)}" d="M${r(x1)} ${r(py)} C${r(Math.max(x1, x2) + c)} ${r(py)} ${r(Math.max(x1, x2) + c)} ${r(qy)} ${r(x2)} ${r(qy)}"/>`;
  }).join("");
  box.insertAdjacentHTML("afterbegin", `<svg class="oc-ln" aria-hidden="true" width="${box.scrollWidth}" height="${box.scrollHeight}">${paths}</svg>`);
}
window.addEventListener("resize", debounce(() => { fit(document.querySelector(".oc-wrap .oc-scroll")); fit(document.querySelector(".oc-pvbox"), null, 0.3); }, 150));

// ---------- the chart ----------
function show(el, r) {
  const det = defaultDet(), tree = orgTree(orgOf(det)), title = orgTitle(det);
  if (!mode) mode = window.innerWidth < 760 ? "list" : "chart";
  const n = tree.flat.length;
  if (!n) {
    el.innerHTML = pageHead("Org chart", "") + `<div class="panel oc-empty">${isAdmin()
      ? `<h2>No org chart yet</h2><p class="note">Type the wing's positions as an outline, one per line, and everyone sees it drawn as a chart. Names link to the roster, so people can be tasked from it.</p><a class="btn primary" href="#/org/edit">Build the org chart</a>`
      : `<h2>No org chart yet</h2><p class="note" style="margin:0">An admin puts the org chart together. It shows here once it's up.</p>`}</div>`;
    return;
  }
  const people = new Set(tree.flat.flatMap((b) => b.holders.filter((h) => h.cadet_id).map((h) => h.cadet_id))).size;
  const open = tree.flat.filter(openBox).length, me = tree.flat.some((b) => holdsCadet(b, meCid()));
  el.innerHTML = pageHead(title || "Org chart", `${plural(n, "position")} · ${plural(people, "cadet")}${open ? ` · ${open} open` : ""}. ${isStaff() ? "Click a name to task them or put them on an RFF." : "Click a name to see their positions."}`,
    `<input type="search" id="ocq" placeholder="Find a name or position" value="${esc(q)}" aria-label="Find a name or position">
     <span class="seg" role="group" aria-label="Show as"><button data-m="chart" aria-pressed="${mode === "chart"}">Chart</button><button data-m="list" aria-pressed="${mode === "list"}">List</button></span>
     ${isAdmin() ? `<a class="btn" href="#/org/edit">Edit chart</a>` : ""}`)
    + (mode === "chart" ? `<div class="oc-wrap">
        <div class="oc-ctl no-print" role="group" aria-label="Zoom"><button type="button" data-z="out" aria-label="Zoom out">&minus;</button><button type="button" data-z="fit" aria-pressed="${zoom == null}">Fit</button><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="print">Print</button></div>
        <div class="oc-scroll"><div class="oc oc-c">${chartHTML(tree)}</div></div>
        <div class="oc-leg"><span><i class="lg-s"></i>Reports to</span><span><i class="lg-d"></i>OPCON</span>${linkPairs(tree).length ? `<span><i class="lg-c"></i>Communication line</span>` : ""}<span><i class="lg-o"></i>Open position</span>${me ? `<span><i class="lg-m"></i>You</span>` : ""}</div></div>`
      : listHTML(tree));

  el.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { mode = b.dataset.m; show(el, r); }));
  const sc = el.querySelector(".oc-scroll"), c = el.querySelector(".oc-c, .ocl");
  if (sc) {
    sc._links = linkPairs(tree);
    fit(sc);
    el.querySelectorAll("[data-z]").forEach((b) => (b.onclick = () => {
      const z = b.dataset.z, cur = parseFloat(el.querySelector(".oc-c").style.zoom) || 1;
      if (z === "print") return printChart(sc);
      zoom = z === "fit" ? null : Math.round(Math.min(1.5, Math.max(0.4, cur + (z === "in" ? 0.1 : -0.1))) * 10) / 10;
      el.querySelector('[data-z="fit"]').setAttribute("aria-pressed", String(zoom == null));
      fit(sc);
    }));
    pan(sc);
    // Hovering a box lights up its chain of command.
    let cur = null;
    c.addEventListener("mouseover", (e) => {
      const b = e.target.closest(".ob");
      if (b === cur) return;
      cur = b;
      if (!b) { c.classList.remove("tr"); return; }
      const node = tree.nodes.get(b.dataset.id);
      const on = new Set([node.id, ...chainUp(node).map((p) => p.id)]);
      node.linked.forEach((m) => on.add(m.id));
      c.querySelectorAll(".ob").forEach((x) => x.classList.toggle("on", on.has(x.dataset.id)));
      sc.querySelectorAll(".oc-ln path").forEach((x) => x.classList.toggle("on", x.dataset.a === node.id || x.dataset.b === node.id));
      c.classList.add("tr");
    });
    c.addEventListener("mouseleave", () => { cur = null; c.classList.remove("tr"); sc.querySelectorAll(".oc-ln path.on").forEach((x) => x.classList.remove("on")); });
  }
  c.addEventListener("click", (e) => { const b = e.target.closest(".ocn[data-cid]"); if (b) popover(b, det, tree); });

  const qi = el.querySelector("#ocq");
  const find = (scroll) => {
    const s = q.trim().toLowerCase();
    const hits = s ? tree.flat.filter((b) => (b.title + " " + b.holders.map((h) => h.label).join(" ")).toLowerCase().includes(s)) : [];
    const ids = new Set(hits.map((b) => b.id));
    c.classList.toggle("searching", !!s);
    c.querySelectorAll("[data-id]").forEach((x) => x.classList.toggle("hit", ids.has(x.dataset.id)));
    if (mode === "list") {
      const keep = new Set();
      hits.forEach((b) => { keep.add(b.id); chainUp(b).forEach((p) => keep.add(p.id)); });
      c.querySelectorAll("li[data-id]").forEach((li) => (li.hidden = !!s && !keep.has(li.dataset.id)));
    }
    qi.classList.toggle("nohit", !!s && !hits.length);
    if (scroll && hits[0]) c.querySelector(`[data-id="${hits[0].id}"]`)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  };
  const later = debounce(() => find(true), 400);
  qi.addEventListener("input", () => { q = qi.value; find(false); later(); });
  qi.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); find(true); } });
  if (q) find(false);
  // #/org?find=<cadet>: show where someone sits.
  const who = r.query.get("find");
  if (who) {
    const boxes = [...c.querySelectorAll(`.ocn[data-cid="${CSS.escape(who)}"]`)].map((b) => b.closest("[data-id]"));
    boxes.forEach((b) => b.classList.add("flash"));
    boxes[0]?.scrollIntoView({ block: "center", inline: "center" });
  }
}

// Drag the chart sideways with the mouse (touch screens scroll it natively).
function pan(sc) {
  sc.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.pointerType !== "mouse" || e.target.closest("button,a,input")) return;
    const x0 = e.clientX, l0 = sc.scrollLeft;
    let moved = false;
    const move = (ev) => { if (Math.abs(ev.clientX - x0) > 3) { moved = true; sc.classList.add("drag"); } sc.scrollLeft = l0 - (ev.clientX - x0); };
    const up = () => { sc.classList.remove("drag"); sc.removeEventListener("pointermove", move); sc.removeEventListener("pointerup", up); sc.removeEventListener("pointercancel", up); if (moved) sc.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true }); };
    sc.setPointerCapture(e.pointerId);
    sc.addEventListener("pointermove", move); sc.addEventListener("pointerup", up); sc.addEventListener("pointercancel", up);
  });
}

function printChart(sc) {
  const c = sc.querySelector(".oc-c"), prev = c.style.zoom;
  c.style.zoom = "";
  c.style.zoom = Math.min(1, 1000 / c.offsetWidth);
  drawLinks(sc);
  const after = () => { c.style.zoom = prev; drawLinks(sc); window.removeEventListener("afterprint", after); };
  window.addEventListener("afterprint", after);
  window.print();
}

// ---------- a person: their positions, and what you can do with them ----------
const closePop = () => document.getElementById("ocp")?.remove();
document.addEventListener("click", (e) => { if (!e.target.closest("#ocp,.ocn[data-cid]")) closePop(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.getElementById("ocp")) { const f = document.querySelector(".ocn.pop"); closePop(); f?.focus(); } });
window.addEventListener("hashchange", closePop);

function popover(btn, det, tree) {
  const was = btn.classList.contains("pop") && document.getElementById("ocp");
  document.querySelectorAll(".ocn.pop").forEach((x) => x.classList.remove("pop"));
  closePop();
  if (was) return;
  btn.classList.add("pop");
  const cid = btn.dataset.cid, label = btn.textContent, mine = cid === meCid();
  const holds = positionsOf(cid, det).map((p) => tree.nodes.get(p.id)).filter(Boolean);
  const openN = jobsAccess() ? taskingsOf(det).filter((t) => isOpen(t) && t.status !== "draft" && t.assignees.some((a) => a.cadet_id === cid)).length : null;
  const rffs = isStaff() ? taskingsOf(det).filter((t) => t.kind === "rff" && isMine(t) && ["draft", "returned", "assigned"].includes(t.status)) : [];
  const canTask = isStaff() && !mine;
  const p = document.createElement("div");
  p.className = "ocp"; p.id = "ocp";
  p.setAttribute("role", "dialog"); p.setAttribute("aria-label", label);
  p.innerHTML = `<button type="button" class="ocp-x" aria-label="Close">&times;</button>
    <b class="ocp-n">${esc(label)}${mine ? ` <span class="tag warn">You</span>` : ""}</b>
    <ul class="ocp-j">${holds.map((n) => `<li class="c-${n.cc}"><b>${esc(n.title)}</b>${n.parent ? `<small>reports to ${esc(n.parent.title)}</small>` : ""}${n.linked.length ? `<small>communication line with ${n.linked.map((m) => esc(m.title)).join(", ")}</small>` : ""}</li>`).join("")}</ul>
    ${openN != null ? `<p class="ocp-c">${openN ? `${plural(openN, "open tasking")}` : "No open taskings"}</p>` : ""}
    <div class="ocp-a">
      ${canTask ? `<button type="button" class="btn small primary" data-a="task">Task them</button><a class="btn small" href="#/rff/new?add=${encodeURIComponent(cid)}">New RFF with them</a>` : ""}
      ${jobsAccess() ? `<a class="btn small" href="#/poam?who=${encodeURIComponent(cid)}">${mine ? "Your" : "Their"} taskings</a>` : ""}
      ${isStaff() ? `<a class="btn small" href="#/cadet/${encodeURIComponent(cid)}">Profile</a>` : ""}
    </div>
    ${canTask && rffs.length ? `<div class="ocp-r"><span class="lbl">Or add them to your RFF</span>${rffs.map((t) => `<a href="#/rff/edit/${t.id}?add=${encodeURIComponent(cid)}">${esc(t.title)}</a>`).join("")}</div>` : ""}`;
  document.body.appendChild(p);
  const r = btn.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  const below = r.bottom + h + 12 < window.innerHeight || r.top - h - 12 < 0;
  p.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + window.scrollX) + "px";
  p.style.top = Math.round((below ? r.bottom + 8 : r.top - h - 8) + window.scrollY) + "px";
  p.querySelector(".ocp-x").onclick = () => { closePop(); btn.classList.remove("pop"); btn.focus(); };
  p.querySelector('[data-a="task"]')?.addEventListener("click", async () => {
    closePop(); btn.classList.remove("pop");
    await taskDialog(det, null, { to: [cid] });
  });
  (p.querySelector(".ocp-a .btn") || p.querySelector(".ocp-x")).focus({ preventScroll: true });
}

// ---------- the editor (admins) ----------
function editor(el) {
  const det = defaultDet();
  const cadets = T("cadets").filter((c) => c.detachment_id === det && c.status !== "dropped");
  const flights = unitsFor(det).flights;
  const saved = toOutline(orgTree(orgOf(det)).flat), savedTitle = orgTitle(det);
  const key = "tigerhq-org-draft-" + det;
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(key) || "null"); } catch { draft = null; }
  const hasDraft = draft && (draft.text !== saved || draft.title !== savedTitle);
  el.innerHTML = pageHead(saved ? "Edit org chart" : "Build the org chart", "One position per line. Indent a line to put it under the line above. The preview redraws as you type.",
    `<a class="btn" href="#/org" id="occancel">Cancel</a><button class="btn primary" id="ocsave">Save chart</button>`)
    + (hasDraft ? `<div class="oc-draft"><span>You have changes from ${esc(fmtWhen(draft.at))} that weren't saved.</span><button class="btn small primary" id="ocrestore">Bring them back</button><button class="btn small" id="ocdrop">Throw them away</button></div>` : "")
    + `<div class="oc-ed">
      <div class="oc-src">
        <label class="f">Title on the chart <span class="mut">(optional)</span><input type="text" id="octitle" maxlength="80" value="${esc(savedTitle)}" placeholder="Cadet Wing, Spring 2027"></label>
        <label class="f">Outline<textarea id="ocsrc" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" rows="24" placeholder="CW/CC: C/Col Lastname&#10;  CW/CD: C/Lt Col Lastname&#10;    A1/3 Operations: C/Lt Col Lastname">${esc(saved)}</textarea></label>
        <div class="oc-tools">${saved ? "" : `<button type="button" class="btn small" id="ocsample">Start from a sample</button>`}<span class="mut small">Tab indents a line, Shift+Tab outdents it. Esc, then Tab, leaves the box.</span></div>
        <div class="oc-help"><span class="lbl">How to type it</span><dl>
          <dt><code>A33 CUOPS: C/Maj Sheridan</code></dt><dd>A position, then who holds it. Ranks are optional; names are matched to the roster.</dd>
          <dt><code>&nbsp;&nbsp;A33 Deputy: C/Capt Tran</code></dt><dd>Indented under the line above, so it reports to it.</dd>
          <dt><code>A33 CUOPS: C/Maj Sheridan; C/Capt Tran</code></dt><dd>Two or more people in one position.</dd>
          <dt><code>DLOGO: C/4C</code> &nbsp;<code>FO: TBD</code></dt><dd>An open position.</dd>
          <dt><code>GMC Advisor: C/Kimura #opcon</code></dt><dd>Drawn with a dashed (OPCON) line.</dd>
          <dt><code>#green</code> <code>#gold</code> <code>#rose</code> …</dt><dd>A box's color; it carries down to the boxes under it. Colors: ${NAMED_COLORS.join(", ")}. Without one, each directorate gets its own.</dd>
          <dt><code>A35 FUOPS &lt;-&gt; A4/7 Support</code></dt><dd>A communication line between two offices that task each other across the chain, drawn dotted. Put it on its own line, anywhere. The office at the other end is offered as a greenlight step.</dd>
          <dt><code>A35 FUOPS &lt;-&gt; A4/7 Support, A5/8, CW/OGV</code></dt><dd>Lines from one office to several.</dd>
          <dt><code>Alpha Flight/CC: …</code></dt><dd>Links the box to that flight's page.</dd>
          <dt><code>// a note</code></dt><dd>A line for you. It doesn't show on the chart.</dd>
        </dl></div>
      </div>
      <div class="oc-pv">
        <div class="oc-pv-h"><span class="lbl">Preview</span><span id="ocstat" class="mut small"></span></div>
        <ul class="oc-probs" id="ocprobs"></ul>
        <div class="oc-pvbox"><div class="oc oc-c" id="ocpv"></div></div>
        <p class="mut small" style="margin:8px 0 0">Click a box to jump to its line.</p>
      </div>
    </div>`;
  const ta = el.querySelector("#ocsrc"), ti = el.querySelector("#octitle"), pv = el.querySelector("#ocpv"), probs = el.querySelector("#ocprobs"), stat = el.querySelector("#ocstat");
  let parsed = { nodes: [], problems: [] };
  const update = () => {
    parsed = parseOutline(ta.value, { cadets, flights });
    const ptree = orgTree(parsed.nodes);
    pv.innerHTML = parsed.nodes.length ? chartHTML(ptree, { live: false }) : `<p class="mut" style="padding:30px">The chart is drawn here as you type.</p>`;
    el.querySelector(".oc-pvbox")._links = linkPairs(ptree);
    fit(el.querySelector(".oc-pvbox"), null, 0.3);
    const people = new Set(parsed.nodes.flatMap((n) => n.holders.filter((h) => h.cadet_id).map((h) => h.cadet_id))).size;
    const warns = parsed.problems.filter((p) => p.level !== "info").length;
    stat.textContent = parsed.nodes.length ? `${plural(parsed.nodes.length, "position")} · ${plural(people, "cadet")} matched${warns ? ` · ${plural(warns, "thing")} to check` : ""}` : "";
    const order = { error: 0, warn: 1, info: 2 };
    probs.innerHTML = [...parsed.problems].sort((a, b) => order[a.level] - order[b.level] || a.line - b.line).slice(0, 40)
      .map((p) => `<li class="${p.level}"><button type="button" class="linkbtn" data-ln="${p.line}">Line ${p.line}</button> ${esc(p.msg)}</li>`).join("");
    if (ta.value !== saved || ti.value !== savedTitle) { try { localStorage.setItem(key, JSON.stringify({ text: ta.value, title: ti.value, at: new Date().toISOString() })); } catch { /* storage full or off */ } }
  };
  const soon = debounce(update, 120);
  ta.addEventListener("input", soon);
  ti.addEventListener("input", soon);
  const insert = (text) => { if (!document.execCommand("insertText", false, text)) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end"); soon(); } };
  let escaped = false;
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { escaped = true; return; }
    if (e.key === "Tab" && !escaped) { e.preventDefault(); indent(ta, e.shiftKey, insert); }
    else if (e.key === "Enter" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && !e.isComposing) {
      // a new line starts at the same indent as the one above
      const s = ta.selectionStart, ls = ta.value.lastIndexOf("\n", s - 1) + 1, ind = ta.value.slice(ls, s).match(/^ */)[0];
      if (ind) { e.preventDefault(); insert("\n" + ind); }
    }
    escaped = false;
  });
  const goLine = (n) => {
    const lines = ta.value.split("\n");
    let pos = 0;
    for (let i = 0; i < n - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(pos, pos + (lines[n - 1] || "").length);
    ta.scrollTop = Math.max(0, (n - 4) * (parseFloat(getComputedStyle(ta).lineHeight) || 20));
  };
  probs.addEventListener("click", (e) => { const b = e.target.closest("[data-ln]"); if (b) goLine(+b.dataset.ln); });
  pv.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); const n = b && parsed.nodes.find((x) => x.id === b.dataset.id); if (n) goLine(n.ln); });
  el.querySelector("#ocsample")?.addEventListener("click", () => { ta.focus(); ta.select(); insert(SAMPLE); update(); });
  el.querySelector("#ocrestore")?.addEventListener("click", () => { ta.value = draft.text; ti.value = draft.title || ""; el.querySelector(".oc-draft").remove(); update(); });
  el.querySelector("#ocdrop")?.addEventListener("click", () => { localStorage.removeItem(key); el.querySelector(".oc-draft").remove(); });
  el.querySelector("#occancel").addEventListener("click", () => localStorage.removeItem(key));
  el.querySelector("#ocsave").addEventListener("click", async (e) => {
    const p = parseOutline(ta.value, { cadets, flights });
    if (p.problems.some((x) => x.level === "error")) { toast("Fix the lines marked in red first.", "err"); return; }
    if (!p.nodes.length && !(await confirmDialog("Take the org chart down?", "The outline is empty, so saving removes the whole chart.", "Take it down"))) return;
    e.target.disabled = true;
    try {
      ok(await sb.rpc("save_org_chart", { p_det: det, p_title: ti.value.trim(), p_nodes: p.nodes.map(({ id, parent_id, sort, title, holders, line, color, flight, links }) => ({ id, parent_id, sort, title, holders, line, color, flight, links })) }));
      localStorage.removeItem(key);
      stale("org_positions", "det_settings");
      await need("org_positions", "det_settings");
      toast("Org chart saved.");
      location.hash = "#/org";
    } catch (x) { toast(x.message, "err"); } finally { e.target.disabled = false; }
  });
  update();
}

// Tab / Shift+Tab: indent or outdent every line the selection touches, keeping undo working.
function indent(ta, out, insert) {
  const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
  const ls = v.lastIndexOf("\n", s - 1) + 1;
  let le = v.indexOf("\n", e > s && v[e - 1] === "\n" ? e - 1 : e);
  if (le < 0) le = v.length;
  const before = v.slice(ls, le), next = before.split("\n").map((l) => (out ? l.replace(/^ {1,2}/, "") : "  " + l)).join("\n");
  if (next === before) return;
  ta.setSelectionRange(ls, le);
  insert(next);
  if (s === e) { const caret = Math.max(ls, s + (out ? next.length - before.length : 2)); ta.setSelectionRange(caret, caret); }
  else ta.setSelectionRange(ls, ls + next.length);
}
