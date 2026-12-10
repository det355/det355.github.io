// Settings > Welcome tour: take the GMC or the POC tour yourself, to see what a new account sees.
import { esc } from "../lib/util.js";
import { icon } from "../lib/icons.js";
import { pageHead } from "../lib/ui.js";
import { TOURS, goTour } from "../lib/tour.js";

export function render(el) {
  const card = (k) => {
    const t = TOURS[k], steps = t.steps();
    return `<section class="panel tr-c">
      <h2>${esc(t.label)}</h2><p class="mut">${esc(t.about)}</p>
      <ol class="tr-s">${steps.map((s) => `<li>${icon(s.ic)}${esc(s.t)}</li>`).join("")}</ol>
      <button type="button" class="btn primary" data-go="${k}">Start the ${esc(t.label)}</button>
    </section>`;
  };
  el.innerHTML = pageHead("Welcome tour", "New accounts get the tour for their role the first time they sign in: GMC cadets the GMC tour; POC, cadre and admins the POC tour. Start one to see it the way they do. It opens on Today.")
    + `<div class="grid2 trs">${card("gmc")}${card("poc")}</div>
      <p class="note">Anyone can take their own tour again from the account menu (click your name, then <b>Welcome tour</b>).</p>`;
  el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => goTour(b.dataset.go)));
}
