// Staff meeting: Present (full screen) and the keys that move through it.

const isTyping = (t) => !!(t && t.closest && t.closest("input,textarea,select,[contenteditable]"));

export const present = async (root) => {
  root.classList.add("air");
  try { await root.requestFullscreen?.(); } catch { /* the overlay still fills the window */ }
};
export const leave = (root) => { root.classList.remove("air"); if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {}); };

// Present and Exit buttons, leaving full screen by other means, and the arrow keys. One key handler at a time:
// a new visit to the page replaces the last one's, and it removes itself once the page is gone.
export function wirePresent(root, { step, hasDrawer, closeDrawer }) {
  root.querySelector("#present").onclick = () => present(root);
  root.querySelector("#exit").onclick = () => leave(root);
  root.onfullscreenchange = () => { if (document.fullscreenElement !== root) root.classList.remove("air"); };
  const keys = (e) => {
    if (!root.isConnected) { document.removeEventListener("keydown", keys); return; }
    if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { if (hasDrawer()) { e.preventDefault(); closeDrawer(); } else if (root.classList.contains("air")) leave(root); return; }
    if (["ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && root.classList.contains("air"))) { e.preventDefault(); step(1); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); step(-1); }
  };
  document.removeEventListener("keydown", window.__meetKeys || (() => {}));
  window.__meetKeys = keys; document.addEventListener("keydown", keys);
}
