// Search & go. Press "/" (or Ctrl/Cmd+K) on any page, or the search button, and type: pages, Tiger terms,
// events in the next three weeks, your taskings, positions on the org chart, resources, and for staff cadets.
// Enter opens the highlighted one. With nothing typed it shows what's coming up, and for staff the cadets
// they opened recently and the ones whose latest evaluation this semester needs a look.
import { S, need, T, isStaff, isMember, inDet, canSeeSensitive, termOf, defaultDet } from "./data.js";
import { esc, by, fmtDay, today, addDays, weekStart, parseDay } from "./util.js";
import { overallOf, RATING } from "./calc.js";
import { TERMS } from "./terms.js";
import { icon } from "./icons.js";
import { DOW, opordFor, eventsOf, safeUrl } from "./portal.js";
import { orgTree, orgOf, taskingsOf, myTurn, imDoing, isMine, isOpen, statusOf } from "./jobs.js";

const key = () => "tigerhq-recent-" + (S.me ? S.me.id : "");
const recent = () => { try { return JSON.parse(localStorage.getItem(key()) || "[]"); } catch { return []; } };
export function noteRecent(id) {
  try { localStorage.setItem(key(), JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 6))); } catch { /* private mode */ }
}

// The pages this person can open. Set by app.js, which owns the page list.
let pagesFn = () => [];
export const setPages = (fn) => { pagesFn = fn; };

