// App shell: sign-in, top bar, routing.
import { CONFIG } from "./config.js";
import { sb, S, T, need, loadMe, signIn, signOut, isStaff, isCadre, isAdmin, isMember, multiDet, setDet, ROLE_LABEL } from "./lib/data.js";
import { esc, $, toast } from "./lib/util.js";
import { finderButton } from "./lib/finder.js";
import { jobsAccess, waitingOnMe } from "./lib/jobs.js";

// Three sections. The top bar picks one; the bar under it lists that section's pages.
//   wing   the everyday pages, for everyone
//   jobs   the org chart and taskings. Everyone sees the chart and their own taskings; POAMs and RFFs are
//          for staff and for cadets with a job on the chart.
//   staff  running the detachment's cadets: POC, cadre and admins
const SECTIONS = [
  { key: "wing", label: "Wing", home: "" },
  { key: "jobs", label: "Jobs", home: "jobs" },
  { key: "staff", label: "Staff", home: "staff", who: "staff" },
];
const ROUTES = {
  "": { mod: "week", sec: "wing", label: "This week", who: "member" },
  opord: { mod: "opord", sec: "wing", label: "OPORD", who: "member" },
  tasks: { mod: "tasks", sec: "wing", label: "Suspenses", who: "member" },
  schedule: { mod: "schedule", sec: "wing", label: "Schedule", who: "member" },
  flights: { mod: "flights", sec: "wing", label: "Flights", who: "member" },
  resources: { mod: "resources", sec: "wing", label: "Resources", who: "member" },
  me: { mod: "record", sec: "wing", label: "My record", who: "linked" },
  jobs: { mod: "myjobs", sec: "jobs", label: "My jobs", who: "member" },
  org: { mod: "org", sec: "jobs", label: "Org chart", who: "member" },
  poam: { mod: "poam", sec: "jobs", label: "POAMs", who: "jobs" },
  rff: { mod: "rffs", sec: "jobs", label: "RFFs", who: "jobs" },
  tasking: { mod: "tasking", sec: "jobs", parent: (r) => (T("taskings").find((t) => t.id === r.args[0])?.kind === "rff" && jobsAccess() ? "rff" : "jobs"), who: "member" },
  staff: { mod: "dashboard", sec: "staff", label: "Overview" },
  roster: { mod: "roster", sec: "staff", label: "Roster" },
  cadet: { mod: "cadet", sec: "staff", parent: "roster" },
  attendance: { mod: "attendance", sec: "staff", label: "Attendance" },
  evals: { mod: "evals", sec: "staff", label: "Evaluations" },
  pfra: { mod: "pfra", sec: "staff", label: "PFRA" },
  rankings: { mod: "rankings", sec: "staff", label: "Rankings" },
  discipline: { mod: "discipline", sec: "staff", label: "Discipline" },
  inspections: { mod: "inspections", sec: "staff", label: "Inspections" },
  // Occasional tools sit apart, on the right of the staff bar.
  meeting: { mod: "meeting", sec: "staff", label: "Staff meeting", side: true },
  import: { mod: "import", sec: "staff", label: "Import", side: true },
  admin: { mod: "admin", sec: "staff", label: "Admin", who: "admin", side: true },
  account: { mod: "account" },
};

const view = document.getElementById("view");
document.title = CONFIG.SITE_NAME;
$("#brandName").textContent = CONFIG.SITE_NAME;
$("#brandUnit").textContent = CONFIG.UNIT_LINE.replace("AFROTC ", "");
$("#footUnit").innerHTML = `<b>${esc(CONFIG.SITE_NAME)}</b><br>${esc(CONFIG.UNIT_LINE)} · ${esc(CONFIG.MOTTO)}`;

export function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [path, qs] = h.split("?");
  const parts = path.split("/").filter(Boolean);
  return { name: parts[0] || "", args: parts.slice(1), query: new URLSearchParams(qs || "") };
}
export const go = (h) => { if (location.hash !== h) location.hash = h; else render(); };

function allowed(r) {
  if (r.who === "admin") return isAdmin();
  if (r.who === "member") return isMember();
  if (r.who === "linked") return isMember() && !!S.me.cadet_id;
  if (r.who === "jobs") return isMember() && jobsAccess();
  return isStaff();
}

// The Jobs tab shows how many taskings are waiting on you (to accept, greenlight or fix).
function jobsBadge() {
  const n = S.me && isMember() && T("taskings").length ? waitingOnMe().length : 0;
  return n ? `<i class="sec-b" aria-label="${n} waiting on you">${n}</i>` : "";
}
export function refreshBadge() {
  const a = document.querySelector('#nav a[data-sec="jobs"]');
  if (!a) return;
  a.querySelector(".sec-b")?.remove();
  a.insertAdjacentHTML("beforeend", jobsBadge());
}

