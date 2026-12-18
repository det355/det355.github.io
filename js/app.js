// App shell: sign-in, the menu (a sidebar on laptops; a tab bar and a drawer on phones), and routing.
import { CONFIG } from "./config.js";
import { sb, S, T, need, loadMe, signIn, signOut, resetCache, authLost, isStaff, isAdmin, isMember, onDuty, multiDet, setDet, defaultDet, ROLE_LABEL, TEST_MODE, setTestMode } from "./lib/data.js";
import { esc, $, today } from "./lib/util.js";
import { openFinder, setPages } from "./lib/finder.js";
import { jobsAccess } from "./lib/jobs.js";
import { needsMe } from "./lib/needs.js";
import { DUTY_TABLES, dutyName } from "./lib/duties.js";
import { icon } from "./lib/icons.js";
import { MARK, SHARK } from "./lib/art.js";
import { maybeTour, startTour, closeTour } from "./lib/tour.js";
import "./lib/tip.js"; // info popovers, and on touch screens a tap shows what hovering would

// The places in the menu. Every page belongs to one; a place with more than one page shows them as tabs.
const SECTIONS = {
  today: { label: "Today", icon: "today", home: "" },
  todo: { label: "To-do", icon: "todo", home: "todo" },
  cal: { label: "Calendar", icon: "cal", home: "calendar" },
  wing: { label: "Wing", icon: "wing", home: "org" },
  jobs: { label: "Taskings", icon: "clip", home: "poam" },
  staff: { get label() { return isStaff() ? "Staff tools" : dutyName(); }, icon: "grid", home: "staff" },
  me: { label: "My record", icon: "me", home: "me" },
  settings: { label: "Settings", icon: "gear", home: "import" },
  terms: { label: "Tiger terms", icon: "book", home: "terms" },
};
// who: "member" anyone with a role, "linked" accounts tied to a cadet, "jobs" staff and cadets with a job
// on the org chart, "att" staff and cadets taking their flight's attendance this week, "admin", "any" signed in
// at all; left out = staff (POC, cadre, admins).
// kw: other words people search for, used by Search & go.
const isRff = (r) => T("taskings").find((t) => t.id === r.args[0])?.kind === "rff" && jobsAccess();
const ROUTES = {
  "": { mod: "today", sec: "today", label: "Today", who: "member", kw: "home next up waiting" },
  todo: { mod: "todo", sec: "todo", label: "My to-do", who: "member", kw: "suspenses taskings my jobs waiting on me" },
  tasks: { mod: "tasks", sec: "todo", label: () => (isStaff() ? "Posts & tracker" : "My posts"), who: "member", kw: "posts announcements suspense tracker staff to-do new post" },
  calendar: { mod: "calendar", sec: "cal", label: "Calendar", who: "member", kw: "this week semester master schedule sign-ups signups uod events dates plan" },
  opord: { mod: "opord", sec: "cal", parent: "calendar", find: "OPORDs", who: "member", kw: "operations order weekly week brief" },
  week: { to: "calendar" }, // This week and the master schedule are the Calendar's two views now
  schedule: { to: "calendar?view=semester" },
  org: { mod: "org", sec: "wing", label: "Org chart", who: "member", kw: "positions chain of command jobs" },
  flights: { mod: "flights", sec: "wing", label: "Flights", who: "member", kw: "flight positions flt/cc guidon" },
  resources: { mod: "resources", sec: "wing", label: "Resources", who: "member", kw: "links documents forms handbook" },
  roster: { mod: "roster", sec: "wing", label: "People", kw: "roster cadets people list" },
  cadet: { mod: "cadet", sec: "wing", parent: "roster" },
  poam: { mod: "poam", sec: "jobs", label: "By office", who: "jobs", kw: "poams plan of action milestones offices" },
  rff: { mod: "rffs", sec: "jobs", label: "RFFs", who: "jobs", kw: "request for forces volunteers" },
  tasking: { mod: "tasking", sec: (r) => (isRff(r) ? "jobs" : "todo"), parent: (r) => (isRff(r) ? "rff" : "todo"), who: "member" },
  jobs: { to: "todo" }, // the old My jobs page is part of To-do now
  staff: { mod: "dashboard", sec: "staff", label: "Overview", icon: "grid", kw: "staff dashboard" },
  attendance: { mod: "attendance", sec: "staff", label: "Attendance", icon: "att", who: "att", kw: "pt llab take attendance excused acco dacco ptl flight" },
  evals: { mod: "evals", sec: "staff", label: "Evaluations", icon: "eval", kw: "feedback ratings form 2 form2s leadership attribute assessment ola competencies" },
  // A Form 2: staff fill them out from Evaluations; a cadet opens their own from My record.
  form2: { mod: "form2", sec: () => (isStaff() ? "staff" : "me"), parent: () => (isStaff() ? "evals" : "me"), who: "member" },
  pfra: { mod: "pfra", sec: "staff", label: "Fitness (PFRA)", icon: "fit", kw: "pfra physical fitness readiness assessment test pfa scores" },
  rankings: { mod: "rankings", sec: "staff", label: "Rankings", icon: "rank", kw: "rank order merit" },
  discipline: { mod: "discipline", sec: "staff", label: "Discipline", icon: "disc", kw: "loc conduct" },
  inspections: { mod: "inspections", sec: "staff", label: "Inspections", icon: "insp", kw: "uniform ocps blues" },
  meeting: { mod: "meeting", sec: "staff", label: "Staff meeting", icon: "meet", kw: "agenda minutes" },
  me: { mod: "record", sec: "me", label: "My record", who: "linked", kw: "attendance pfra evaluations feedback inspections profile me" },
  account: { mod: "account", sec: "me", label: "Password", who: "any", kw: "change password" },
  import: { mod: "import", sec: "settings", label: "Import", kw: "upload spreadsheet excel csv" },
  admin: { mod: "admin", sec: "settings", label: "Admin", who: "admin", kw: "accounts users logins roles units detachments evaluation items" },
  duties: { mod: "duties", sec: "settings", label: "To-do owners", kw: "assign attendance roster rotation opord inspections directorate a1 a3 owners standing duties" },
  tours: { mod: "tours", sec: "settings", label: "Welcome tour", kw: "walkthrough walk through onboarding new account help gmc poc tour" },
  terms: { mod: "terms", sec: "terms", label: "Tiger terms", who: "member", kw: "glossary acronyms words" },
};

