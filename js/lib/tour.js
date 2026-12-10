// The welcome tour: a few stops, one per part of the menu, each lighting up its menu item. It shows once per
// account (new accounts, and everyone once after the redesign) and can be taken again from the account menu.
import { S, isStaff, isMember } from "./data.js";
import { esc } from "./util.js";
import { icon } from "./icons.js";
import { jobsAccess } from "./jobs.js";

const KEY = () => `thq-tour:${S.me && S.me.id}`;
const seen = () => { try { return !!localStorage.getItem(KEY()); } catch { return true; } };
const mark = () => { try { localStorage.setItem(KEY(), new Date().toISOString()); } catch {} };

function steps() {
  return [
    { ic: "help", t: "Welcome to Tiger HQ", b: "Everything the week runs on is here: the OPORD, sign-ups, suspenses, taskings and your record. This takes thirty seconds." },
    { ic: "today", t: "Today", b: "Start here. The next event, anything waiting on you, and the rest of the week.", hl: '#side a[href="#/"], #tabbar a[href="#/"]' },
    { ic: "todo", t: "To-do", b: "Taskings to accept or greenlight, and suspenses by due date. The number on it is how many things need you.", hl: '#side a[href="#/todo"], #tabbar a[href="#/todo"]' },
    { ic: "cal", t: "Calendar", b: "Each week's OPORD brief, every event with its uniform, and sign-ups. Switch to Semester for the whole term.", hl: '#side a[href="#/calendar"], #tabbar a[href="#/calendar"]' },
    { ic: "wing", t: "Wing", b: "The org chart, this week's flight positions, and the detachment's links and forms.", hl: '#side a[href="#/org"], #tabbar a[href="#/org"]' },
    jobsAccess() && { ic: "clip", t: "Taskings", b: "You have a job on the org chart, so you can give out taskings and RFFs and follow every office's POAM.", hl: '#side a[href="#/poam"], #meTab' },
    isStaff() && { ic: "grid", t: "Staff tools", b: "Attendance, evaluations, inspections, fitness, rankings and the staff meeting. Attendance has a check-in mode for your phone.", hl: '#navStaff, #meTab' },
    { ic: "search", t: "Search & go", b: "Press / (or tap the magnifier) to jump to any page, person, event or term. A word with a dotted underline explains itself when you tap it.", hl: "#findBtn, #findTop" },
  ].filter(Boolean);
}

let dlg = null, hl = "";
// The menu is redrawn on every page, so the highlight is put back after each render.
const light = () => {
  document.querySelectorAll(".tour-hl").forEach((x) => x.classList.remove("tour-hl"));
  if (hl) document.querySelectorAll(hl).forEach((x) => x.classList.add("tour-hl"));
};
export function closeTour() {
  hl = ""; light();
  if (dlg) { dlg.close(); dlg.remove(); dlg = null; }
}
export function startTour() {
  if (!S.me || !isMember()) return;
  closeTour(); mark();
  const list = steps();
  let i = 0;
  dlg = document.createElement("dialog");
  dlg.className = "tour";
  dlg.setAttribute("aria-label", "Welcome tour");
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
    dlg.querySelector("[data-tn]").focus();
  };
  dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeTour(); } });
  dlg.show();
  draw();
}
// After a page renders: the first time this account signs in, offer the tour.
export function maybeTour() {
  if (dlg) light();
  else if (S.me && isMember() && !seen()) startTour();
}
