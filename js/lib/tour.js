// The welcome tour: a few stops around the menu, each lighting up the part it talks about. There are two:
// the GMC tour and the POC (staff) tour. A new account gets the one for its role the first time it signs in;
// anyone can take theirs again from the account menu, and staff can take either from Settings > Welcome tour.
import { S, isStaff, isAdmin, isMember } from "./data.js";
import { esc } from "./util.js";
import { icon } from "./icons.js";

// Seen is kept per account on this device. If storage is blocked, this page load still remembers.
const shown = new Set();
const KEY = () => `thq-tour:${S.me && S.me.id}`;
const seen = () => { if (shown.has(KEY())) return true; try { return !!localStorage.getItem(KEY()); } catch { return false; } };
const mark = () => { shown.add(KEY()); try { localStorage.setItem(KEY(), new Date().toISOString()); } catch {} };

// Where each stop points: the sidebar on a laptop, the bottom bar (or Me, which opens the rest) on a phone.
// (Only the menu's own links: the logo links to Today too.)
const at = (href, phone) => `#side nav a[href="#/${href}"], ${phone || `#tabbar a[href="#/${href}"]`}`;
const SEARCH = { ic: "search", t: "Search & go", b: "Press / (or tap the magnifier) to jump to any page, person, event or term. A word with a dotted underline explains itself when you tap it.", hl: "#findBtn, #findTop" };

export const TOURS = {
  gmc: {
    label: "GMC tour",
    about: "What a GMC cadet sees: the week, sign-ups, suspenses and their own record.",
    steps: () => [
      { ic: "help", t: "Welcome to Tiger HQ", b: "This is where the detachment's week lives: what's on, what to wear, what's due and how you're doing. Thirty seconds and you'll know your way around." },
      { ic: "today", t: "Today", b: "Check this every day. The next event and its uniform, anything waiting on you, and your position this week.", hl: at("") },
      { ic: "todo", t: "To-do", b: "Suspenses to check off by their due dates, and any tasking you're on. The number on it is how many things need you.", hl: at("todo") },
      { ic: "cal", t: "Calendar", b: "The OPORD for the week: every PT, LLAB and event with time, place and UOD. Voluntary events with spots have a Sign up button.", hl: at("calendar") },
      { ic: "wing", t: "Wing", b: "The org chart, Resources (cadet guide, forms, knowledge), and Flights, which shows your position each week.", hl: at("org") },
      { ic: "me", t: "My record", b: "Your attendance against the 90% goal, PFRA scores, LLAB evaluations and Form 2s, uniform inspections and anything on file. Only you and staff see it.", hl: at("me", "#meTab") },
      SEARCH,
    ],
  },
  poc: {
    label: "POC tour",
    about: "What POC, cadre and admins see: the staff side, from attendance to the staff meeting.",
    steps: () => [
      { ic: "help", t: "Welcome to Tiger HQ", b: "Everything the week runs on: the OPORD, attendance, evaluations, taskings and the staff meeting, all feeding each other. Here's the tour." },
      { ic: "today", t: "Today", b: "The next event, what's waiting on you (taskings, greenlights, attendance to take) and a quick look at the wing this week.", hl: at("") },
      { ic: "todo", t: "To-do", b: "Accept taskings, greenlight work coming up the chain, and post suspenses. Posts & tracker shows who has checked off what.", hl: at("todo") },
      { ic: "cal", t: "Calendar", b: "The week's brief and events. Write and publish the OPORD here; Semester is the master schedule, and Edit changes it in place.", hl: at("calendar") },
      { ic: "wing", t: "Wing and People", b: "The org chart (click a name to task them), flight rotations, Resources, and People: the roster and every cadet's profile.", hl: at("org") },
      { ic: "clip", t: "Taskings", b: "Every office's POAM and the RFFs. Give out a tasking from the org chart and follow it here as it climbs the chain.", hl: at("poam", "#meTab") },
      { ic: "att", t: "Attendance", b: "Take attendance from the next event card. Check-in mode turns your phone into a list of big buttons for the door.", hl: at("attendance", "#meTab") },
      { ic: "grid", t: "Staff tools", b: "Evaluations and Form 2s, fitness (PFRA), rankings, discipline and inspections, each feeding the cadet's profile.", hl: "#navStaff, #meTab" },
      { ic: "meet", t: "Staff meeting", b: "Wednesday's slides build themselves from the week's data. Present them from here, or download PowerPoint or PDF.", hl: at("meeting", "#meTab") },
      ...(isAdmin() ? [{ ic: "gear", t: "Settings", b: "Import spreadsheets, accounts and roles, units, semesters and the org chart. Welcome tour is here too, to see what new cadets see.", hl: at("admin", "#meTab") + `, #side a[href="#/import"]` }] : []),
      SEARCH,
    ],
  },
};
export const myTour = () => (isStaff() ? "poc" : "gmc");

let dlg = null, hl = "", pending = null;
// The menu is redrawn on every page, so the highlight is put back after each render.
const light = () => {
  document.querySelectorAll(".tour-hl").forEach((x) => x.classList.remove("tour-hl"));
  if (hl) document.querySelectorAll(hl).forEach((x) => x.classList.add("tour-hl"));
};
export function closeTour() {
  hl = ""; light();
  if (dlg) { dlg.close(); dlg.remove(); dlg = null; }
}
export function startTour(kind = myTour()) {
  if (!S.me || !isMember()) return;
  closeTour(); mark();
  const tour = TOURS[kind] || TOURS[myTour()];
  const list = tour.steps();
  let i = 0;
  dlg = document.createElement("dialog");
  dlg.className = "tour";
  dlg.setAttribute("aria-label", `Welcome tour: ${tour.label}`);
  document.body.appendChild(dlg);
  const draw = () => {
    const s = list[i], last = i === list.length - 1;
    hl = s.hl || ""; light();
    dlg.innerHTML = `<div class="tour-h">${icon(s.ic)}<h2>${esc(s.t)}</h2><span class="tour-n">${i + 1} of ${list.length}</span></div>
      <p>${esc(s.b)}</p>
      <div class="tour-a">${last ? "" : `<button type="button" class="linkbtn" data-tq>Skip the tour</button>`}<span class="sp"></span>
        ${i ? `<button type="button" class="btn" data-tb>Back</button>` : ""}<button type="button" class="btn primary" data-tn>${last ? "Done" : "Next"}</button></div>`;
    dlg.querySelector("[data-tq]")?.addEventListener("click", closeTour);
    dlg.querySelector("[data-tb]")?.addEventListener("click", () => { i--; draw(); });
    dlg.querySelector("[data-tn]").onclick = () => { if (last) closeTour(); else { i++; draw(); } };
    dlg.querySelector("[data-tn]").focus({ preventScroll: true });
  };
  dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeTour(); } });
  dlg.show();
  draw();
}
// Send someone to Today and start a tour there (Settings > Welcome tour).
export function goTour(kind) {
  if (location.hash === "#/" || location.hash === "") startTour(kind);
  else { pending = kind; location.hash = "#/"; }
}
// After every page renders: start a tour that was asked for, or the first-time one; otherwise keep the highlight.
export function maybeTour() {
  if (pending) { const k = pending; pending = null; startTour(k); }
  else if (dlg) light();
  else if (S.me && isMember() && !seen()) startTour();
}
