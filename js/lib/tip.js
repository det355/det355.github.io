// Info popovers: a small round "i" button that shows a short explanation next to it. A tap or click opens it and
// keeps it open (tap again, tap elsewhere or press Escape to close); on a desktop, pointing at the button shows it
// too. It's placed under the button (above, when there's no room), kept inside the screen, and follows the button
// while the page scrolls. Works inside dialogs.
//   tipButton("f2", "P1", "What Perseverance looks like")  the button's HTML
//   addTips("f2", (key) => html)                           what a kind of button shows
// Touch screens can't hover, so a tap shows what a title would show on hover: on a chip, badge, icon or cell that
// isn't a link, the tap shows its title; on a link marked data-peek (its title says something the link text
// doesn't), the first tap shows the title with an Open button. Links and buttons otherwise just work.
const kinds = {};
export const addTips = (kind, render) => { kinds[kind] = render; };
export const tipButton = (kind, key, label) =>
  `<button type="button" class="tip-i" data-tip="${kind}:${key}" aria-label="${label.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))}" aria-expanded="false"><span aria-hidden="true">i</span></button>`;

let box = null, owner = null, pinned = false, hideT = 0;
const hover = () => matchMedia("(hover:hover) and (pointer:fine)").matches;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ACT = "a[href],button,input,select,textarea,label,summary,[role=button],[contenteditable]";
// What a tap on a touch screen should peek at, if anything: [element, html].
function peekOf(t) {
  if (hover() || !t.closest) return null;
  const act = t.closest(ACT);
  if (act) {
    if (!act.matches("a[data-peek][title]")) return null;
    return [act, `<p class="tip-p">${esc(act.getAttribute("title"))}</p><a class="btn small tip-go" href="${esc(act.getAttribute("href"))}">Open</a>`];
  }
  const el = t.closest("[title]");
  if (!el || !el.closest("#view, dialog") || el.matches("[data-href], tr, html, body")) return null;
  const title = (el.getAttribute("title") || "").trim();
  if (!title || (el.innerText || "").includes(title)) return null;
  return [el, `<p class="tip-p">${esc(title)}</p>`];
}

function place() {
  if (!box || !owner) return;
  if (!owner.isConnected) return close();
  const r = owner.getBoundingClientRect(), m = 10, vw = document.documentElement.clientWidth, vh = innerHeight;
  if (r.bottom < 0 || r.top > vh) return close();
  const w = box.offsetWidth, h = box.offsetHeight, cx = r.left + r.width / 2;
  const left = Math.max(m, Math.min(cx - 22, vw - w - m));
  const up = r.bottom + 8 + h > vh - m && r.top - 8 - h > m;
  box.style.left = left + "px";
  box.style.top = (up ? r.top - 8 - h : r.bottom + 8) + "px";
  box.style.setProperty("--ax", Math.max(12, Math.min(cx - left, w - 12)) + "px");
  box.classList.toggle("up", up);
}

function open(btn, pin, html) {
  clearTimeout(hideT);
  if (owner === btn) { pinned = pinned || pin; return; }
  close();
  if (!html) { const [kind, key] = btn.dataset.tip.split(":"); html = kinds[kind] && kinds[kind](key); }
  if (!html) return;
  owner = btn; pinned = pin;
  box = document.createElement("div");
  box.className = "tip-box"; box.id = "tip-box"; box.setAttribute("role", "tooltip");
  box.innerHTML = html;
  (btn.closest("dialog") || document.body).append(box);
  if (btn.dataset.tip) { btn.setAttribute("aria-expanded", "true"); btn.setAttribute("aria-describedby", "tip-box"); }
  place();
}
function close() {
  clearTimeout(hideT);
  if (owner && owner.dataset.tip) { owner.setAttribute("aria-expanded", "false"); owner.removeAttribute("aria-describedby"); }
  if (box) box.remove();
  box = owner = null; pinned = false;
}

if (typeof document !== "undefined" && !window.__tips) {
  window.__tips = true;
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-tip]");
    if (b) { e.preventDefault(); e.stopPropagation(); if (owner === b && pinned) close(); else open(b, true); return; }
    if (box && box.contains(e.target)) return;
    const p = peekOf(e.target);
    if (p && p[0] !== owner) { e.preventDefault(); e.stopPropagation(); open(p[0], true, p[1]); return; }
    if (box) { const was = owner; close(); if (was && was.contains(e.target) && !was.matches("a[data-peek]")) { e.preventDefault(); e.stopPropagation(); } }
  }, true);
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || !hover()) return;
    const b = e.target.closest && e.target.closest("[data-tip]");
    if (b) open(b, false);
    else if (box && (box.contains(e.target))) clearTimeout(hideT);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse" || !box || pinned) return;
    const to = e.relatedTarget;
    if (to && (owner.contains(to) || box.contains(to))) return;
    clearTimeout(hideT); hideT = setTimeout(() => { if (!pinned) close(); }, 140);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box) { const b = owner; close(); e.preventDefault(); e.stopPropagation(); b && b.focus(); } }, true);
  addEventListener("scroll", () => box && requestAnimationFrame(place), true);
  addEventListener("resize", () => box && place());
  addEventListener("hashchange", close);
}
