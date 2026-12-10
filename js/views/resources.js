// Resources: the links cadets keep asking for (cadet guide, knowledge sheets, forms), grouped by category.
// Staff add them and aim each at the groups that need it.
import { sb, S, need, stale, T, ok, isStaff, defaultDet } from "../lib/data.js";
import { esc, toast, uniq } from "../lib/util.js";
import { pageHead, editDialog, confirmDialog } from "../lib/ui.js";
import { audTags, audiencePicker, wireAudience, readAud, portalSetup, safeUrl } from "../lib/portal.js";
import { icon } from "../lib/icons.js";

let q = "";

export async function render(el) {
  await need("resources", "det_settings", "cadets", ...(isStaff() ? ["profiles"] : []));
  if (S.missing.portal) return portalSetup(el, "Resources");
  const det = defaultDet();
  const all = T("resources").filter((r) => r.detachment_id === det);
  const draw = () => {
    const s = q.trim().toLowerCase();
    const list = all.filter((r) => !s || `${r.title} ${r.note || ""} ${r.category}`.toLowerCase().includes(s));
    const cats = uniq(list.map((r) => r.category)).sort((a, b) => (a === "General") - (b === "General") || a.localeCompare(b));
    const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
    const kindOf = (u) => (/docs\.google\.com\/spreadsheets/.test(u) ? "Sheet" : /docs\.google\.com\/document/.test(u) ? "Doc" : /docs\.google\.com\/presentation/.test(u) ? "Slides" : /forms\.gle|docs\.google\.com\/forms/.test(u) ? "Form" : /drive\.google\.com/.test(u) ? "Drive" : /\.pdf(\?|$)/i.test(u) ? "PDF" : "Link");
    el.querySelector("#rb").innerHTML = cats.length ? cats.map((c) => `<section class="res-cat"><h2>${esc(c)}</h2><div class="res-grid">
      ${list.filter((r) => r.category === c).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title)).map((r) => `<div class="res">
        <a class="res-a" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener"><span class="res-k">${kindOf(r.url)}</span><b>${esc(r.title)}</b>${r.note ? `<span class="res-n">${esc(r.note)}</span>` : ""}<span class="res-h">${esc(host(r.url))}${icon("ext")}</span></a>
        ${isStaff() ? `<div class="res-s">${audTags(r.audience)}<span class="sp"></span><button class="btn small" data-ed="${r.id}">Edit</button></div>` : ""}</div>`).join("")}</div></section>`).join("")
      : `<div class="panel empty">${all.length ? "Nothing matches." : isStaff() ? "No links yet. Click <b>Add a link</b> to post the cadet guide, knowledge sheets, sign-up sheets and forms." : "No links posted yet."}</div>`;
    el.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => dialog(det, all.find((r) => r.id === b.dataset.ed))));
  };
  el.innerHTML = pageHead("Resources", isStaff() ? "Links for the detachment. Cadets see only the ones aimed at them." : "Links and documents for you, from the staff.",
    `<input type="search" id="rq" placeholder="Search links" value="${esc(q)}" aria-label="Search links">${isStaff() ? `<button class="btn primary" id="add">Add a link</button>` : ""}`) + `<div id="rb"></div>`;
  el.querySelector("#rq").oninput = (e) => { q = e.target.value; draw(); };
  el.querySelector("#add")?.addEventListener("click", () => dialog(det, null));
  draw();

  async function dialog(det, r) {
    const cats = uniq(T("resources").filter((x) => x.detachment_id === det).map((x) => x.category)).sort();
    let removed = false;
    const saved = await editDialog(r ? "Edit link" : "Add a link", `<div class="form">
        <label class="f wide">Title<input type="text" name="title" required maxlength="120" value="${esc(r ? r.title : "")}" placeholder="Cadet Guide"></label>
        <label class="f wide">Link<input type="text" name="url" required maxlength="1000" value="${esc(r ? r.url : "")}" placeholder="https://docs.google.com/..."></label>
        <label class="f">Category<input type="text" name="category" list="rcats" maxlength="60" value="${esc(r ? r.category : cats[0] || "General")}"><datalist id="rcats">${uniq(["General", "Knowledge", "Forms", "Sign-ups", "Schedules", "PT", ...cats]).map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label>
        <label class="f">Order<input type="number" name="sort" value="${r ? r.sort : 0}"></label>
        <label class="f wide">Note <span class="mut">(optional)</span><input type="text" name="note" maxlength="300" value="${esc(r ? r.note || "" : "")}" placeholder="Read before LLAB 3"></label>
      </div>${audiencePicker(det, r ? r.audience : ["all"])}
      ${r ? `<p style="margin:12px 0 0"><button type="button" class="btn small danger" data-rm>Delete this link</button></p>` : ""}`, async (f) => {
      const url = f.url.trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("The link has to start with https://");
      const row = { detachment_id: det, title: f.title.trim(), url, category: f.category.trim() || "General", note: f.note.trim() || null, sort: parseInt(f.sort, 10) || 0, audience: readAud(f) };
      if (r) ok(await sb.from("resources").update(row).eq("id", r.id)); else ok(await sb.from("resources").insert(row));
    }, { wide: true, okText: r ? "Save" : "Add link", onOpen: (d) => {
      wireAudience(d, det);
      d.querySelector("[data-rm]")?.addEventListener("click", async () => {
        d.querySelector("[data-cancel]").click();
        if (await confirmDialog(`Delete ${r.title}?`, "It comes off the Resources page for everyone.")) {
          try { ok(await sb.from("resources").delete().eq("id", r.id)); removed = true; } catch (e) { toast(e.message, "err"); }
        }
        if (removed) { stale("resources"); toast("Deleted."); render(el); }
      });
    } });
    if (saved) { stale("resources"); toast("Saved."); render(el); }
  }
}