document.addEventListener("jobs-changed", refreshBadge);

function shell() {
  const signed = !!S.me;
  $("#bar").hidden = !signed;
  if (!signed) $("#subnav").hidden = true;
  $("#foot").hidden = !signed;
  if (!signed) return;
  const r = route(), def = ROUTES[r.name];
  const parent = def && (typeof def.parent === "function" ? def.parent(r) : def.parent);
  const active = parent || r.name;
  const sec = (def && def.sec) || "wing";
  const secs = isMember() ? SECTIONS.filter((x) => (x.who === "staff" ? isStaff() : true)) : [];
  $("#nav").innerHTML = secs.map((x) => `<a href="#/${x.home}" data-sec="${x.key}" aria-current="${x.key === sec ? "page" : "false"}">${esc(x.label)}${x.key === "jobs" ? jobsBadge() : ""}</a>`).join("");
  const pages = isMember() ? Object.entries(ROUTES).filter(([, p]) => p.sec === sec && p.label && allowed(p)) : [];
  const link = (k, label, on, cls = "") => `<a href="#/${k}"${cls ? ` class="${cls}"` : ""} aria-current="${on ? "page" : "false"}">${esc(label)}</a>`;
  $("#subnav").hidden = !pages.length;
  $("#subnav .nav").setAttribute("aria-label", (SECTIONS.find((x) => x.key === sec) || SECTIONS[0]).label + " pages");
  $("#subnav .nav").innerHTML = pages.filter(([, p]) => !p.side).map(([k, p]) => link(k, p.label, k === active)).join("")
    + pages.filter(([, p]) => p.side).map(([k, p], i) => link(k, p.label, k === active, "side" + (i ? "" : " first"))).join("");
  const detSel = multiDet()
    ? `<select id="detSel" aria-label="Detachment"><option value="all"${S.det === "all" ? " selected" : ""}>All detachments</option>${S.dets.map((d) => `<option value="${d.id}"${String(d.id) === S.det ? " selected" : ""}>Det ${esc(d.code)}</option>`).join("")}</select>`
    : "";
  $("#who").innerHTML = `${isStaff() ? finderButton() : ""}${detSel}<button class="me" id="meBtn" aria-haspopup="true">${esc(S.me.display_name)}</button>`;
}

