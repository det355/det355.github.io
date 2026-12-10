import { sb, S, need, stale, T, ok, settingsFor, DEFAULT_SETTINGS, ROLE_LABEL, detName, termsFor, termOf, guessTerm, unitsFor, flightRow } from "../lib/data.js";
import { esc, toast, by, download, toCSV, today, addDays, weekStart, fmtDayY, matchCadet, plural } from "../lib/util.js";
import { pageHead, editDialog, confirmDialog } from "../lib/ui.js";
import { icon } from "../lib/icons.js";

const ROLES = ["admin", "cadre", "poc", "gmc", "pending"];
const ROLE_HELP = { admin: "Everything, plus accounts and settings", cadre: "Sees and ranks everyone, including POC", poc: "Staff tools: ranks and evaluates GMC; sees attendance and PFRA for all", gmc: "Cadet view: This week, OPORDs, sign-ups, their tasks, and their own attendance and PFRA", pending: "Signed in but sees nothing" };
let tab = "accounts";

export async function render(el) {
  await need("profiles", "det_settings", "eval_items", "cadets", "opords", "flights");
  const d = await sb.from("detachments").select("*").order("code"); S.dets = d.data || S.dets;
  const draw = () => {
    const tabs = [["accounts", "Accounts"], ["units", "Units"], ["settings", "Settings"], ["dets", "Detachments"], ["items", "Evaluation items"]];
    el.innerHTML = pageHead("Admin", "Accounts, roles and detachment settings. Only admins see this page.", `<span class="seg" role="group">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span>`) + `<div id="ab"></div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
    const ab = el.querySelector("#ab");
    ({ accounts, units, settings, dets, items })[tab](ab, draw);
  };
  draw();
}

const genPw = () => { const w = "abcdefghjkmnpqrstuvwxyz23456789"; const a = crypto.getRandomValues(new Uint32Array(12)); return [...a].map((x, i) => (i === 4 || i === 8 ? "-" : "") + w[x % w.length]).join(""); };
const detOpts = (cur) => S.dets.map((x) => `<option value="${x.id}"${x.id === cur ? " selected" : ""}>Det ${esc(x.code)}</option>`).join("");
const roleOpts = (cur) => ROLES.map((r) => `<option value="${r}"${r === cur ? " selected" : ""}>${ROLE_LABEL[r]}: ${ROLE_HELP[r]}</option>`).join("");

function accounts(el, redraw) {
  const ps = [...T("profiles")].sort(by((p) => ROLES.indexOf(p.role) + (p.staff_group || "") + p.display_name));
  el.innerHTML = `<div class="toolbar"><button class="btn primary" id="new">New account</button><button class="btn" id="bulk">Create several</button><span class="sp"></span><span class="mut small">Logins are usernames. People change their own password from the menu under their name.</span></div>
    <div class="panel tablewrap"><table class="t"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Roster row</th><th>Detachment</th><th>Group</th><th></th></tr></thead><tbody>
    ${ps.map((p) => `<tr><td><b>${esc(p.display_name)}</b>${p.active ? "" : ' <span class="tag bad">disabled</span>'}</td><td>${esc(p.username)}</td><td>${esc(ROLE_LABEL[p.role])}</td><td>${p.cadet_id ? esc(rosterName(p.cadet_id)) : p.role === "gmc" || p.role === "poc" ? '<span class="tag warn">not linked</span>' : ""}</td><td>${p.all_detachments ? "All" : esc(detName(p.detachment_id))}</td><td>${esc(p.staff_group || "")}</td>
      <td class="num nowrap row-acts"><button class="btn small" data-edit="${p.id}">Edit</button> <button class="btn small" data-pw="${p.id}">Reset password</button></td></tr>`).join("")}
    </tbody></table></div>
    <p class="note" style="margin-top:12px">Link each cadet's account to their roster row (Edit, or Admin &rsaquo; Units) so they see their own attendance and PFRA, their position, and posts aimed at their class, squadron, flight or directorate.</p>
    <p class="note">Group is what the rankings use for "each group equal" (for example A3/A1, A2/A5, Cadre). A shared login for a whole group works, but its ranking counts as one person.</p>`;
  const refresh = async () => { stale("profiles"); await need("profiles"); redraw(); };
  el.querySelector("#new").onclick = async () => {
    const pw = genPw(); let made = null;
    await editDialog("New account", `<div class="form">
      <label class="f wide">Roster row <span class="mut">(cadets: fills in the rest)</span><select name="cadet_id">${rosterOpts(null)}</select></label>
      <label class="f">Name shown on the site<input type="text" name="display_name" required placeholder="C/Kumar, J"></label>
      <label class="f">Username<input type="text" name="username" required pattern="[a-z0-9._\\-]{3,32}" placeholder="jkumar" autocapitalize="none"></label>
      <label class="f">Starting password<input type="text" name="password" required minlength="8" value="${pw}"></label>
      <label class="f">Group<input type="text" name="staff_group" placeholder="A3/A1"></label>
      <label class="f wide">Role<select name="role">${roleOpts("poc")}</select></label>
      <label class="f">Detachment<select name="detachment_id">${detOpts(S.me.detachment_id)}</select></label>
      <label class="check"><input type="checkbox" name="all"> Sees every detachment</label></div>
      <p class="note">Usernames: lowercase letters, numbers, dot, dash or underscore. Give the person their password in person or by text, and ask them to change it.</p>`, async (f) => {
      const uid = ok(await sb.rpc("admin_create_user", { p_username: f.username.trim().toLowerCase(), p_display_name: f.display_name, p_password: f.password, p_role: f.role, p_detachment: Number(f.detachment_id), p_all_detachments: !!f.all, p_group: f.staff_group || null }));
      if (f.cadet_id && uid) ok(await sb.from("profiles").update({ cadet_id: f.cadet_id }).eq("id", uid));
      made = f;
    }, { wide: true, okText: "Create", onOpen: (d) => {
      const sel = d.querySelector("[name=cadet_id]"), f = d.querySelector("form");
      sel.onchange = () => {
        const c = T("cadets").find((x) => x.id === sel.value); if (!c) return;
        f.display_name.value = `C/${c.last_name}${c.first_name ? ", " + c.first_name[0] : ""}`;
        f.username.value = ((c.first_name || "")[0] || "").toLowerCase() + c.last_name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
        f.role.value = c.tier === "POC" ? "poc" : "gmc";
        f.detachment_id.value = String(c.detachment_id);
      };
    } });
    if (made) { toast(`Created ${made.username}.`); refresh(); }
  };
  el.querySelector("#bulk").onclick = async () => {
    let created = [];
    await editDialog("Create several accounts", `<p class="note">One person per line: <b>name, username, role, group</b>. Role is admin, cadre, poc or gmc. Cadet accounts are linked to their roster row by name when the name matches exactly one cadet. Passwords are made up for you and shown once at the end so you can print or download them.</p>
      <textarea name="lines" style="min-height:200px" placeholder="C/Ngo, S, sngo, poc, A3/A1&#10;C/Bury, M, mbury, poc, A2/A5&#10;Capt Smith, jsmith, cadre, Cadre"></textarea>
      <div class="form" style="margin-top:10px"><label class="f">Detachment<select name="detachment_id">${detOpts(S.me.detachment_id)}</select></label></div>`, async (f) => {
      const rows = f.lines.split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
        const parts = l.split(",").map((x) => x.trim());
        // the name itself may contain a comma ("C/Ngo, S"): role is the 2nd-to-last field, username the one before it
        const group = parts.pop(), role = parts.pop(), username = parts.pop();
        return { display_name: parts.join(", "), username: (username || "").toLowerCase(), role: (role || "").toLowerCase(), group };
      });
      const badRow = rows.find((r) => !r.display_name || !/^[a-z0-9._-]{3,32}$/.test(r.username) || !ROLES.includes(r.role));
      if (badRow) throw new Error(`Check this line: ${badRow.display_name || "?"}, ${badRow.username || "?"}, ${badRow.role || "?"}`);
      for (const r of rows) {
        if (created.some((c) => c.username === r.username)) continue;
        const pw = genPw();
        const res = await sb.rpc("admin_create_user", { p_username: r.username, p_display_name: r.display_name, p_password: pw, p_role: r.role, p_detachment: Number(f.detachment_id), p_all_detachments: false, p_group: r.group || null });
        let linked = "";
        if (!res.error && res.data && (r.role === "gmc" || r.role === "poc") && !S.missing.portal) {
          const m = matchCadet(r.display_name, T("cadets").filter((c) => c.detachment_id === Number(f.detachment_id) && !T("profiles").some((x) => x.cadet_id === c.id)));
          if (m.cadet && !(await sb.from("profiles").update({ cadet_id: m.cadet.id }).eq("id", res.data)).error) linked = `C/${m.cadet.last_name}`;
        }
        created.push({ ...r, password: res.error ? "" : pw, error: res.error ? res.error.message : "", linked });
      }
    }, { wide: true, okText: "Create accounts" });
    if (created.length) {
      await refresh();
      const okRows = created.filter((c) => !c.error);
      const box = document.createElement("div");
      box.className = "panel"; box.style.marginTop = "18px";
      box.innerHTML = `<h2>New logins</h2><p class="note">Shown once. Print or download now; passwords can't be looked up later, only reset.</p><table class="t"><thead><tr><th>Name</th><th>Username</th><th>Password</th><th>Role</th><th>Roster row</th><th></th></tr></thead><tbody>${created.map((c) => `<tr><td>${esc(c.display_name)}</td><td><b>${esc(c.username)}</b></td><td><code>${esc(c.password)}</code></td><td>${esc(c.role)}</td><td>${esc(c.linked || "")}</td><td class="err">${esc(c.error)}</td></tr>`).join("")}</tbody></table>
        <div class="toolbar" style="margin-top:12px"><button class="btn" id="dl">Download CSV</button><button class="btn" onclick="window.print()">Print</button></div>`;
      // The refresh redrew the page, so put the box in the new copy of this tab.
      (document.getElementById("ab") || el).prepend(box);
      box.querySelector("#dl").onclick = () => download("new-logins.csv", toCSV([["name", "username", "password", "role", "group"], ...okRows.map((c) => [c.display_name, c.username, c.password, c.role, c.group || ""])]), "text/csv");
    }
  };
  el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = async () => {
    const p = T("profiles").find((x) => x.id === b.dataset.edit);
    const okd = await editDialog(`Edit ${p.display_name}`, `<div class="form">
      <label class="f">Name<input type="text" name="display_name" required value="${esc(p.display_name)}"></label>
      <label class="f">Group<input type="text" name="staff_group" value="${esc(p.staff_group || "")}"></label>
      <label class="f wide">Role<select name="role">${roleOpts(p.role)}</select></label>
      <label class="f wide">Roster row<select name="cadet_id">${rosterOpts(p)}</select></label>
      <label class="f">Detachment<select name="detachment_id">${detOpts(p.detachment_id)}</select></label>
      <label class="check"><input type="checkbox" name="all"${p.all_detachments ? " checked" : ""}> Sees every detachment</label>
      <label class="check"><input type="checkbox" name="active"${p.active ? " checked" : ""}> Can sign in and see data</label></div>
      ${p.id === S.me.id ? `<p class="note">This is your own account. Keep at least one admin.</p>` : `<p class="dlg-danger"><button type="button" class="btn small danger" id="delAcct">Delete this account</button><span class="mut small">To keep their history, untick "Can sign in" instead.</span></p>`}`, async (f) => {
      ok(await sb.from("profiles").update({ display_name: f.display_name.trim(), staff_group: f.staff_group.trim() || null, role: f.role, detachment_id: Number(f.detachment_id), all_detachments: !!f.all, active: !!f.active, ...(S.missing.portal ? {} : { cadet_id: f.cadet_id || null }) }).eq("id", p.id));
    }, { wide: true, onOpen: (d) => {
      const del = d.querySelector("#delAcct");
      if (del) del.onclick = async () => {
        d.close(); d.remove();
        if (!(await confirmDialog(`Delete ${p.display_name}'s account?`, "Their login is removed and their ranking lists are deleted. Evaluations and notes they wrote stay. To keep everything, edit the account and untick 'Can sign in' instead."))) return;
        try { ok(await sb.rpc("admin_delete_user", { p_user: p.id })); toast("Deleted."); refresh(); } catch (e) { toast(e.message, "err"); }
      };
    } });
    if (okd) { toast("Saved."); refresh(); }
  }));
  el.querySelectorAll("[data-pw]").forEach((b) => (b.onclick = async () => {
    const p = T("profiles").find((x) => x.id === b.dataset.pw);
    let pw = null;
    await editDialog(`New password for ${p.display_name}`, `<label class="f">Password<input type="text" name="password" required minlength="8" value="${genPw()}"></label><p class="note">Tell them the new password and ask them to change it after signing in.</p>`, async (f) => {
      ok(await sb.rpc("admin_set_password", { p_user: p.id, p_password: f.password })); pw = f.password;
    }, { okText: "Set password" });
    if (pw) toast(`Password reset for ${p.username}.`);
  }));
}

