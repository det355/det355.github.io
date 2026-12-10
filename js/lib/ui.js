// Shared page pieces: headers, cadet filters, dialogs, exports.
import { esc, toCSV, download, AS_LEVELS, uniq } from "./util.js";
import { S, detName, multiDet } from "./data.js";
import { icon } from "./icons.js";

// Page header: title, one short line, actions on the right. Longer explanations go in `help`,
// a "How this works" note that stays closed until someone wants it.
export const pageHead = (title, sub, right = "", help = "") =>
  `<div class="ph"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ""}${help ? `<details class="ph-help"><summary>${icon("help")}How this works</summary><div>${help}</div></details>` : ""}</div>${right ? `<div class="toolbar" style="margin:0">${right}</div>` : ""}</div>`;

// A dropdown for the less-used actions on a page, so each page shows one or two buttons.
// items: menu entries from mi() (and "<hr>" between groups). Handlers attach to the entries as usual.
export const menu = (label, items, { align = "right", primary = false } = {}) =>
  items ? `<details class="dd no-print"><summary class="btn${primary ? " primary" : ""}">${label}${icon("chevd", "dd-c")}</summary><div class="dd-m${align === "left" ? " l" : ""}" role="menu">${items}</div></details>` : "";
export const mi = (attrs, label, { danger = false, href = "" } = {}) =>
  href ? `<a role="menuitem" class="dd-i${danger ? " danger" : ""}" href="${href}" ${attrs}>${label}</a>`
    : `<button type="button" role="menuitem" class="dd-i${danger ? " danger" : ""}" ${attrs}>${label}</button>`;

export const asTag = (c) => (c.as_level ? `<span class="tag as">${esc(c.as_level)}</span>` : "");
export const tierTag = (c) => (c.tier === "POC" ? `<span class="tag poc">POC</span>` : "");
export const detTag = (c) => (multiDet() ? `<span class="tag">${esc(detName(c.detachment_id))}</span>` : "");
export const nameCell = (c) =>
  `<span class="nm"><b>${esc(c.last_name)}</b>${c.first_name ? `<span>${esc(c.first_name)}</span>` : ""}</span>`;
export const cadetLink = (c, text) => `<a href="#/cadet/${c.id}">${text || esc(c.last_name)}</a>`;