document.addEventListener("click", (e) => {
  const mb = e.target.closest("#meBtn");
  const open = document.getElementById("menu");
  if (mb) {
    if (open) { open.remove(); return; }
    const m = document.createElement("div");
    m.className = "menu"; m.id = "menu";
    const det = S.dets.find((d) => d.id === S.me.detachment_id);
    m.innerHTML = `<div class="mh"><b>${esc(S.me.display_name)}</b>${esc(S.me.username)} · ${esc(ROLE_LABEL[S.me.role] || S.me.role)}${det ? ` · Det ${esc(det.code)}` : ""}${S.me.all_detachments ? " · all detachments" : ""}${S.me.staff_group ? `<br>Group: ${esc(S.me.staff_group)}` : ""}</div>
      <a href="#/account">Change password</a><button id="signOut">Sign out</button>`;
    document.body.appendChild(m);
    return;
  }
  if (open && !e.target.closest("#menu")) open.remove();
  if (e.target.closest("#signOut")) { document.getElementById("menu")?.remove(); signOut().then(() => { location.hash = "#/"; render(); }); }
  // table rows and chart marks that link somewhere
  const row = e.target.closest("[data-href]");
  if (row && !e.target.closest("a,button,input,select,textarea,label")) location.hash = row.dataset.href;
});
// Dropdown menus: one open at a time; they close on a click outside, on choosing an entry, or on Escape.
document.addEventListener("click", (e) => {
  document.querySelectorAll("details.dd[open]").forEach((d) => { if (!d.contains(e.target) || e.target.closest(".dd-i")) d.open = false; });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll("details.dd[open]").forEach((d) => { d.open = false; d.querySelector("summary").focus(); });
});
document.addEventListener("change", (e) => {
  if (e.target.id === "detSel") { setDet(e.target.value); render(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("tr[data-href]")) location.hash = e.target.dataset.href;
});

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function zulu() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())} ${MON[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)} · ${p(d.getUTCHours())}${p(d.getUTCMinutes())}Z`;
}
// Tiger stripes: tapered strokes coming in from the right edge.
const STRIPES = [[40, 250, 40], [128, 360, 30], [205, 175, 52], [300, 300, 36], [380, 215, 48], [470, 380, 26], [540, 160, 54], [640, 300, 38], [720, 230, 46], [810, 340, 30]]
  .map(([y, x, w]) => `<path d="M640 ${y}C540 ${y - 26} ${x + 140} ${y + 30} ${x} ${y + 8}C${x + 150} ${y + w} 540 ${y + w - 8} 640 ${y + w + 10}Z"/>`).join("");
let clock = null;

function loginView() {
  const name = esc(CONFIG.SITE_NAME).split(" ");
  view.innerHTML = `<div class="gate">
    <section class="gate-art" aria-hidden="true">
      <div class="top"><span><b>${esc(CONFIG.UNIT_LINE)}</b></span><span id="zulu">${zulu()}</span></div>
      <div><p class="word">${name.slice(0, -1).join(" ")}${name.length > 1 ? "<br>" : ""}<em>${name[name.length - 1]}</em></p><div class="motto">${esc(CONFIG.MOTTO)}</div></div>
      <div class="bottom">This week · OPORDs · Suspenses · Sign-ups · Attendance · PFRA</div>
      <svg class="stripes" viewBox="0 0 640 880" preserveAspectRatio="xMaxYMid slice">${STRIPES}</svg>
      <div class="hz"></div>
    </section>
    <section class="gate-form"><div class="login">
      <div class="eyebrow"><span>Restricted</span><span>Cadets, staff and cadre</span></div>
      <h1>Sign in</h1>
      <p class="sub">Use the username and password your admin gave you.</p>
      <form id="loginForm" autocomplete="on">
        <label class="f">Username<input type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label class="f">Password<input type="password" name="password" autocomplete="current-password" required></label>
        <p class="err" id="loginErr" hidden></p>
        <button class="btn primary" type="submit">Sign in</button>
      </form>
      <p class="mut small" style="margin:22px 0 0">No account, or forgot your password? Ask your detachment's ${esc(CONFIG.SITE_NAME)} admin to set one.</p>
    </div></section>
  </div>`;
  clearInterval(clock);
  clock = setInterval(() => { const z = document.getElementById("zulu"); if (z) z.textContent = zulu(); else clearInterval(clock); }, 20000);
  if (!CONFIG.SUPABASE_KEY || CONFIG.SUPABASE_KEY.startsWith("REPLACE") || CONFIG.SUPABASE_URL.includes("YOUR-PROJECT")) {
    view.querySelector(".login").innerHTML = `<div class="eyebrow"><span>Setup</span><span>Not connected</span></div><h1>Almost ready</h1><p class="sub">This site isn't connected to its database yet. Whoever runs ${esc(CONFIG.SITE_NAME)} needs to put the Supabase project URL and publishable key in <code>js/config.js</code>. The steps are in SETUP.md in the repository.</p>`;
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
  view.innerHTML = `<div class="login"><h1>Almost there</h1><p class="sub">You're signed in as <b>${esc(S.me.username)}</b>, but your account doesn't have a role yet. Ask a Tiger HQ admin to give you access.</p><button class="btn" id="so">Sign out</button></div>`;
  view.querySelector("#so").onclick = () => signOut().then(render);
}

let renderSeq = 0;
export async function render() {
  const seq = ++renderSeq;
  document.getElementById("menu")?.remove();
  if (!S.me) {
    try { await loadMe(); } catch (e) { console.error(e); }
  }
  if (S.me && isMember()) await need("org_positions").catch((e) => console.error(e));
  shell();
  if (S.me && isMember()) need("taskings").then(refreshBadge, () => {});
  if (!S.me) return loginView();
  const r = route();
  const def = ROUTES[r.name];
  if (r.name === "account") { const m = await import("./views/account.js"); return m.render(view, r); }
  if (!isMember()) return noAccessView();
  if (!def || !allowed(def)) { location.hash = "#/"; return; }
  view.innerHTML = `<div class="loading">Loading</div>`;
  try {
    const m = await import(`./views/${def.mod}.js`);
    if (seq !== renderSeq) return;
    await m.render(view, r);
    // A page whose place in the menu depends on its data (an RFF opens under RFFs) knows it only now.
    if (typeof def.parent === "function" && seq === renderSeq) shell();
  } catch (e) {
    console.error(e);
    if (seq !== renderSeq) return;
    view.innerHTML = `<div class="panel" style="margin-top:30px"><h2>Something went wrong</h2><p class="err">${esc(e.message || e)}</p><p class="note">Try reloading the page. If it keeps happening, tell your Tiger HQ admin what you clicked.</p></div>`;
  }
}

// A new page starts at the top; the same page with a different query keeps its place.
let lastPath = location.hash.split("?")[0];
window.addEventListener("hashchange", () => {
  const p = location.hash.split("?")[0];
  if (p !== lastPath) window.scrollTo(0, 0);
  lastPath = p;
  render();
});
sb.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") { S.me = null; render(); }
});
render();
