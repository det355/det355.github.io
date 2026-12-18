// Staff meeting: small text and markup helpers shared by the sections, the side panel and the slides.
import { esc } from "../../lib/util.js";
import { CONFIG } from "../../config.js";
import { CHARACTER, itemName } from "../../lib/form2.js";

export const lines = (t) => String(t || "").split(/\n+/).map((s) => s.trim().replace(/^[-•*●]\s*/, "")).filter(Boolean);
export const footUnit = () => CONFIG.UNIT_LINE.toUpperCase().replace("AFROTC", "AIR FORCE ROTC");
export const cdt = (c) => "C/" + c.last_name;

export const nb = (X, c, extra = "", cls = "") => `<button type="button" class="mt-n ${cls}" data-cadet="${c.id}">${esc(X.nm[c.id] || cdt(c))}${extra}</button>`;
// A "most often -1" key from f2Data: a competency code, or loc:<line> for a Leader of character Fail.
export const f2Label = (k) => (k.startsWith("loc:") ? `${(CHARACTER.find(([x]) => "loc:" + x === k) || [, k])[1]} (Leader of character)` : itemName(k));
export const none = (t) => `<p class="mt-none">${esc(t)}</p>`;
export const ul = (items, empty) => (items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : none(empty || "Nothing entered."));