// Filter bar for lists of cadets: a name search, and the rest folded into one Filters button that says how many
// are on. state: {q, as, school, status, tier}
const FKEYS = ["tier", "as", "school", "status"];
export function filterBar(cadets, st, extra = "") {
  const levels = AS_LEVELS.filter((a) => cadets.some((c) => c.as_level === a));
  const schools = uniq(cadets.map((c) => c.school).filter(Boolean)).sort();
  const sel = (k, label, all, opts) =>
    `<label class="f">${label}<select data-f="${k}"><option value="">${all}</option>${opts.map(([v, l]) => `<option value="${esc(v)}"${st[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  const on = FKEYS.filter((k) => st[k] !== undefined && st[k]).length;
  return `<div class="toolbar">
    <input type="search" data-f="q" placeholder="Search names" value="${esc(st.q || "")}" aria-label="Search names">
    <details class="dd flt no-print"><summary class="btn${on ? " on" : ""}">Filters${on ? `<i class="flt-n" aria-label="${on} on">${on}</i>` : ""}${icon("chevd", "dd-c")}</summary>
      <div class="dd-m l flt-m" role="group" aria-label="Filters">
        ${sel("tier", "Group", "GMC and POC", [["GMC", "GMC only"], ["POC", "POC only"]])}
        ${levels.length > 1 ? sel("as", "AS level", "All AS levels", levels.map((a) => [a, a])) : ""}
        ${schools.length > 1 ? sel("school", "School", "All schools", schools.map((s) => [s, s])) : ""}
        ${st.status !== undefined ? sel("status", "Status", "Active only", [["all", "Everyone"], ["inactive", "Away this semester"], ["dropped", "Dropped"]]) : ""}
        ${on ? `<button type="button" class="linkbtn" data-fclear>Clear filters</button>` : ""}
      </div></details>
    ${extra}</div>`;
}
export function applyFilter(cadets, st) {
  const q = (st.q || "").trim().toLowerCase();
  return cadets.filter((c) =>
    (!q || (c.last_name + " " + c.first_name).toLowerCase().includes(q)) &&
    (!st.as || c.as_level === st.as) &&
    (!st.tier || c.tier === st.tier) &&
    (!st.school || c.school === st.school) &&
    (st.status === undefined ? true : st.status === "all" ? true : st.status ? c.status === st.status : c.status === "active"));
}
export function wireFilter(root, st, rerender) {
  root.querySelectorAll("[data-f]").forEach((el) => {
    const ev = el.tagName === "INPUT" ? "input" : "change";
    el.addEventListener(ev, () => {
      st[el.dataset.f] = el.value;
      const pos = el.selectionStart;
      rerender();
      const again = root.querySelector(`[data-f="${el.dataset.f}"]`);
      if (again && el.tagName === "INPUT") { again.focus(); try { again.setSelectionRange(pos, pos); } catch {} }
      // A change inside the Filters menu redraws the page; keep the menu open so several can be set in a row.
      if (again && el.closest(".flt")) { again.closest(".flt").open = true; again.focus(); }
    });
  });
  root.querySelector("[data-fclear]")?.addEventListener("click", () => {
    FKEYS.forEach((k) => { if (st[k] !== undefined) st[k] = ""; });
    rerender();
  });
}

// ---------- dialogs ----------
export function readForm(form) {
  const v = {};
  new FormData(form).forEach((x, k) => { if (k in v) v[k] = [].concat(v[k], x); else v[k] = x; });
  form.querySelectorAll("input[type=checkbox][name]").forEach((cb) => { if (!cb.checked && !(cb.name in v)) v[cb.name] = ""; });
  return v;
}
// Opens a form in a dialog. save(values, dialog) runs on submit; the dialog stays open and shows
// the error if save throws. Resolves true when saved, false when cancelled.
export function editDialog(title, bodyHTML, save, { okText = "Save", danger = false, wide = false, onOpen } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    if (wide) d.style.maxWidth = "min(900px,94vw)";
    d.innerHTML = `<form><h2>${esc(title)}</h2>${bodyHTML}<p class="err" data-err hidden></p>
      <div class="acts"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn ${danger ? "danger" : "primary"}" type="submit">${esc(okText)}</button></div></form>`;
    document.body.appendChild(d);
    const form = d.querySelector("form"), err = d.querySelector("[data-err]"), okBtn = form.querySelector("button[type=submit]");
    const done = (v) => { d.close(); d.remove(); resolve(v); };
    d.querySelector("[data-cancel]").onclick = () => done(false);
    d.addEventListener("cancel", (e) => { e.preventDefault(); done(false); });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      okBtn.disabled = true; err.hidden = true;
      try { await save(readForm(form), d); done(true); }
      catch (x) { console.error(x); err.textContent = x.message || String(x); err.hidden = false; }
      finally { okBtn.disabled = false; }
    });
    d.showModal();
    if (onOpen) onOpen(d);
    const first = d.querySelector("[data-focus]") || d.querySelector("input:not([type=hidden]):not([type=checkbox]),select,textarea");
    if (first) first.focus();
  });
}
export const confirmDialog = (title, text, okText = "Delete") =>
  editDialog(title, `<p>${text}</p>`, async () => {}, { okText, danger: true });

// ---------- export ----------
let XLSX;
async function loadXLSX() {
  if (!XLSX) XLSX = await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
  return XLSX;
}
export async function readWorkbook(file, opts = {}) {
  const X = await loadXLSX();
  const wb = X.read(await file.arrayBuffer(), { cellDates: true, cellStyles: false, ...opts });
  return { X, wb };
}
// rows: array of arrays, first row = header
export async function exportRows(baseName, rows, fmt, sheetName = "Sheet1") {
  const name = baseName.replace(/[^\w\- .]+/g, "").trim() || "export";
  if (fmt === "csv") return download(name + ".csv", toCSV(rows), "text/csv");
  const X = await loadXLSX();
  const ws = X.utils.aoa_to_sheet(rows);
  ws["!cols"] = rows[0].map((_, i) => ({ wch: Math.min(40, Math.max(8, ...rows.slice(0, 200).map((r) => String(r[i] == null ? "" : r[i]).length + 2))) }));
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  X.writeFile(wb, name + ".xlsx");
}
// One "Download" menu instead of separate Excel and CSV buttons. extra: more menu entries (e.g. Import).
export const exportButtons = (id, extra = "") =>
  menu("Download", mi(`data-export="${id}" data-fmt="xlsx"`, "Excel spreadsheet (.xlsx)") + mi(`data-export="${id}" data-fmt="csv"`, "CSV file") + (extra ? "<hr>" + extra : ""));

// Group color class for a ranking group / directorate
export const gcol = (groups, g) => "c" + ((groups.indexOf(g) % 8) + 1);
export const meName = () => (S.me ? S.me.display_name : "");
