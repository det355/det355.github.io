// App shell: sign-in, top bar, routing.
import { CONFIG } from "./config.js";
import { sb, S, loadMe, signIn, signOut, isStaff, isCadre, isAdmin, isMember, multiDet, setDet, ROLE_LABEL } from "./lib/data.js";
import { esc, $, toast } from "./lib/util.js";
import { finderButton } from "./lib/finder.js";

// nav: the main bar everyone with an account sees. sub: staff tools, a second bar shown on staff pages.
const ROUTES = {
  "": { mod: "week", nav: "This week", who: "member" },
  opord: { mod: "opord", nav: "OPORD", who: "member" },
  tasks: { mod: "tasks", nav: "Tasks", who: "member" },
  schedule: { mod: "schedule", nav: "Schedule", who: "member" },
  flights: { mod: "flights", nav: "Flights", who: "member" },
  resources: { mod: "resources", nav: "Resources", who: "member" },
  me: { mod: "record", nav: "My record", who: "linked" },
  staff: { mod: "dashboard", sub: "Overview" },
  roster: { mod: "roster", sub: "Roster" },
  cadet: { mod: "cadet", parent: "roster" },
  attendance: { mod: "attendance", sub: "Attendance" },
  evals: { mod: "evals", sub: "Evaluations" },
  pfra: { mod: "pfra", sub: "PFRA" },
  rankings: { mod: "rankings", sub: "Rankings" },
  discipline: { mod: "discipline", sub: "Discipline" },
  inspections: { mod: "inspections", sub: "Inspections" },
  // Occasional tools sit apart, on the right of the staff bar.
  meeting: { mod: "meeting", sub: "Staff meeting", side: true },
  import: { mod: "import", sub: "Import", side: true },
  admin: { mod: "admin", sub: "Admin", who: "admin", side: true },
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
  return isStaff();
}

function shell() {
  const signed = !!S.me;
  $("#bar").hidden = !signed;
  if (!signed) $("#subnav").hidden = true;
  $("#foot").hidden = !signed;
  if (!signed) return;
  const cur = route().name;
  const active = (ROUTES[cur] && ROUTES[cur].parent) || cur;
  const onStaff = !!(ROUTES[active] && ROUTES[active].sub);
  const link = (k, label, on) => `<a href="#/${k}" aria-current="${on ? "page" : "false"}">${esc(label)}</a>`;
  $("#nav").innerHTML = isMember()
    ? Object.entries(ROUTES).filter(([, r]) => r.nav && allowed(r)).map(([k, r]) => link(k, r.nav, k === active)).join("") + (isStaff() ? `<a href="#/staff" class="staff-link" aria-current="${onStaff ? "page" : "false"}">Staff tools</a>` : "")
    : "";
  $("#subnav").hidden = !(isStaff() && onStaff);
  const subs = isStaff() ? Object.entries(ROUTES).filter(([, r]) => r.sub && allowed(r)) : [];
  $("#subnav .nav").innerHTML = subs.filter(([, r]) => !r.side).map(([k, r]) => link(k, r.sub, k === active)).join("")
    + subs.filter(([, r]) => r.side).map(([k, r], i) => link(k, r.sub, k === active).replace("<a ", `<a class="side${i ? "" : " first"}" `)).join("");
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
  shell();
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
