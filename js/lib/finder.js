// Staff cadet finder. Press "/" (or Ctrl/Cmd+K) on any page, type part of a name, flight or AS year,
// and Enter opens that cadet's profile. With nothing typed it lists recent profiles and the cadets
// whose latest evaluation this semester needs a look.
import { S, need, T, isStaff, inDet, canSeeSensitive, termOf } from "./data.js";
import { esc, by, fmtDay, today } from "./util.js";
import { overallOf, RATING } from "./calc.js";

const key = () => "tigerhq-recent-" + (S.me ? S.me.id : "");
const recent = () => { try { return JSON.parse(localStorage.getItem(key()) || "[]"); } catch { return []; } };
export function noteRecent(id) {
  try { localStorage.setItem(key(), JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 6))); } catch { /* private mode */ }
}

const ICON = `<svg viewBox="0 0 20 20" aria-hidden="true" width="15" height="15"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>`;
export const finderButton = () => `<button class="find" id="findBtn" type="button" title="Find a cadet (press /)">${ICON}<span>Find a cadet</span><kbd>/</kbd></button>`;

let dlg = null;

export async function openFinder() {
  if (!isStaff() || dlg) return;
  dlg = document.createElement("dialog");
  dlg.className = "finder";
  dlg.setAttribute("aria-label", "Find a cadet");
  dlg.innerHTML = `<div class="fd-in">${ICON}<input type="text" placeholder="Name, flight or AS year" aria-label="Find a cadet" autocomplete="off" spellcheck="false" role="combobox" aria-controls="fdList" aria-expanded="true"><kbd>Esc</kbd></div>
    <div class="fd-list" id="fdList" role="listbox"><p class="fd-empty">Loading cadets</p></div>
    <div class="fd-foot"><span><kbd>&uarr;</kbd><kbd>&darr;</kbd> move</span><span><kbd>Enter</kbd> open profile</span><span class="sp"></span><span><kbd>/</kbd> from any page</span></div>`;
  document.body.append(dlg);
  dlg.showModal();
  const d = dlg;
  d.addEventListener("close", () => { d.remove(); if (dlg === d) dlg = null; });
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  const inp = d.querySelector("input"), list = d.querySelector(".fd-list");
  inp.focus();

  await need("cadets", "evaluations", "eval_items", "det_settings", "events");
  if (!d.open) return;
  const items = T("eval_items");
  const cadets = T("cadets").filter((c) => inDet(c.detachment_id));
  // Latest evaluation this semester, per cadet the viewer may see evaluations for.
  const latest = {};
  const starts = {};
  [...T("evaluations")].sort(by((e) => e.eval_date + e.created_at)).forEach((e) => { latest[e.cadet_id] = e; });
  for (const c of cadets) {
    const e = latest[c.id];
    if (!e || !canSeeSensitive(c)) { delete latest[c.id]; continue; }
    const st = (starts[c.detachment_id] ??= termOf(c.detachment_id, today()).start);
    if (e.eval_date < st) delete latest[c.id];
  }
  const hay = Object.fromEntries(cadets.map((c) => [c.id, [c.last_name, c.first_name, c.as_level, c.tier, c.flight && c.flight + " flight", c.squadron, c.directorate].filter(Boolean).join(" ").toLowerCase()]));

  let rows = [], sel = 0;
  const row = (c, q) => {
    const e = latest[c.id], o = e ? overallOf(e, items) : null;
    const name = esc(c.last_name);
    const hi = q && c.last_name.toLowerCase().startsWith(q) ? `<mark>${esc(c.last_name.slice(0, q.length))}</mark>${esc(c.last_name.slice(q.length))}` : name;
    const flags = [
      e && e.follow_up !== "none" ? `<span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${e.follow_up === "significant" ? "Significant" : "Developmental"} follow-up</span>` : "",
      c.status === "dropped" ? `<span class="tag bad">Dropped</span>` : c.status === "inactive" ? `<span class="tag away">Away</span>` : "",
    ].join("");
    return `<a class="fd-r" role="option" href="#/cadet/${c.id}" data-id="${c.id}">
      <i class="fd-dot ${o ? RATING[o].cls : ""}" title="${o ? `Latest evaluation: ${RATING[o].label}, ${esc(fmtDay(e.eval_date))}` : "No evaluation this semester"}"></i>
      <span class="fd-n"><b>${hi}</b>${c.first_name ? `, ${esc(c.first_name)}` : ""}</span>
      <span class="fd-m">${[c.as_level, c.flight && c.flight + " Flt", c.squadron].filter(Boolean).map(esc).join(" · ")}</span>
      <span class="fd-t">${flags}</span></a>`;
  };
  const group = (title, list, q) => (list.length ? `<div class="fd-g">${esc(title)}</div>` + list.map((c) => row(c, q)).join("") : "");

  const draw = () => {
    const raw = inp.value.trim().toLowerCase().replace(/^c\//, "").replace(/,/g, " ");
    const toks = raw.split(/\s+/).filter(Boolean);
    let html = "";
    if (!toks.length) {
      const byId = Object.fromEntries(cadets.map((c) => [c.id, c]));
      const rec = recent().map((id) => byId[id]).filter(Boolean);
      const rank = { red: 0, yellow: 1, green: 2 };
      const look = cadets.filter((c) => c.status === "active" && latest[c.id] && (latest[c.id].follow_up !== "none" || ["red", "yellow"].includes(overallOf(latest[c.id], items))))
        .sort((a, b) => (rank[overallOf(latest[a.id], items)] ?? 3) - (rank[overallOf(latest[b.id], items)] ?? 3) || (latest[b.id].eval_date > latest[a.id].eval_date ? 1 : -1))
        .slice(0, 8);
      rows = [...rec, ...look.filter((c) => !rec.includes(c))];
      html = group("Recently opened", rec) + group("Latest evaluation needs a look", look.filter((c) => !rec.includes(c)));
      if (!rows.length) html = `<p class="fd-empty">Start typing a cadet's name.</p>`;
    } else {
      const q = toks[0];
      rows = cadets.filter((c) => toks.every((t) => hay[c.id].includes(t)))
        .sort((a, b) => {
          const s = (c) => (c.last_name.toLowerCase().startsWith(q) ? 0 : (c.first_name || "").toLowerCase().startsWith(q) ? 1 : 2) + (c.status === "active" ? 0 : 3);
          return s(a) - s(b) || (a.last_name + a.first_name).localeCompare(b.last_name + b.first_name);
        }).slice(0, 30);
      html = rows.length ? rows.map((c) => row(c, q)).join("") : `<p class="fd-empty">No cadet matches &ldquo;${esc(inp.value.trim())}&rdquo;.</p>`;
    }
    list.innerHTML = html;
    sel = 0; mark();
  };
  const opts = () => [...list.querySelectorAll(".fd-r")];
  const mark = () => opts().forEach((a, i) => { a.setAttribute("aria-selected", i === sel ? "true" : "false"); if (i === sel) a.scrollIntoView({ block: "nearest" }); });
  const open = (id) => { d.close(); location.hash = "#/cadet/" + id; };

  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", (e) => {
    const n = opts().length;
    if (e.key === "ArrowDown" && n) { e.preventDefault(); sel = (sel + 1) % n; mark(); }
    else if (e.key === "ArrowUp" && n) { e.preventDefault(); sel = (sel - 1 + n) % n; mark(); }
    else if (e.key === "Enter" && n) { e.preventDefault(); open(opts()[sel].dataset.id); }
  });
  list.addEventListener("click", (e) => { const a = e.target.closest(".fd-r"); if (a) { e.preventDefault(); open(a.dataset.id); } });
  list.addEventListener("mousemove", (e) => { const a = e.target.closest(".fd-r"); if (!a) return; const i = opts().indexOf(a); if (i !== sel) { sel = i; opts().forEach((x, j) => x.setAttribute("aria-selected", j === sel ? "true" : "false")); } });
  draw();
}

// "/" or Ctrl/Cmd+K anywhere (except while typing) opens the finder.
document.addEventListener("keydown", (e) => {
  if (!isStaff() || dlg) return;
  const typing = e.target.closest && e.target.closest("input,textarea,select,[contenteditable]");
  if ((e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
    e.preventDefault();
    openFinder();
  }
});
document.addEventListener("click", (e) => { if (e.target.closest("#findBtn")) openFinder(); });