// Roster rows to link an account to. Rows already linked to someone else can't be picked twice.
const rosterName = (id) => { const c = T("cadets").find((x) => x.id === id); return c ? `C/${c.last_name}${c.first_name ? ", " + c.first_name : ""}` : "Unknown"; };
function rosterOpts(p) {
  const cur = p ? p.cadet_id : null;
  const cs = T("cadets").filter((c) => c.status !== "dropped" || c.id === cur).sort(by((c) => c.last_name + c.first_name));
  return `<option value="">${p ? "Not linked (cadre and staff-only accounts)" : "None: not a cadet"}</option>` + cs.map((c) => {
    const other = T("profiles").find((x) => x.cadet_id === c.id && (!p || x.id !== p.id));
    return `<option value="${c.id}"${c.id === cur ? " selected" : ""}${other ? " disabled" : ""}>${esc(c.last_name)}${c.first_name ? ", " + esc(c.first_name) : ""} · ${esc(c.as_level || c.tier)}${S.dets.length > 1 ? " · " + esc(detName(c.detachment_id)) : ""}${other ? ` (${esc(other.username)})` : ""}</option>`;
  }).join("");
}

// ---------- units: squadrons, flights, directorates, flight positions, and who's in them ----------
function units(el, redraw) {
  const det = S.det !== "all" ? Number(S.det) : S.me.detachment_id || (S.dets[0] && S.dets[0].id);
  const u = unitsFor(det), saved = settingsFor(det).units;
  const cs = T("cadets").filter((c) => c.detachment_id === det && c.status !== "dropped").sort(by((c) => (c.tier === "POC" ? "0" : "1") + c.last_name + c.first_name));
  const sel = (c, k, list) => { const opts = [...new Set([...list, ...(c[k] ? [c[k]] : [])])]; return `<select data-c="${c.id}" data-k="${k}" aria-label="${k}"><option value=""></option>${opts.map((x) => `<option${c[k] === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`; };
  const acct = (c) => { const p = T("profiles").find((x) => x.cadet_id === c.id); return `<select data-link="${c.id}" aria-label="Account"><option value="">No account</option>${T("profiles").filter((x) => x.role !== "pending" && (!x.cadet_id || x.cadet_id === c.id)).sort(by((x) => x.display_name)).map((x) => `<option value="${x.id}"${p && p.id === x.id ? " selected" : ""}>${esc(x.display_name)} (${esc(x.username)})</option>`).join("")}</select>`; };
  const unlinked = T("profiles").filter((p) => !p.cadet_id && (p.role === "gmc" || p.role === "poc"));
  el.innerHTML = S.missing.portal ? `<div class="panel empty">Run the portal SQL update first: open <a href="#/tasks">Posts &amp; tracker</a> for the steps.</div>` : `
    <form class="panel section" id="uf"><h2>Units · ${esc(detName(det))}</h2>
      <p class="note">One per line. Posts and links can be aimed at any of these, and cadets see only what's aimed at them. ${saved ? "" : "Filled in from the roster for now; save to keep the list."}</p>
      <div class="form">
        <label class="f">Squadrons (GMC)<textarea name="squadrons" placeholder="Alpha&#10;Bravo">${esc(u.squadrons.join("\n"))}</textarea></label>
        <label class="f">Flights<textarea name="flights" placeholder="Hell's Angels&#10;Panda Bears">${esc(u.flights.join("\n"))}</textarea></label>
        <label class="f">Directorates (POC)<textarea name="directorates" placeholder="CC&#10;A1&#10;A2&#10;A3&#10;A4&#10;A5/8&#10;A6&#10;A9">${esc(u.directorates.join("\n"))}</textarea></label>
        <label class="f">Standard flight positions <span class="mut">name | how many. Each flight commander can change their own flight's list.</span><textarea name="positions" style="min-height:160px">${esc(u.positions.map((x) => `${x.name} | ${x.slots}`).join("\n"))}</textarea></label>
      </div><div class="toolbar" style="margin:0"><button class="btn primary">Save units</button></div></form>
    ${S.missing.flights ? `<div class="panel section"><h2>Flight commanders</h2><p class="note" style="margin:0">Run the flights SQL update (supabase/migrations/20261208020000_flights_posts.sql) in the Supabase SQL Editor to give each flight a commander. Until then any staff account can edit any flight's rotation.</p></div>` : `
    <div class="panel section"><h2>Flight commanders</h2>
      <p class="note">Only a flight's commander can change its weekly rotation and its list of positions (cadre and admins can step in on any flight). Pick from staff accounts: POC, cadre or admin.</p>
      ${u.flights.length ? `<table class="t units"><thead><tr><th>Flight</th><th>Commander</th><th>Positions</th><th class="num">Cadets</th></tr></thead><tbody>${u.flights.map((fl) => { const r = flightRow(det, fl); const own = r && Array.isArray(r.positions) && r.positions.length; return `<tr><td><b>${esc(fl)}</b></td>
        <td><select data-cmd="${esc(fl)}" aria-label="Commander of ${esc(fl)}"><option value="">None yet</option>${T("profiles").filter((p) => p.active && ["poc", "cadre", "admin"].includes(p.role) && (p.all_detachments || p.detachment_id === det)).sort(by((p) => p.display_name)).map((p) => `<option value="${p.id}"${r && r.commander_id === p.id ? " selected" : ""}>${esc(p.display_name)} (${esc(ROLE_LABEL[p.role])})</option>`).join("")}</select></td>
        <td class="small">${own ? `Its own list: ${plural(r.positions.reduce((n, p) => n + (p.slots || 1), 0), "slot")}` : `<span class="mut">Standard list</span>`}</td><td class="num">${cs.filter((c) => c.flight === fl && c.status === "active").length}</td></tr>`; }).join("")}</tbody></table>` : `<p class="mut" style="margin:0">Add flights above first.</p>`}</div>`}
    <div class="panel"><h2>Who's in what</h2>
      <div class="toolbar"><span class="mut small">${plural(cs.length, "cadet")}. Changes save as you pick.</span><span class="sp"></span>${unlinked.length ? `<button class="btn" id="auto">Link ${plural(unlinked.length, "cadet account")} by name</button>` : ""}</div>
      <div class="tablewrap"><table class="t units"><thead><tr><th>Cadet</th><th>Class</th><th>Squadron</th><th>Flight</th><th>Directorate</th><th>Account</th></tr></thead><tbody>
        ${cs.map((c) => `<tr><td><b>${esc(c.last_name)}</b>${c.first_name ? ` <span class="mut">${esc(c.first_name)}</span>` : ""}${c.status !== "active" ? ' <span class="tag away">away</span>' : ""}</td><td>${esc(c.as_level || "")} ${c.tier === "POC" ? '<span class="tag poc">POC</span>' : ""}</td>
          <td>${sel(c, "squadron", u.squadrons)}</td><td>${sel(c, "flight", u.flights)}</td><td>${sel(c, "directorate", u.directorates)}</td><td>${acct(c)}</td></tr>`).join("")}</tbody></table></div></div>`;
  if (S.missing.portal) return;
  const lines = (t) => [...new Set(t.split(/\n/).map((x) => x.trim()).filter(Boolean))];
  el.querySelector("#uf").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const positions = lines(f.positions.value).map((l) => { const [n, k] = l.split("|"); return { name: n.trim().slice(0, 60), slots: Math.min(6, Math.max(1, parseInt(k, 10) || 1)) }; }).filter((x) => x.name);
    try { await saveData(det, { ...rawData(det), units: { squadrons: lines(f.squadrons.value), flights: lines(f.flights.value), directorates: lines(f.directorates.value), positions } }); toast("Units saved."); redraw(); } catch (x) { toast(x.message, "err"); }
  };
  el.querySelectorAll("select[data-cmd]").forEach((s) => (s.onchange = async () => {
    try {
      const saved = ok(await sb.from("flights").upsert({ detachment_id: det, name: s.dataset.cmd, commander_id: s.value || null }, { onConflict: "detachment_id,name" }).select().single());
      S.t.flights = [...T("flights").filter((x) => x.id !== saved.id), saved];
      toast(s.value ? `${s.selectedOptions[0].textContent.replace(/ \(.*\)$/, "")} commands ${s.dataset.cmd}.` : `${s.dataset.cmd} has no commander.`);
    } catch (x) { toast(x.message, "err"); }
  }));
  el.querySelectorAll("select[data-k]").forEach((s) => (s.onchange = async () => {
    try { ok(await sb.from("cadets").update({ [s.dataset.k]: s.value || null }).eq("id", s.dataset.c)); const c = T("cadets").find((x) => x.id === s.dataset.c); if (c) c[s.dataset.k] = s.value || null; toast("Saved."); }
    catch (x) { toast(x.message, "err"); }
  }));
  el.querySelectorAll("select[data-link]").forEach((s) => (s.onchange = async () => {
    const cid = s.dataset.link, was = T("profiles").find((x) => x.cadet_id === cid);
    try {
      if (was && was.id !== s.value) ok(await sb.from("profiles").update({ cadet_id: null }).eq("id", was.id));
      if (s.value) ok(await sb.from("profiles").update({ cadet_id: cid }).eq("id", s.value));
      stale("profiles"); await need("profiles"); toast("Linked."); redraw();
    } catch (x) { toast(x.message, "err"); }
  }));
  el.querySelector("#auto")?.addEventListener("click", async () => {
    const free = () => T("cadets").filter((c) => c.detachment_id === det && !T("profiles").some((p) => p.cadet_id === c.id));
    const plan = unlinked.map((p) => ({ p, m: matchCadet(p.display_name, free()) })).filter((x) => x.m.cadet);
    const seen = new Set(), uniqPlan = plan.filter((x) => !seen.has(x.m.cadet.id) && seen.add(x.m.cadet.id));
    if (!uniqPlan.length) return toast("No account names matched a roster row. Link them one by one below.", "err");
    const okd = await editDialog("Link accounts by name", `<p class="note">These account names match one roster row each. Untick any that are wrong.</p><div class="tablewrap" style="max-height:50vh;overflow:auto"><table class="t"><tbody>${uniqPlan.map((x, i) => `<tr><td><label class="check"><input type="checkbox" name="i" value="${i}" checked> ${esc(x.p.display_name)} <span class="mut">(${esc(x.p.username)})</span></label></td><td>${icon("arrow", "sep")}C/${esc(x.m.cadet.last_name)}${x.m.cadet.first_name ? ", " + esc(x.m.cadet.first_name) : ""}</td></tr>`).join("")}</tbody></table></div>`, async (f) => {
      for (const i of [].concat(f.i || []).filter((v) => v !== "")) { const x = uniqPlan[+i]; ok(await sb.from("profiles").update({ cadet_id: x.m.cadet.id }).eq("id", x.p.id)); }
    }, { okText: "Link them", wide: true });
    if (okd) { stale("profiles"); await need("profiles"); toast("Linked."); redraw(); }
  });
}

const rawData = (det) => (T("det_settings").find((x) => x.detachment_id === det) || {}).data || {};
const saveData = async (det, data) => { ok(await sb.from("det_settings").upsert({ detachment_id: det, data }, { onConflict: "detachment_id" })); stale("det_settings"); await need("det_settings"); };

// Semesters: starting one resets attendance percentages, the unexcused ladder and week numbers from its first day.
function semesters(d) {
  const ts = termsFor(d.id), cur = termOf(d.id, today());
  return `<div class="panel section"><h2>Semesters · Det ${esc(d.code)}</h2>
    <p class="note">Attendance percentages, the unexcused ladder and "Add a week of events" count within one semester, so a new semester starts again at week 1 (PT 1.1, LLAB 1). Earlier semesters stay on the site: pick them from the Semester menu on the Attendance page.</p>
    <table class="t"><thead><tr><th>Semester</th><th>Starts</th><th></th></tr></thead><tbody>${[...ts].reverse().map((t) => `<tr><td><b>${esc(t.name)}</b>${t.start === cur.start ? ' <span class="tag">current</span>' : t.start > today() ? ' <span class="tag away">upcoming</span>' : ""}</td><td>${t.start ? esc(fmtDayY(t.start)) : `<span class="mut">${t.first ? `first event ${esc(fmtDayY(t.first))}` : "no events yet"}</span>`}</td><td class="num">${t.implicit ? "" : `<button class="btn small danger" data-delterm="${d.id}|${t.start}">Remove</button>`}</td></tr>`).join("")}</tbody></table>
    <div class="toolbar" style="margin-top:12px"><button class="btn primary" data-newterm="${d.id}">Add a semester</button></div></div>`;
}
// Also used by the Schedule page to plan next semester ahead of time. Resolves to the new semester's first day, or null.
export async function newSemester(det, redraw) {
  await need("cadets");
  const ts = termsFor(det), last = ts[ts.length - 1];
  const away = T("cadets").filter((c) => c.detachment_id === det && c.status === "inactive").sort(by((c) => c.last_name));
  const t0 = today(), m = +t0.slice(5, 7);
  const name = m >= 11 ? `Spring ${+t0.slice(0, 4) + 1}` : m <= 1 ? `Spring ${t0.slice(0, 4)}` : guessTerm(t0);
  let done = null;
  await editDialog("Add a semester", `<div class="form">
      <label class="f">Name<input type="text" name="name" required value="${esc(name)}"></label>
      <label class="f">First day<input type="date" name="start" required value="${m >= 11 ? "" : weekStart(t0)}"${last.start || last.first ? ` min="${addDays(last.start || last.first, 1)}"` : ""}></label></div>
    <p class="note" style="margin-top:12px">You can add it ahead of time. From its first day on, attendance percentages and the unexcused ladder start from zero, and the next "Add a week of events" is week 1. Nothing is deleted: ${esc(last.name)} stays viewable from the Semester menu on the Attendance page.</p>
    ${away.length ? `<label class="check" style="margin-top:10px"><input type="checkbox" name="back"> Also mark the ${away.length} cadet${away.length === 1 ? "" : "s"} away this semester (${esc(away.map((c) => "C/" + c.last_name).join(", "))}) as active again now</label>` : ""}`, async (f) => {
    const start = f.start, nm = f.name.trim();
    if (!nm || !start) throw new Error("Give the semester a name and a first day.");
    const kept = ts.filter((t) => !t.implicit);
    if (kept.some((t) => t.start >= start)) throw new Error(`The first day has to be after ${fmtDayY(kept[kept.length - 1].start)}, when ${kept[kept.length - 1].name} started.`);
    if (last.implicit && last.first && last.first >= start) throw new Error(`The first day has to be after ${fmtDayY(last.first)}, the first event of ${last.name}.`);
    // Record the semester so far too, so it keeps its own name.
    const earlier = ts.filter((t) => t.implicit && t.first).map((t) => ({ name: t.name, start: weekStart(t.first) }));
    await saveData(det, { ...rawData(det), terms: [...earlier, ...kept.map(({ name, start }) => ({ name, start })), { name: nm, start }] });
    if (f.back && away.length) {
      ok(await sb.from("cadets").update({ status: "active", ...("away_reason" in away[0] ? { away_reason: null } : {}) }).in("id", away.map((c) => c.id)));
      stale("cadets"); await need("cadets");
    }
    done = { nm, start };
  }, { okText: "Add semester" });
  if (!done) return null;
  toast(done.start > today() ? `${done.nm} added. It starts ${fmtDayY(done.start)}.` : `${done.nm} started.`);
  redraw();
  return done.start;
}

function settings(el, redraw) {
  el.innerHTML = S.dets.map((d) => {
    const s = settingsFor(d.id);
    const lad = (l) => l.map((r) => `${r.n} | ${r.action}`).join("\n");
    return semesters(d) + `<form class="panel section" data-det="${d.id}"><h2>Det ${esc(d.code)}</h2><div class="form">
      <label class="f">PFRA: flag below<input type="number" step="0.5" name="pfa_pass" value="${s.pfa_pass}"></label>
      <label class="f">PFRA: highlight at or above<input type="number" step="0.5" name="pfa_top" value="${s.pfa_top}"></label>
      <label class="f">Attendance goal (%)<input type="number" name="attendance_goal" value="${Math.round(s.attendance_goal * 100)}"></label>
      <label class="f">Inspection pass mark (out of 100)<input type="number" step="0.5" min="0" max="100" name="insp_pass" value="${s.insp_pass}"></label>
      <label class="f wide">Unexcused PT ladder: <span class="mut">count | action, one per line</span><textarea name="ladder_pt" style="min-height:140px">${esc(lad(s.ladder_pt))}</textarea></label>
      <label class="f wide">Unexcused LLAB ladder<textarea name="ladder_llab">${esc(lad(s.ladder_llab))}</textarea></label>
    </div><div class="toolbar"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-reset>Back to defaults</button></div></form>`;
  }).join("");
  const parseLad = (t) => t.split(/\n/).map((l) => l.split("|")).filter((x) => x.length >= 2 && /\d/.test(x[0])).map(([n, ...a]) => ({ n: parseInt(n, 10), action: a.join("|").trim() }));
  el.querySelectorAll("form[data-det]").forEach((f) => {
    const det = Number(f.dataset.det);
    // Keep keys this form doesn't edit (the semester list).
    const save = async (data) => {
      try { await saveData(det, { ...rawData(det), ...data }); toast("Settings saved."); redraw(); } catch (e) { toast(e.message, "err"); }
    };
    f.onsubmit = (e) => { e.preventDefault(); save({ pfa_pass: +f.pfa_pass.value, pfa_top: +f.pfa_top.value, attendance_goal: +f.attendance_goal.value / 100, insp_pass: +f.insp_pass.value, ladder_pt: parseLad(f.ladder_pt.value), ladder_llab: parseLad(f.ladder_llab.value) }); };
    f.querySelector("[data-reset]").onclick = () => save({ ...DEFAULT_SETTINGS });
  });
  el.querySelectorAll("[data-newterm]").forEach((b) => (b.onclick = () => newSemester(Number(b.dataset.newterm), redraw)));
  el.querySelectorAll("[data-delterm]").forEach((b) => (b.onclick = async () => {
    const [det, start] = b.dataset.delterm.split("|"), id = Number(det);
    const t = termsFor(id).find((x) => x.start === start);
    if (!(await confirmDialog(`Remove ${t.name}?`, "Only the semester boundary is removed: its events and attendance stay, and count with the semester before it."))) return;
    try { await saveData(id, { ...rawData(id), terms: (rawData(id).terms || []).filter((x) => x.start !== start) }); toast("Removed."); redraw(); } catch (e) { toast(e.message, "err"); }
  }));
}

function dets(el, redraw) {
  el.innerHTML = `<div class="toolbar"><button class="btn primary" id="addDet">Add detachment</button></div><div class="panel"><table class="t"><thead><tr><th>Code</th><th>Name</th><th>Nickname</th><th></th></tr></thead><tbody>${S.dets.map((d) => `<tr><td><b>${esc(d.code)}</b></td><td>${esc(d.name)}</td><td>${esc(d.nickname || "")}</td><td class="num"><button class="btn small" data-ed="${d.id}">Edit</button></td></tr>`).join("")}</tbody></table></div>
    <p class="note" style="margin-top:12px">To give a commander both detachments, edit their account and tick "Sees every detachment". Everyone else sees only their own.</p>`;
  const dlg = (d) => editDialog(d ? "Edit detachment" : "Add detachment", `<div class="form"><label class="f">Number<input type="text" name="code" required value="${esc(d ? d.code : "")}" placeholder="365"></label><label class="f">Name<input type="text" name="name" required value="${esc(d ? d.name : "")}" placeholder="AFROTC Detachment 365"></label><label class="f">Nickname<input type="text" name="nickname" value="${esc(d ? d.nickname || "" : "")}"></label></div>`, async (f) => {
    const row = { code: f.code.trim(), name: f.name.trim(), nickname: f.nickname.trim() || null };
    if (d) ok(await sb.from("detachments").update(row).eq("id", d.id)); else ok(await sb.from("detachments").insert(row));
    const x = await sb.from("detachments").select("*").order("code"); S.dets = x.data || S.dets;
  }).then((x) => x && redraw());
  el.querySelector("#addDet").onclick = () => dlg(null);
  el.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => dlg(S.dets.find((d) => d.id === Number(b.dataset.ed)))));
}

function items(el, redraw) {
  const its = [...T("eval_items")].sort(by((i) => i.sort));
  el.innerHTML = `<div class="toolbar"><button class="btn primary" id="addIt">Add item</button><span class="mut small">These are the rows on the evaluation form. Untick to retire an item; past evaluations keep their ratings.</span></div><div class="panel"><table class="t"><thead><tr><th>Code</th><th>Text</th><th>Kind</th><th>On the form</th></tr></thead><tbody>${its.map((i) => `<tr><td><b>${esc(i.code)}</b></td><td>${esc(i.label)}</td><td>${i.kind === "sob" ? "SOB" : "Trait"}</td><td><input type="checkbox" data-act="${i.id}"${i.active ? " checked" : ""}></td></tr>`).join("")}</tbody></table></div>`;
  el.querySelectorAll("[data-act]").forEach((c) => (c.onchange = async () => { try { ok(await sb.from("eval_items").update({ active: c.checked }).eq("id", Number(c.dataset.act))); stale("eval_items"); await need("eval_items"); } catch (e) { toast(e.message, "err"); } }));
  el.querySelector("#addIt").onclick = () => editDialog("Add evaluation item", `<div class="form"><label class="f">Code<input type="text" name="code" required placeholder="8.1"></label><label class="f">Kind<select name="kind"><option value="sob">SOB</option><option value="trait">Trait</option></select></label><label class="f wide">Text<input type="text" name="label" required></label></div>`, async (f) => {
    ok(await sb.from("eval_items").insert({ code: f.code.trim(), label: f.label.trim(), kind: f.kind, sort: (Math.max(0, ...its.map((i) => i.sort)) + 10) }));
    stale("eval_items"); await need("eval_items");
  }).then((x) => x && redraw());
}