const low = (...xs) => xs.filter(Boolean).join(" ").toLowerCase();
const dayLabel = (d) => { const n = Math.round((parseDay(d) - parseDay(today())) / 864e5); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${DOW[parseDay(d).getDay()]} ${fmtDay(d)}`; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const hi = (s, q) => {
  const i = q ? s.toLowerCase().indexOf(q) : -1;
  return i < 0 ? esc(s) : `${esc(s.slice(0, i))}<mark>${esc(s.slice(i, i + q.length))}</mark>${esc(s.slice(i + q.length))}`;
};

// ---------- what can be found ----------
const pageItems = () => pagesFn().map((p) => ({ ic: p.icon, name: p.label, meta: p.where, href: p.href, hay: low(p.label, p.where, p.kw) }));
const termItems = () => Object.entries(TERMS).map(([k, [full]]) => ({ ic: "book", name: k, meta: full === k ? "Tiger term" : full, href: `#/terms?t=${encodeURIComponent(k)}`, hay: low(k, full) }));
// This week and the next two: the OPORD's events once it's out, the master schedule before that.
function eventItems() {
  const det = defaultDet(), now = today(), out = [];
  for (let w = 0; w < 3; w++) {
    const ws = addDays(weekStart(now), 7 * w), we = addDays(ws, 6), o = opordFor(det, ws);
    if (o && (o.published || isStaff())) {
      for (const e of eventsOf(o)) if (e.event_date && e.event_date >= now && e.event_date <= we)
        out.push({ ic: "cal", name: e.name || "Untitled event", meta: [dayLabel(e.event_date), e.time_text, e.location].filter(Boolean).join(" · "), href: `#/opord/${o.id}`, date: e.event_date, hay: low(e.name, e.location, e.kind, e.uod) });
    } else {
      for (const x of T("schedule_items")) if (x.detachment_id === det && x.event_date >= now && x.event_date >= ws && x.event_date <= we)
        out.push({ ic: "cal", name: x.name || "Untitled", meta: dayLabel(x.event_date) + (x.opord != null ? ` · OPORD ${x.opord}` : ""), href: `#/calendar?w=${weekStart(x.event_date)}`, date: x.event_date, hay: low(x.name) });
    }
  }
  return out.sort(by((x) => x.date));
}
const taskItems = () => (S.missing.jobs ? [] : taskingsOf(defaultDet()).filter((t) => isOpen(t) && (myTurn(t) || imDoing(t) || isMine(t)))
  .map((t) => ({ ic: "clip", name: t.title, meta: [t.kind === "rff" ? "RFF" : "Tasking", statusOf(t).label, t.due && `due ${fmtDay(t.due)}`].filter(Boolean).join(" · "), href: `#/tasking/${t.id}`, hay: low(t.title, t.from_name, t.kind === "rff" && "rff") })));
// Positions on the org chart, found by title or by who holds them.
const personItems = () => (S.missing.jobs ? [] : orgTree(orgOf(defaultDet())).flat.map((n) => {
  const who = n.holders.map((h) => h.label).filter(Boolean), cid = (n.holders.find((h) => h.cadet_id) || {}).cadet_id;
  return { ic: "person", name: n.title, meta: who.join(", ") || "Open", href: cid ? `#/org?find=${encodeURIComponent(cid)}` : "#/org", hay: low(n.title, ...who) };
}));
const resItems = () => (S.missing.portal ? [] : T("resources").filter((r) => r.detachment_id === defaultDet())
  .map((r) => ({ ic: "link", name: r.title, meta: [r.category, host(r.url)].filter(Boolean).join(" · "), href: safeUrl(r.url), ext: true, hay: low(r.title, r.note, r.category) })));

// Staff: cadets, with a dot for their latest evaluation this semester.
function cadetItems() {
  const items = T("eval_items"), latest = {}, starts = {};
  const cadets = T("cadets").filter((c) => inDet(c.detachment_id));
  [...T("evaluations")].sort(by((e) => e.eval_date + e.created_at)).forEach((e) => { latest[e.cadet_id] = e; });
  const rank = { red: 0, yellow: 1, green: 2 };
  return cadets.map((c) => {
    let e = latest[c.id];
    if (e && (!canSeeSensitive(c) || e.eval_date < (starts[c.detachment_id] ??= termOf(c.detachment_id, today()).start))) e = null;
    const o = e ? overallOf(e, items) : null;
    const tags = [
      e && e.follow_up !== "none" ? `<span class="tag ${e.follow_up === "significant" ? "bad" : "warn"}">${e.follow_up === "significant" ? "Significant" : "Developmental"} follow-up</span>` : "",
      c.status === "dropped" ? `<span class="tag bad">Dropped</span>` : c.status === "inactive" ? `<span class="tag away">Away</span>` : "",
    ].join("");
    return {
      id: c.id, name: c.last_name, first: c.first_name, href: `#/cadet/${c.id}`, tags,
      meta: [c.as_level, c.flight && c.flight + " Flt", c.squadron].filter(Boolean).join(" · "),
      dot: o && RATING[o] ? RATING[o].cls : "", dotTitle: o && RATING[o] ? `Latest evaluation: ${RATING[o].label}, ${fmtDay(e.eval_date)}` : "No evaluation this semester",
      hay: low(c.last_name, c.first_name, c.as_level, c.tier, c.flight && c.flight + " flight", c.squadron, c.directorate),
      active: c.status === "active", last: c.last_name.toLowerCase(), firstLow: (c.first_name || "").toLowerCase(),
      look: c.status === "active" && !!e && (e.follow_up !== "none" || o === "red" || o === "yellow"), rank: rank[o] ?? 3, date: e ? e.eval_date : "",
    };
  });
}

let dlg = null;

export async function openFinder() {
  if (!S.me || !isMember() || dlg) return;
  const staff = isStaff();
  dlg = document.createElement("dialog");
  dlg.className = "finder";
  dlg.setAttribute("aria-label", "Search and go");
  dlg.innerHTML = `<div class="fd-in">${icon("search")}<input type="text" placeholder="${staff ? "A cadet, page, event or term" : "A page, event, person or term"}" aria-label="Search" autocomplete="off" spellcheck="false" role="combobox" aria-controls="fdList" aria-expanded="true" aria-autocomplete="list"><kbd>Esc</kbd></div>
    <div class="fd-list" id="fdList" role="listbox" aria-label="Results"></div>
    <div class="fd-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span class="sp"></span><span><kbd>/</kbd> from any page</span></div>`;
  document.body.append(dlg);
  dlg.showModal();
  const d = dlg;
  d.addEventListener("close", () => { d.remove(); if (dlg === d) dlg = null; });
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  const inp = d.querySelector("input"), list = d.querySelector(".fd-list");
  inp.focus();

  let ready = false, cur = [], sel = 0;
  let src = { pages: pageItems(), terms: termItems(), events: [], tasks: [], people: [], res: [], cadets: [] };
  const ORDER = staff
    ? [["cadets", "Cadets", 8], ["pages", "Pages", 5], ["people", "Org chart", 4], ["tasks", "Taskings", 4], ["events", "Events", 4], ["terms", "Tiger terms", 4], ["res", "Resources", 4]]
    : [["pages", "Pages", 5], ["people", "Org chart", 5], ["events", "Events", 4], ["tasks", "Taskings", 4], ["terms", "Tiger terms", 4], ["res", "Resources", 4]];

  const row = (it, q, i) => `<a class="fd-r" role="option" id="fd-${i}" href="${esc(it.href)}" data-i="${i}"${it.ext ? ' target="_blank" rel="noopener"' : ""}>
      ${it.dot != null ? `<i class="fd-dot ${it.dot}" title="${esc(it.dotTitle)}"></i>` : icon(it.ic || "dots", "fd-ic")}
      <span class="fd-n">${hi(it.name, q)}${it.first ? `, ${esc(it.first)}` : ""}</span>
      <span class="fd-m">${esc(it.meta || "")}</span>${it.tags ? `<span class="fd-t">${it.tags}</span>` : ""}</a>`;
  const opts = () => [...list.querySelectorAll(".fd-r")];
  const mark = () => {
    opts().forEach((a, i) => { a.setAttribute("aria-selected", i === sel ? "true" : "false"); if (i === sel) a.scrollIntoView({ block: "nearest" }); });
    if (cur.length) inp.setAttribute("aria-activedescendant", "fd-" + sel); else inp.removeAttribute("aria-activedescendant");
  };
  const score = (it, q) => { const n = it.name.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2; };
  const cadetHits = (toks) => {
    const q = toks[0];
    return src.cadets.filter((x) => toks.every((t) => x.hay.includes(t))).sort((a, b) => {
      const s = (x) => (x.last.startsWith(q) ? 0 : x.firstLow.startsWith(q) ? 1 : 2) + (x.active ? 0 : 3);
      return s(a) - s(b) || (a.name + a.first).localeCompare(b.name + b.first);
    });
  };

  const draw = () => {
    const toks = inp.value.trim().toLowerCase().replace(/^c\//, "").replace(/,/g, " ").split(/\s+/).filter(Boolean);
    let html = "";
    cur = [];
    const group = (title, items, q = "") => {
      if (!items.length) return;
      html += `<div class="fd-g" role="presentation">${esc(title)}</div>` + items.map((it) => row(it, q, cur.push(it) - 1)).join("");
    };
    if (!toks.length) {
      if (staff) {
        const byId = Object.fromEntries(src.cadets.map((x) => [x.id, x]));
        const rec = recent().map((id) => byId[id]).filter(Boolean);
        group("Recently opened", rec);
        group("Latest evaluation needs a look", src.cadets.filter((x) => x.look && !rec.includes(x)).sort((a, b) => a.rank - b.rank || b.date.localeCompare(a.date)).slice(0, 6));
      }
      group("Coming up", src.events.slice(0, staff ? 3 : 4));
      if (!staff) { group("Your taskings", src.tasks.slice(0, 4)); group("Pages", src.pages.slice(0, 6)); }
      if (!cur.length) html = `<p class="fd-empty">${ready ? "Type a name, a page or a word." : "Loading"}</p>`;
    } else {
      const q = toks[0];
      for (const [k, title, max] of ORDER) {
        const hits = k === "cadets" ? cadetHits(toks) : src[k].filter((it) => toks.every((t) => it.hay.includes(t))).sort((a, b) => score(a, q) - score(b, q));
        group(title, hits.slice(0, max), q);
      }
      if (!cur.length) html = `<p class="fd-empty">${ready ? `Nothing matches &ldquo;${esc(inp.value.trim())}&rdquo;.` : "Loading"}</p>`;
    }
    list.innerHTML = html;
    sel = 0; mark();
  };
  const go = (it) => { d.close(); if (it.ext) window.open(it.href, "_blank", "noopener"); else location.hash = it.href; };

  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", (e) => {
    const n = cur.length;
    if (e.key === "ArrowDown" && n) { e.preventDefault(); sel = (sel + 1) % n; mark(); }
    else if (e.key === "ArrowUp" && n) { e.preventDefault(); sel = (sel - 1 + n) % n; mark(); }
    else if (e.key === "Enter" && n) { e.preventDefault(); go(cur[sel]); }
  });
  list.addEventListener("click", (e) => {
    const a = e.target.closest(".fd-r");
    if (!a) return;
    const it = cur[+a.dataset.i];
    if (it.ext) { d.close(); return; } // the link opens in a new tab by itself
    e.preventDefault(); go(it);
  });
  list.addEventListener("mousemove", (e) => {
    const a = e.target.closest(".fd-r");
    if (!a || +a.dataset.i === sel) return;
    sel = +a.dataset.i;
    opts().forEach((x, j) => x.setAttribute("aria-selected", j === sel ? "true" : "false"));
    inp.setAttribute("aria-activedescendant", "fd-" + sel);
  });
  draw();

  try {
    await need("opords", "opord_events", "schedule_items", "taskings", "org_positions", "resources", "det_settings", ...(staff ? ["cadets", "evaluations", "eval_items"] : []));
  } catch (e) { console.error(e); }
  if (!d.open) return;
  src = { ...src, pages: pageItems(), events: eventItems(), tasks: taskItems(), people: personItems(), res: resItems(), cadets: staff ? cadetItems() : [] };
  ready = true;
  draw();
}

// "/" or Ctrl/Cmd+K anywhere (except while typing or in another dialog) opens Search & go.
document.addEventListener("keydown", (e) => {
  if (!S.me || !isMember() || dlg || document.querySelector("dialog[open]")) return;
  const typing = e.target.closest && e.target.closest("input,textarea,select,[contenteditable]");
  if ((e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
    e.preventDefault();
    openFinder();
  }
});