const view = document.getElementById("view");
const SKELETON = `<div class="sk" aria-busy="true" aria-label="Loading"><i class="sk-h"></i><i class="sk-s"></i><div class="sk-g"><i class="sk-b"></i><i class="sk-b"></i></div></div>`;
const UNIT_SHORT = [CONFIG.UNIT_LINE.replace(/^AFROTC\s+Detachment\s+/i, "Det "), CONFIG.MOTTO.replace(/^The\s+/i, "")].filter(Boolean).join(" · ");
// The unit patch heads the menu on every page, and the sign-in page.
const PATCH = (cls) => `<img class="${cls}" src="img/unit-patch.png" alt="" width="522" height="600">`;
const BRAND = `<a class="brand" href="#/">${PATCH("patch")}<span><b>${esc(CONFIG.SITE_NAME)}</b><small>${esc(UNIT_SHORT)}</small></span></a>`;
// Tab titles end with the site's name; on the test database they start with TEST.
const SITE = TEST_MODE ? `TEST · ${CONFIG.SITE_NAME}` : CONFIG.SITE_NAME;
document.title = SITE;
// The test database gets a striped bar on every page, sign-in included, so nobody takes it for the real site.
if (TEST_MODE) {
  document.body.classList.add("testdb");
  document.body.insertAdjacentHTML("afterbegin", `<div class="testbar" role="status"><span><b>Test database</b><span class="tb-x">Made-up data. Nothing here touches the real site.</span><button type="button" data-realdb>Back to the real site</button></span></div>`);
  document.querySelector("[data-realdb]").onclick = () => setTestMode(false);
}
$("#footUnit").innerHTML = `<b>${esc(CONFIG.SITE_NAME)}</b> · ${esc(CONFIG.UNIT_LINE)}`;

