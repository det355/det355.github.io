// Tiger terms: the acronyms and words the site uses, each explained plainly, with a filter.
import { esc } from "../lib/util.js";
import { pageHead } from "../lib/ui.js";
import { TERMS } from "../lib/terms.js";

export async function render(el, r) {
  let q = r.query.get("t") || "";
  const keys = Object.keys(TERMS).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  el.innerHTML = pageHead("Tiger terms", "The acronyms and words you'll run into here, in plain English. Anywhere on the site, a word with a dotted underline explains itself when you tap it.") + `
    <div class="gl-f"><input type="search" id="glq" placeholder="Filter, like OPORD or uniform" aria-label="Filter terms" value="${esc(q)}"></div>
    <dl class="gl" id="gl"></dl>
    <p class="mut" id="gl0" hidden>Nothing matches. Ask your flight commander, and tell your admin so it can be added here.</p>`;
  const list = el.querySelector("#gl"), none = el.querySelector("#gl0"), inp = el.querySelector("#glq");
  const draw = () => {
    const s = q.trim().toLowerCase();
    const hit = keys.filter((k) => !s || `${k} ${TERMS[k][0]} ${TERMS[k][1]}`.toLowerCase().includes(s));
    list.innerHTML = hit.map((k) => `<div class="gl-i"><dt>${esc(k)}${TERMS[k][0] !== k ? `<span>${esc(TERMS[k][0])}</span>` : ""}</dt><dd>${esc(TERMS[k][1])}</dd></div>`).join("");
    none.hidden = hit.length > 0;
  };
  inp.addEventListener("input", () => { q = inp.value; draw(); });
  draw();
}