// "#/flights?f=A%26B" is the flights page with f = "A&B": the query is split before anything is decoded.
function route() {
  const h = location.hash.replace(/^#\/?/, ""), i = h.indexOf("?");
  const dec = (x) => { try { return decodeURIComponent(x); } catch { return x; } };
  const parts = (i < 0 ? h : h.slice(0, i)).split("/").filter(Boolean).map(dec);
  return { name: parts[0] || "", args: parts.slice(1), query: new URLSearchParams(i < 0 ? "" : h.slice(i + 1)) };
}

function allowed(p) {
  switch (p.who) {
    case "any": return !!S.me;
    case "admin": return isAdmin();
    case "member": return isMember();
    case "linked": return isMember() && !!S.me.cadet_id;
    case "jobs": return isMember() && jobsAccess();
    case "att": return isStaff() || onDuty();
    default: return isStaff();
  }
}
const secOf = (p, r) => (typeof p.sec === "function" ? p.sec(r) : p.sec);
const labelOf = (p) => (typeof p.label === "function" ? p.label() : p.label);
function homeOf(key) {
  if (key === "me") return S.me && S.me.cadet_id ? "me" : "account";
  if (key === "settings") return isAdmin() ? "admin" : "import";
  return SECTIONS[key].home;
}

// Search & go lists the pages this person can open.
setPages(() => Object.entries(ROUTES)
  .filter(([, p]) => p.mod && (p.label || p.find) && typeof p.sec === "string" && allowed(p))
  .map(([k, p]) => ({ label: labelOf(p) || p.find, where: SECTIONS[p.sec].label, href: "#/" + k, icon: p.icon || SECTIONS[p.sec].icon, kw: p.kw || "" })));

// ---------- the To-do count: the same list as "Waiting on you" on Today ----------
// (taskings waiting on you, suspenses and staff to-dos due within a week, and for staff attendance not taken yet)
// It's worked out again only when a table it might read has been loaded since, or a page says it changed.
let badge = { key: "", n: 0 };
function refreshBadge(force) {
  const key = S.me && isMember() ? [S.me.id, defaultDet(), today(), ...Object.entries(S.at).flat()].join("|") : "";
  if (force === true || key !== badge.key) badge = { key, n: key ? needsMe(defaultDet()).length : 0 };
  const n = badge.n;
  document.querySelectorAll("[data-badge]").forEach((a) => {
    a.querySelector(".bd")?.remove();
    if (n) a.insertAdjacentHTML("beforeend", `<i class="bd" aria-label="${n} need${n === 1 ? "s" : ""} you">${n > 99 ? "99+" : n}</i>`);
  });
}
document.addEventListener("jobs-changed", () => refreshBadge(true));

// ---------- the menu ----------
const roleLine = () => {
  const det = S.dets.find((d) => d.id === S.me.detachment_id);
  return [ROLE_LABEL[S.me.role] || S.me.role, det && `Det ${det.code}`].filter(Boolean).join(" · ");
};
const initial = () => (String(S.me.display_name || "?").replace(/^C\//i, "").trim().split(/\s+/).pop()[0] || "?").toUpperCase();
const navLink = (href, ic, label, on, attrs = "") => `<a href="${href}"${on ? ' aria-current="page"' : ""}${attrs}>${icon(ic)}<span>${esc(label)}</span></a>`;

function shell() {
  const member = !!S.me && isMember();
  document.body.classList.toggle("bare", !member);
  for (const id of ["side", "top", "tabbar", "foot"]) $("#" + id).hidden = !member;
  if (!member) { $("#tabs").hidden = true; closeDrawer(); return; }
  const r = route(), def = ROUTES[r.name] && ROUTES[r.name].mod ? ROUTES[r.name] : ROUTES[""];
  const sec = secOf(def, r);
  const had = document.activeElement?.id; // the menu is drawn again below: focus stays on the same control
  const parent = typeof def.parent === "function" ? def.parent(r) : def.parent;
  const active = parent || r.name;
  document.title = `${labelOf(def) || (parent && labelOf(ROUTES[parent])) || SECTIONS[sec].label} · ${SITE}`;

  const main = ["today", "todo", "cal", "wing", ...(jobsAccess() ? ["jobs"] : [])];
  const staffPages = Object.entries(ROUTES).filter(([, p]) => p.sec === "staff" && allowed(p));
  const more = [...(S.me.cadet_id ? ["me"] : []), ...(isStaff() ? ["settings"] : []), "terms"];
  const detSel = multiDet()
    ? `<select id="detSel" aria-label="Detachment"><option value="all"${S.det === "all" ? " selected" : ""}>All detachments</option>${S.dets.map((d) => `<option value="${d.id}"${String(d.id) === S.det ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select>`
    : "";
  $("#side").innerHTML = `${BRAND}
    <button class="find" id="findBtn" type="button" aria-keyshortcuts="/">${icon("search")}<span>Search &amp; go</span><kbd>/</kbd></button>
    <nav class="nav-g" aria-label="Main">${main.map((k) => navLink("#/" + homeOf(k), SECTIONS[k].icon, SECTIONS[k].label, k === sec, k === "todo" ? " data-badge" : "")).join("")}</nav>
    ${staffPages.length ? `<div class="nav-h" id="navStaff">${esc(SECTIONS.staff.label)}</div><nav class="nav-g" aria-labelledby="navStaff">${staffPages.map(([k, p]) => navLink("#/" + k, p.icon, p.label, k === active)).join("")}</nav>` : ""}
    <div class="side-sp"></div>
    <div class="side-foot">
      <nav class="nav-g" aria-label="More">${more.map((k) => navLink("#/" + homeOf(k), SECTIONS[k].icon, SECTIONS[k].label, k === sec)).join("")}</nav>
      ${detSel}
      ${who(`<button class="me" id="meBtn" type="button" aria-haspopup="menu" aria-expanded="false">`, `${icon("dots")}</button>`)}
      ${who(`<div class="me me-id">`, `</div>`)}
      <div class="nav-g side-acts"><button type="button" data-tour>${icon("help")}<span>Welcome tour</span></button><a href="#/account">${icon("key")}<span>Change password</span></a><button type="button" data-signout>${icon("logout")}<span>Sign out</span></button></div>
    </div>`;

  $("#top").innerHTML = `${BRAND}<button class="ib" id="findTop" type="button" aria-label="Search and go">${icon("search")}</button>`;
  const bar = ["today", "todo", "cal", "wing"];
  $("#tabbar").innerHTML = bar.map((k) => `<a href="#/${homeOf(k)}"${k === sec ? ' aria-current="page"' : ""}${k === "todo" ? " data-badge" : ""}>${icon(SECTIONS[k].icon)}<span>${SECTIONS[k].label}</span></a>`).join("")
    + `<button type="button" id="meTab" aria-controls="side" aria-expanded="${document.body.classList.contains("drawer")}"${bar.includes(sec) ? "" : ' aria-current="page"'}>${icon("me")}<span>Me</span></button>`;

  // The open place's pages, as tabs. Staff tools are each in the sidebar, so their tabs show on phones only.
  const pages = Object.entries(ROUTES).filter(([, p]) => p.mod && p.label && p.sec === sec && allowed(p));
  const tabs = $("#tabs");
  tabs.hidden = pages.length < 2;
  tabs.classList.toggle("on-phone", sec === "staff");
  tabs.setAttribute("aria-label", `${SECTIONS[sec].label} pages`);
  tabs.innerHTML = pages.map(([k, p]) => `<a href="#/${k}"${k === active ? ' aria-current="page"' : ""}>${esc(labelOf(p))}</a>`).join("");
  if (had && document.activeElement === document.body) document.getElementById(had)?.focus();
  refreshBadge();
}

// Who's signed in, at the foot of the sidebar: a button that opens the account menu on a laptop; on a phone
// (CSS shows one or the other) a plain label, since the drawer lists the menu's actions under it.
const who = (open, close) => `${open}<span class="av" aria-hidden="true">${esc(initial())}</span><div><b>${esc(S.me.display_name)}</b><small>${esc(roleLine())}</small></div>${close}`;

// The account menu and the phone drawer hand focus back to the button that opened them when they close
// (back = true, or focus was inside them), not when focus has moved to something else that was clicked.
const menuEl = () => document.getElementById("menu");
function closeMenu(back) {
  const m = menuEl();
  if (!m) return;
  back ||= m.contains(document.activeElement);
  m.remove();
  $("#meBtn")?.setAttribute("aria-expanded", "false");
  if (back) $("#meBtn")?.focus();
}
function openMenu() {
  const det = S.dets.find((d) => d.id === S.me.detachment_id);
  const m = document.createElement("div");
  m.className = "menu"; m.id = "menu"; m.setAttribute("role", "menu"); m.setAttribute("aria-label", "Your account");
  m.innerHTML = `<div class="mh"><b>${esc(S.me.display_name)}</b>${esc(S.me.username)} · ${esc(ROLE_LABEL[S.me.role] || S.me.role)}${det ? ` · Det ${esc(det.code)}` : ""}${S.me.all_detachments ? " · all detachments" : ""}${S.me.staff_group ? `<br>Group: ${esc(S.me.staff_group)}` : ""}</div>
    <button type="button" role="menuitem" data-tour>${icon("help")}Welcome tour</button><a href="#/account" role="menuitem">${icon("key")}Change password</a><button type="button" role="menuitem" data-signout>${icon("logout")}Sign out</button>`;
  document.body.appendChild(m);
  $("#meBtn")?.setAttribute("aria-expanded", "true");
  m.querySelector("[role=menuitem]").focus();
}
function openDrawer() {
  document.body.classList.add("drawer");
  $("#meTab")?.setAttribute("aria-expanded", "true");
  $("#side .nav-g a")?.focus();
}
function closeDrawer(back) {
  if (!document.body.classList.contains("drawer")) return;
  back ||= $("#side").contains(document.activeElement);
  document.body.classList.remove("drawer");
  $("#meTab")?.setAttribute("aria-expanded", "false");
  if (back) $("#meTab")?.focus();
}

document.addEventListener("click", (e) => {
  const t = e.target;
  if (t.closest(".skip")) { e.preventDefault(); view.focus(); return; } // "#view" in the address would be read as a page
  if (t.closest("#meBtn")) { menuEl() ? closeMenu() : openMenu(); return; }
  if (menuEl() && !t.closest("#menu")) closeMenu(document.activeElement === document.body);
  if (t.closest("[data-tour]")) { closeMenu(); closeDrawer(); startTour(); return; }
  if (t.closest("[data-signout]")) { closeMenu(); closeDrawer(); closeTour(); signOut().then(() => { location.hash = "#/"; render(); }); return; }
  if (t.closest("#meTab")) { document.body.classList.contains("drawer") ? closeDrawer() : openDrawer(); return; }
  if (t.closest("#scrim")) { closeDrawer(true); return; }
  if (t.closest("#findBtn,#findTop")) { closeDrawer(); openFinder(); return; }
  if (t.closest("#side a[href], #menu a[href]")) { closeDrawer(true); closeMenu(true); }
  // table rows and chart marks that link somewhere
  const row = t.closest("[data-href]");
  if (row && !t.closest("a,button,input,select,textarea,label")) location.hash = row.dataset.href;
});
// Dropdown menus: one open at a time; they close on a click outside, on choosing an entry, or on Escape.
document.addEventListener("click", (e) => {
  document.querySelectorAll("details.dd[open]").forEach((d) => { if (!d.contains(e.target) || e.target.closest(".dd-i")) d.open = false; });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (menuEl()) { closeMenu(true); return; }
    if (document.body.classList.contains("drawer")) { closeDrawer(true); return; }
    document.querySelectorAll("details.dd[open]").forEach((d) => { d.open = false; d.querySelector("summary").focus(); });
  }
  if (e.key === "Enter" && e.target.matches("tr[data-href]")) location.hash = e.target.dataset.href;
});
document.addEventListener("change", (e) => {
  if (e.target.id === "detSel") { setDet(e.target.value); render(); }
});

// ---------- signed out ----------
function loginView() {
  const words = esc(CONFIG.SITE_NAME).split(" ");
  view.innerHTML = `<div class="gate">
    <section class="gate-art" aria-hidden="true">
      <div class="unit"><span class="mk">${MARK}</span>${esc(CONFIG.UNIT_LINE)}</div>
      ${PATCH("gate-patch")}
      <p class="word">${words.length > 1 ? words.slice(0, -1).join(" ") + "<br>" + words[words.length - 1] : words[0]}</p>
      <p class="motto">${esc(CONFIG.MOTTO)}</p>
      ${SHARK}
    </section>
    <section class="gate-form"><div class="login">
      <h1>${TEST_MODE ? "Sign in to the test database" : "Sign in"}</h1>
      <p class="sub">${TEST_MODE ? "Test logins are separate from the real site's. Your real account works here only if an admin made it here too." : "Use the username and password your admin gave you."}</p>
      <form id="loginForm" autocomplete="on">
        <label class="f">Username<input type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label class="f">Password<input type="password" name="password" autocomplete="current-password" required></label>
        <p class="err" id="loginErr" hidden></p>
        <button class="btn primary" type="submit">Sign in</button>
      </form>
      <p class="help">No account, or forgot your password? Ask your detachment's ${esc(CONFIG.SITE_NAME)} admin to set one.</p>
    </div></section>
  </div>`;
  if (!CONFIG.SUPABASE_KEY || CONFIG.SUPABASE_KEY.startsWith("REPLACE") || CONFIG.SUPABASE_URL.includes("YOUR-PROJECT")) {
    view.querySelector(".login").innerHTML = `<h1>Almost ready</h1><p class="sub">This site isn't connected to its database yet. Whoever runs ${esc(CONFIG.SITE_NAME)} needs to put the Supabase project URL and publishable key in <code>js/config.js</code>. The steps are in SETUP.md in the repository.</p>`;
    return;
  }
  view.querySelector("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button"), err = view.querySelector("#loginErr");
    btn.disabled = true; err.hidden = true;
    try {
      await signIn(f.username.value, f.password.value);
      render();
    } catch (x) {
      err.textContent = x.message; err.hidden = false;
    } finally { btn.disabled = false; }
  });
  view.querySelector("input[name=username]").focus();
}

function noAccessView() {
  view.innerHTML = `<div class="login"><h1>Almost there</h1><p class="sub">You're signed in as <b>${esc(S.me.username)}</b>, but your account ${S.me.active === false ? "is turned off" : "doesn't have a role yet"}. Ask a ${esc(CONFIG.SITE_NAME)} admin to give you access.</p><button class="btn" id="so">Sign out</button></div>`;
  view.querySelector("#so").onclick = () => signOut().then(render);
}

// A page that couldn't read what it needs says so, with a Try again button, instead of showing empty lists
// (the real error goes to the console). A session that has run out leads to the sign-in page instead.
// Anything else is a fault in the page itself.
const loadError = (e) => typeof e === "object" && !!e && (!!e.table || ("code" in e && "details" in e) || /fetch|network|load failed|import/i.test(e.message || ""));
async function failed(el, e, seq) {
  console.error(e);
  if (authLost(e)) {
    const { data, error } = await sb.auth.refreshSession();
    // (a refresh that couldn't reach the server keeps the session: that's a connection problem)
    if (error ? error.status >= 400 && error.status < 500 : !data.session) { await signOut(); if (seq === renderSeq) render(); return; }
  }
  if (seq !== renderSeq) return;
  if (!S.me) shell();
  el.innerHTML = loadError(e)
    ? `<div class="panel" role="alert" style="margin-top:30px"><h2>Couldn't load this page</h2><p class="note">Check your connection and try again.</p><button class="btn primary" type="button" data-retry>Try again</button></div>`
    : `<div class="panel" role="alert" style="margin-top:30px"><h2>Something went wrong</h2><p class="err">${esc(e.message || e)}</p><p class="note">Try reloading the page. If it keeps happening, tell your ${esc(CONFIG.SITE_NAME)} admin what you clicked.</p><button class="btn" type="button" data-retry>Try again</button></div>`;
  // The button goes away with the page it's on, so focus waits on the page area while it loads again.
  el.querySelector("[data-retry]").onclick = () => { view.focus(); render(); };
}

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  closeMenu();
  if (!S.me) {
    try { await loadMe(); } catch (e) { return failed(view, e, seq); }
  }
  // The org chart decides who sees Taskings, and the flight rotation who takes their flight's attendance this week.
  // Read them before the first page; after that, refresh them in the background.
  if (S.me && isMember()) {
    const nav = ["org_positions", ...(S.me.cadet_id && !isStaff() ? ["duty"] : [])], was = nav.map((n) => S.at[n]);
    if (nav.some((n) => !S.t[n])) await need(...nav).catch((e) => console.error(e));
    else need(...nav).then(() => { if (seq === renderSeq && nav.some((n, i) => S.at[n] !== was[i])) shell(); }, (e) => console.error(e));
  }
  if (seq !== renderSeq) return;
  const r = route();
  const def = ROUTES[r.name];
  if (def && def.to) { const [p, q0] = def.to.split("?"), q = new URLSearchParams(q0 || ""); r.query.forEach((v, k) => q.set(k, v)); location.replace(`#/${p}${q.toString() ? "?" + q : ""}`); return; }
  shell();
  // The To-do count needs the taskings and suspenses (and, for staff, which events still need attendance);
  // load them without holding up the page. Once loaded they stay, so the count doesn't change from page to page.
  if (S.me && isMember()) need("taskings", "tasks", "task_done", ...(S.me.cadet_id ? ["cadets"] : []), ...(isStaff() ? DUTY_TABLES.filter((n) => !S.t[n]) : []), ...(onDuty() ? ["events", "attendance", "duty_roster"] : [])).then(() => refreshBadge(), () => {});
  if (!S.me) { document.title = `Sign in · ${SITE}`; return loginView(); }
  // Each page draws into an element of its own. One still loading when someone moves on draws into an element
  // that's no longer on screen, instead of over the page they moved to.
  const page = document.createElement("div");
  page.className = "pg";
  if (r.name === "account") {
    const m = await import("./views/account.js");
    if (seq === renderSeq) { view.replaceChildren(page); await m.render(page, r); }
    return;
  }
  if (!isMember()) return noAccessView();
  if (!def || !allowed(def)) { location.hash = "#/"; return; }
  page.innerHTML = SKELETON;
  view.replaceChildren(page);
  try {
    const m = await import(`./views/${def.mod}.js`);
    if (seq !== renderSeq) return;
    await m.render(page, r);
    if (seq !== renderSeq) return;
    refreshBadge(); // the page may have loaded what the count needs
    // A page whose place in the menu depends on its data (an RFF opens under Taskings) knows it only now.
    if (typeof def.parent === "function") shell();
    // One cadet, tasking or event: the tab and the history list show its name, not the section's.
    const h1 = (r.args.length || !labelOf(def)) && page.querySelector("h1");
    if (h1) document.title = `${h1.textContent.replace(/\s+/g, " ").trim()} · ${SITE}`;
    maybeTour();
  } catch (e) {
    return failed(page, e, seq);
  }
}

// A new page starts at the top; the same page with a different query keeps its place.
let lastPath = location.hash.split("?")[0];
window.addEventListener("hashchange", () => {
  closeDrawer();
  const p = location.hash.split("?")[0];
  if (p !== lastPath) window.scrollTo(0, 0);
  lastPath = p;
  render();
});
sb.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") { resetCache(); closeTour(); render(); }
});
render();
