import { sb, S, need, stale, T, ok, settingsFor, saveSettings, DEFAULT_SETTINGS, ROLE_LABEL, detName, termsFor, termOf, guessTerm, unitsFor } from "../lib/data.js";
import { esc, toast, by, download, toCSV, today, addDays, weekStart, fmtDayY, matchCadet } from "../lib/util.js";
import { pageHead, editDialog, confirmDialog } from "../lib/ui.js";
import { icon } from "../lib/icons.js";
import { orgTree, orgOf } from "../lib/jobs.js";
import { attendanceOffice, attendanceChain } from "../lib/duties.js";

const ROLES = ["admin", "cadre", "poc", "gmc", "pending"];
const ROLE_HELP = { admin: "Everything, plus accounts and settings", cadre: "Sees and ranks everyone, including POC", poc: "Staff tools: ranks and evaluates GMC; sees attendance and PFRA for all", gmc: "Cadet view: Today, the Calendar, sign-ups, their to-do, and their own attendance and PFRA", pending: "Signed in but sees nothing" };
let tab = "accounts";

export async function render(el) {
  await need("profiles", "det_settings", "eval_items", "cadets", "opords", "flights", "events", "org_positions");
  const d = await sb.from("detachments").select("*").order("code"); S.dets = d.data || S.dets;
  const draw = () => {
    const tabs = [["accounts", "Accounts"], ["settings", "Settings"], ["dets", "Detachments"], ["items", "Evaluation items"]];
    el.innerHTML = pageHead("Admin", "Accounts, roles and detachment settings. Only admins see this page.", `<span class="seg" role="group">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</span>`) + `<div id="ab"></div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
    const ab = el.querySelector("#ab");
    ({ accounts, settings, dets, items }[tab] || accounts)(ab, draw);
  };
  draw();
}

const genPw = () => { const w = "abcdefghjkmnpqrstuvwxyz23456789"; const a = crypto.getRandomValues(new Uint32Array(12)); return [...a].map((x, i) => (i === 4 || i === 8 ? "-" : "") + w[x % w.length]).join(""); };
const detOpts = (cur) => S.dets.map((x) => `<option value="${x.id}"${x.id === cur ? " selected" : ""}>Det ${esc(x.code)}</option>`).join("");
const roleOpts = (cur) => ROLES.map((r) => `<option value="${r}"${r === cur ? " selected" : ""}>${ROLE_LABEL[r]}: ${ROLE_HELP[r]}</option>`).join("");

function accounts(el, redraw) {
  const ps = [...T("profiles")].sort(by((p) => ROLES.indexOf(p.role) + (p.staff_group || "") + p.display_name));
  el.innerHTML = `<div class="toolbar"><button class="btn primary" id="new">New account</button><button class="btn" id="bulk">Create several</button>${T("profiles").some((p) => !p.cadet_id && (p.role === "gmc" || p.role === "poc")) ? `<button class="btn" id="auto">Link accounts by name</button>` : ""}<span class="sp"></span><span class="mut small">Logins are usernames. People change their own password from the menu under their name.</span></div>
    <div class="panel tablewrap"><table class="t"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Roster row</th><th>Detachment</th><th>Group</th><th></th></tr></thead><tbody>
    ${ps.map((p) => `<tr><td><b>${esc(p.display_name)}</b>${p.active ? "" : ' <span class="tag bad">disabled</span>'}</td><td>${esc(p.username)}</td><td>${esc(ROLE_LABEL[p.role])}</td><td>${p.cadet_id ? esc(rosterName(p.cadet_id)) : p.role === "gmc" || p.role === "poc" ? '<span class="tag warn">not linked</span>' : ""}</td><td>${p.all_detachments ? "All" : esc(detName(p.detachment_id))}</td><td>${esc(p.staff_group || "")}</td>
      <td class="num nowrap row-acts"><button class="btn small" data-edit="${p.id}">Edit</button> <button class="btn small" data-pw="${p.id}">Reset password</button></td></tr>`).join("")}
    </tbody></table></div>
    <p class="note" style="margin-top:12px">Link each cadet's account to their roster row (Edit, or Link accounts by name) so they see their own attendance and PFRA, their position, and posts aimed at their class, flight or directorate. Flights and directorates come from the <a href="#/org">org chart</a>.</p>
    <p class="note">Group is what the rankings use for "each group equal" (for example A3/A1, A2/A5, Cadre). A shared login for a whole group works, but its ranking counts as one person.</p>`;
  const refresh = async () => { stale("profiles"); await need("profiles"); redraw(); };
  linkByName(el, redraw);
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
      // The account exists now, so a failed link only gets a warning (trying again would say the username is taken).
      made = f;
      if (f.cadet_id && uid && !S.missing.portal) made.linkErr = (await sb.from("profiles").update({ cadet_id: f.cadet_id }).eq("id", uid)).error?.message;
    }, { wide: true, okText: "Create", onOpen: (d) => {
      const sel = d.querySelector("[name=cadet_id]"), f = d.querySelector("form");
      sel.onchange = () => {
        const c = T("cadets").find((x) => x.id === sel.value); if (!c) return;
        f.display_name.value = `C/${c.last_name}${c.first_name ? ", " + c.first_name[0] : ""}`;
        f.username.value = (((c.first_name || "")[0] || "") + c.last_name).toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
        f.role.value = c.tier === "POC" ? "poc" : "gmc";
        f.detachment_id.value = String(c.detachment_id);
      };
    } });
    if (made) { toast(made.linkErr ? `Created ${made.username}, but the roster row didn't link (${made.linkErr}). Link it with Edit.` : `Created ${made.username}.`, made.linkErr ? "err" : undefined); refresh(); }
  };
  el.querySelector("#bulk").onclick = async () => {
    let created = [];
    await editDialog("Create several accounts", `<p class="note">One person per line: <b>name, username, role, group</b>. Role is admin, cadre, poc or gmc. Leave off the group for people without one. Cadet accounts are linked to their roster row by name when the name matches exactly one cadet. Passwords are made up for you and shown once at the end so you can print or download them.</p>
      <textarea name="lines" style="min-height:200px" placeholder="C/Ngo, S, sngo, poc, A3/A1&#10;C/Bury, M, mbury, poc, A2/A5&#10;Capt Smith, jsmith, cadre, Cadre"></textarea>
      <div class="form" style="margin-top:10px"><label class="f">Detachment<select name="detachment_id">${detOpts(S.me.detachment_id)}</select></label></div>`, async (f) => {
      const rows = f.lines.split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
        const parts = l.split(",").map((x) => x.trim());
        // The name may contain a comma ("C/Ngo, S"), so read from the end. The group is optional: it's there when the
        // field before the last one is a role.
        const group = ROLES.includes((parts[parts.length - 2] || "").toLowerCase()) ? parts.pop() : "";
        const role = parts.pop(), username = parts.pop();
        return { display_name: parts.join(", "), username: (username || "").toLowerCase(), role: (role || "").toLowerCase(), group };
      });
      const badRow = rows.find((r) => !r.display_name || !/^[a-z0-9._-]{3,32}$/.test(r.username) || !ROLES.includes(r.role));
      if (badRow) throw new Error(`Check this line: ${badRow.display_name || "?"}, ${badRow.username || "?"}, ${badRow.role || "?"}`);
      const pool = T("cadets").filter((c) => c.detachment_id === Number(f.detachment_id));
      const taken = new Set(T("profiles").map((x) => x.cadet_id).filter(Boolean));
      for (const r of rows) {
        if (created.some((c) => c.username === r.username)) continue;
        const pw = genPw();
        const res = await sb.rpc("admin_create_user", { p_username: r.username, p_display_name: r.display_name, p_password: pw, p_role: r.role, p_detachment: Number(f.detachment_id), p_all_detachments: false, p_group: r.group || null });
        let linked = "";
        if (!res.error && res.data && (r.role === "gmc" || r.role === "poc") && !S.missing.portal) {
          const m = matchCadet(r.display_name, pool.filter((c) => !taken.has(c.id)));
          if (m.cadet && !(await sb.from("profiles").update({ cadet_id: m.cadet.id }).eq("id", res.data)).error) { linked = `C/${m.cadet.last_name}`; taken.add(m.cadet.id); }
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
    const p = T("profiles").find((x) => x.id === b.dataset.edit), self = p.id === S.me.id;
    const okd = await editDialog(`Edit ${p.display_name}`, `<div class="form">
      <label class="f">Name<input type="text" name="display_name" required value="${esc(p.display_name)}"></label>
      <label class="f">Group<input type="text" name="staff_group" value="${esc(p.staff_group || "")}"></label>
      <label class="f wide">Role<select name="role"${self ? " disabled" : ""}>${roleOpts(p.role)}</select></label>
      <label class="f wide">Roster row<select name="cadet_id">${rosterOpts(p)}</select></label>
      <label class="f">Detachment<select name="detachment_id">${detOpts(p.detachment_id)}</select></label>
      <label class="check"><input type="checkbox" name="all"${p.all_detachments ? " checked" : ""}> Sees every detachment</label>
      <label class="check"><input type="checkbox" name="active"${p.active ? " checked" : ""}${self ? " disabled" : ""}> Can sign in and see data</label></div>
      ${self ? `<p class="note">This is your own account, so its role and sign-in stay as they are: another admin can change them.</p>` : `<p class="dlg-danger"><button type="button" class="btn small danger" id="delAcct">Delete this account</button><span class="mut small">To keep their history, untick "Can sign in" instead.</span></p>`}`, async (f) => {
      ok(await sb.from("profiles").update({ display_name: f.display_name.trim(), staff_group: f.staff_group.trim() || null, detachment_id: Number(f.detachment_id), all_detachments: !!f.all, ...(self ? {} : { role: f.role, active: !!f.active }), ...(S.missing.portal ? {} : { cadet_id: f.cadet_id || null }) }).eq("id", p.id));
    }, { wide: true, onOpen: (d) => {
      const del = d.querySelector("#delAcct");
      if (del) del.onclick = async () => {
        d.querySelector("[data-cancel]").click();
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

// Link cadet accounts to roster rows by matching names (the rest are linked one by one with Edit).
function linkByName(el, redraw) {
  el.querySelector("#auto")?.addEventListener("click", async () => {
    // Each account is matched against the free roster rows of its own detachment; a row goes to one account at most.
    const taken = new Set(T("profiles").map((p) => p.cadet_id).filter(Boolean)), plan = [], none = [];
    T("profiles").filter((p) => !p.cadet_id && (p.role === "gmc" || p.role === "poc")).forEach((p) => {
      const c = matchCadet(p.display_name, T("cadets").filter((x) => x.detachment_id === p.detachment_id && !taken.has(x.id))).cadet;
      if (c) { taken.add(c.id); plan.push({ p, c }); } else none.push(p);
    });
    if (!plan.length) return toast("No account names matched a roster row. Link them one by one with Edit.", "err");
    const okd = await editDialog("Link accounts by name", `<p class="note">These account names match one roster row each. Untick any that are wrong.</p><div class="tablewrap" style="max-height:50vh;overflow:auto"><table class="t"><tbody>${plan.map((x, i) => `<tr><td><label class="check"><input type="checkbox" name="i" value="${i}" checked> ${esc(x.p.display_name)} <span class="mut">(${esc(x.p.username)})</span></label></td><td>${icon("arrow", "sep")}C/${esc(x.c.last_name)}${x.c.first_name ? ", " + esc(x.c.first_name) : ""}</td></tr>`).join("")}</tbody></table></div>${none.length ? `<p class="note">No match, so link these with Edit: ${esc(none.map((p) => p.display_name).join("; "))}.</p>` : ""}`, async (f) => {
      for (const i of [].concat(f.i || []).filter((v) => v !== "")) { const x = plan[+i]; ok(await sb.from("profiles").update({ cadet_id: x.c.id }).eq("id", x.p.id)); }
    }, { okText: "Link them", wide: true });
    if (okd) { stale("profiles"); await need("profiles"); toast("Linked."); redraw(); }
  });
}

// Semesters: starting one resets attendance percentages, the unexcused ladder and week numbers from its first day.
// Each row links back to that semester's attendance and schedule, and can be renamed, moved or deleted.
const termDate = (t) => t.start || t.first || "";
const termEnd = (ts, t) => { const nx = ts[ts.indexOf(t) + 1]; return nx ? addDays(nx.start, -1) : ""; };
function semesters(d) {
  const ts = termsFor(d.id), cur = termOf(d.id, today());
  const evs = T("events").filter((e) => e.detachment_id === d.id);
  const count = (t) => { const end = termEnd(ts, t); return evs.filter((e) => e.event_date >= t.start && (!end || e.event_date <= end)).length; };
  const row = (t) => {
    const from = termDate(t), end = termEnd(ts, t), n = count(t), key = `${d.id}|${esc(t.start)}`;
    return `<tr><td><b>${esc(t.name)}</b>${t.start === cur.start ? ' <span class="tag">current</span>' : t.start > today() ? ' <span class="tag away">upcoming</span>' : ""}</td>
      <td>${t.start ? esc(fmtDayY(t.start)) : `<span class="mut">${t.first ? `first event ${esc(fmtDayY(t.first))}` : "no events yet"}</span>`}${end ? `<span class="mut"> to ${esc(fmtDayY(end))}</span>` : ""}</td>
      <td class="num sem-n-ev" data-n="${n === 1 ? "event" : "events"}">${n}</td>
      <td class="num sem-acts">${from ? `<a class="btn small" href="#/attendance?tab=tracker&amp;term=${from}">Attendance</a><a class="btn small" href="#/calendar?view=semester&amp;term=${from}">Schedule</a>` : ""}<button class="btn small" data-edterm="${key}">Edit</button><button class="btn small danger" data-delterm="${key}">Delete</button></td></tr>`;
  };
  return `<div class="panel section"><h2>Semesters · Det ${esc(d.code)}</h2>
    <p class="note">Attendance percentages, the unexcused ladder and "Add a week of events" count within one semester, so a new semester starts again at week 1 (PT 1.1, LLAB 1). Earlier semesters stay on the site: open one's attendance or schedule from here, or pick it from the Semester menu on those pages.</p>
    <div class="tablewrap"><table class="t sem-t"><thead><tr><th>Semester</th><th>Dates</th><th class="num">Events</th><th></th></tr></thead><tbody>${[...ts].reverse().map(row).join("")}</tbody></table></div>
    <div class="toolbar" style="margin-top:12px"><button class="btn primary" data-newterm="${d.id}">Add a semester</button></div></div>`;
}
// Who can change attendance: an office on the org chart, and everyone above it in the chain (the database checks
// the same rule, app.attendance_ok). Saved as det_settings.data.attendance_office = { box, title }.
function attOffice(d) {
  const flat = orgTree(orgOf(d.id)).flat, o = attendanceOffice(d.id), chain = attendanceChain(d.id).reverse();
  const who = (n) => n.holders.map((h) => h.label).filter(Boolean).join(", ");
  // Holders count once their roster entry has an account linked to it (Accounts).
  const linked = new Set(T("profiles").filter((p) => p.cadet_id && p.active !== false).map((p) => p.cadet_id));
  const person = (h) => `${esc(h.label || "Someone")}${h.cadet_id && linked.has(h.cadet_id) ? "" : ' <span class="tag away">no account linked</span>'}`;
  const now = !o ? "Every POC, plus cadre and admins."
    : !o.node ? `<span class="neg">${esc(o.title || "The office picked")} is gone from the org chart, so only cadre and admins can change attendance. Pick the office again.</span>`
    : `<ol class="att-chain">${chain.map((n) => `<li><b>${esc(n.title)}</b> ${n.holders.length ? n.holders.map(person).join(", ") : '<span class="mut">open</span>'}</li>`).join("")}</ol><span class="mut">Plus cadre and admins.</span>`;
  return `<div class="panel section" data-attoff="${d.id}"><h2>Who can change attendance · Det ${esc(d.code)}</h2>
    <p class="note">Pick the office on the org chart that runs attendance. The POC in it and every POC above it in the chain can take and change everyone's attendance and notes. Other POC can still see everything. Cadre and admins always can. Each flight commander still marks their own flight, and so do each week's GMC flight roles (ACCO, DACCO, Flt/CC, Flt/CD, Flt/PTL).</p>
    <div class="form"><label class="f">Attendance office<select name="office"${flat.length ? "" : " disabled"}>
      <option value=""${o ? "" : " selected"}>Every POC</option>
      ${o && !o.node ? `<option value="${esc(o.box)}" selected>${esc(o.title || "Gone")} (gone from the chart)</option>` : ""}
      ${flat.map((n) => `<option value="${esc(n.id)}"${o && o.node && o.node.id === n.id ? " selected" : ""}>${esc(n.title)}${who(n) ? ` · ${esc(who(n))}` : " · open"}</option>`).join("")}
    </select></label></div>
    ${flat.length ? "" : `<p class="note">There's no org chart yet. Build it from <a href="#/org">Wing › Org chart</a>, then pick the office here.</p>`}
    <div class="att-now"><span class="lbl">Right now that's</span>${now}</div></div>`;
}
// Rename a semester or move its first day (between its neighbours). The unnamed semester before the first recorded
// one gets recorded here, so it keeps the name.
async function editSemester(det, t, redraw) {
  const ts = termsFor(det), i = ts.indexOf(t), prev = ts[i - 1], next = ts[i + 1];
  const lo = prev ? addDays(prev.start || prev.first || "", 1) : "", hi = next ? addDays(next.start, -1) : t.implicit && t.first ? t.first : "";
  const start0 = t.start || (t.first ? weekStart(t.first) : today());
  const ok1 = await editDialog(`Edit ${t.name}`, `<div class="form">
      <label class="f">Name<input type="text" name="name" required maxlength="60" value="${esc(t.name)}"></label>
      <label class="f">First day<input type="date" name="start" required value="${esc(start0)}"${prev && lo ? ` min="${lo}"` : ""}${hi ? ` max="${hi}"` : ""}></label></div>
    <p class="note" style="margin-top:12px">Moving the first day moves events between this semester and the one ${prev ? "before" : "after"} it: attendance percentages, the unexcused ladder and week numbers follow. Nothing is deleted.</p>`, async (f) => {
    const nm = f.name.trim(), start = f.start;
    if (!nm || !start) throw new Error("Give the semester a name and a first day.");
    if (prev && lo && start < lo) throw new Error(`The first day has to be after ${fmtDayY(addDays(lo, -1))}, when ${prev.name} ${prev.start ? "started" : "had its first event"}.`);
    if (next && start >= next.start) throw new Error(`The first day has to be before ${fmtDayY(next.start)}, when ${next.name} starts.`);
    if (t.implicit && t.first && start > t.first) throw new Error(`The first day can't be after ${fmtDayY(t.first)}, ${t.name}'s first event.`);
    if (ts.some((x) => x !== t && !x.implicit && x.name.trim().toLowerCase() === nm.toLowerCase())) throw new Error(`There's already a semester called ${nm}.`);
    await saveSettings(det, (data) => {
      const kept = (data.terms || []).filter((x) => x && x.start && x.start !== t.start);
      return { ...data, terms: [...kept, { name: nm, start }].sort((a, b) => (a.start < b.start ? -1 : 1)) };
    });
  }, { okText: "Save" });
  if (ok1) { toast("Semester saved."); redraw(); }
}
// Two ways to delete: take the semester off the list (its records stay and count with the one before), or delete
// it with everything dated in it (public.delete_semester, which counts first; the name has to be typed).
const WIPED = ["events", "attendance", "opords", "opord_events", "signups", "opord_signatures", "form2_plans", "schedule_items", "evaluations", "form2s", "inspections", "discipline", "pfa_tests", "pfa_results", "flight_roles", "weekly_reports", "tasks", "task_done", "taskings", "tasking_log", "ranking_cycles", "det_settings"];
const COUNT_LABEL = [["events", "event"], ["attendance", "attendance mark"], ["opords", "OPORD"], ["schedule_items", "schedule line"], ["evaluations", "evaluation"], ["form2s", "Form 2"], ["inspections", "inspection"], ["discipline", "discipline record"], ["pfa_tests", "PFRA test", "PFRA tests (with their scores)"], ["flight_roles", "flight rotation slot"], ["weekly_reports", "weekly report"], ["tasks", "To-do item"], ["taskings", "tasking"], ["ranking_cycles", "ranking cycle"]];
async function deleteSemester(det, t, redraw) {
  const ts = termsFor(det), i = ts.indexOf(t), prev = ts[i - 1], end = termEnd(ts, t);
  const span = `${t.start ? fmtDayY(t.start) : t.first ? `its first event (${fmtDayY(t.first)})` : "the start"} ${end ? `to ${fmtDayY(end)}` : "on, with no end date"}`;
  const p_start = t.implicit ? null : t.start;
  let counted = null, missing = false, how = t.implicit ? "all" : "merge";
  const done = await editDialog(`Delete ${t.name}?`, `<div class="sem-del">
      ${t.implicit ? "" : `<label class="sem-opt"><input type="radio" name="how" value="merge" checked><span><b>Remove the semester only</b><span class="mut">Nothing else is deleted. Its events, attendance and records stay, and count with ${prev ? esc(prev.name) : "an unnamed earlier semester"}.</span></span></label>`}
      <label class="sem-opt"><input type="radio" name="how" value="all"${t.implicit ? " checked" : ""}><span><b>Delete the semester and everything in it</b><span class="mut">Everything dated ${esc(span)}. This can't be undone. Cadets, accounts, the org chart and resources stay.</span></span></label>
    </div>
    <div class="sem-all" data-all${t.implicit ? "" : " hidden"}><ul class="sem-n" data-counts><li class="mut">Counting…</li></ul>
      <label class="f"><span>To confirm, type <b>${esc(t.name)}</b></span><input type="text" name="confirm" autocomplete="off" spellcheck="false"></label></div>`, async (f) => {
    if ((f.how || how) === "merge") {
      await saveSettings(det, (data) => ({ ...data, terms: (data.terms || []).filter((x) => x.start !== t.start) }));
      return;
    }
    if (missing) throw new Error("Run supabase/migrations/20261218000000_semester_delete.sql in the Supabase SQL Editor first.");
    if (f.confirm.trim().toLowerCase() !== t.name.trim().toLowerCase()) throw new Error(`Type ${t.name} to confirm.`);
    counted = ok(await sb.rpc("delete_semester", { p_det: det, p_start, p_dry: false }));
    stale(...WIPED);
    await need("det_settings", "events");
  }, { okText: t.implicit ? "Delete everything" : "Remove semester", danger: true, onOpen: (d) => {
    const all = d.querySelector("[data-all]"), btn = d.querySelector("button[type=submit]"), list = d.querySelector("[data-counts]");
    d.querySelectorAll("[name=how]").forEach((r) => (r.onchange = () => {
      how = r.value; all.hidden = how !== "all"; btn.textContent = how === "all" ? "Delete everything" : "Remove semester";
      if (how === "all") d.querySelector("[name=confirm]").focus();
    }));
    sb.rpc("delete_semester", { p_det: det, p_start, p_dry: true }).then(({ data, error }) => {
      if (error) {
        missing = /delete_semester|schema cache|function/i.test(error.message);
        list.innerHTML = `<li class="err">${missing ? "This needs a database update first: run <b>supabase/migrations/20261218000000_semester_delete.sql</b> in the Supabase SQL Editor." : esc(error.message)}</li>`;
        return;
      }
      const lines = COUNT_LABEL.filter(([k]) => data[k] > 0).map(([k, one, many]) => `<li>${data[k] === 1 ? `1 ${one}` : `${data[k]} ${many || one + "s"}`}</li>`);
      list.innerHTML = lines.length ? `<li class="mut">This deletes:</li>` + lines.join("") : `<li class="mut">Nothing is dated in it, so only the semester itself goes.</li>`;
    });
  } });
  if (!done) return;
  if (counted) {
    const n = COUNT_LABEL.filter(([k]) => counted[k] > 0).map(([k, one, many]) => (counted[k] === 1 ? `1 ${one}` : `${counted[k]} ${(many || one + "s").replace(/ \(.*\)/, "")}`));
    toast(`${t.name} deleted${n.length ? `, with ${n.slice(0, 3).join(", ")}${n.length > 3 ? " and more" : ""}` : ""}.`);
  } else toast(`${t.name} removed. Its records now count with ${prev ? prev.name : "the semester before"}.`);
  redraw();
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
    await saveSettings(det, (data) => ({ ...data, terms: [...earlier, ...kept.map(({ name, start }) => ({ name, start })), { name: nm, start }] }));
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

// The detachment's location, for the OPORD's weather: "38.8895, -77.0353" the way Google Maps copies it (N, S, E and W
// work too). It's checked against the time zone, so a longitude typed without its minus sign isn't taken for Asia.
const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const offsetH = (tz) => {
  const d = new Date(), p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(d).map((x) => [x.type, x.value]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - d.getTime()) / 36e5;
};
function parseLocation(text, tzText) {
  if (!text.trim()) return undefined;
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?$/i);
  if (!m) throw new Error("Check the location: latitude, then longitude, like 38.8895, -77.0353.");
  const lat = /s/i.test(m[2] || "") ? -Math.abs(m[1]) : +m[1], lon = /w/i.test(m[4] || "") ? -Math.abs(m[3]) : +m[3];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error("Check the location: latitude goes from -90 to 90 and longitude from -180 to 180.");
  const tz = tzText.trim() || HERE;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); } catch { throw new Error(`"${tz}" isn't a time zone this browser knows. Pick one from the list, like America/New_York.`); }
  if (Math.abs(offsetH(tz) - lon / 15) > 3) throw new Error(`${lat}, ${lon} is a long way from ${tz}. Longitudes west of Greenwich are negative: the US runs from about -65 to -170.`);
  return { lat: +lat.toFixed(5), lon: +lon.toFixed(5), tz };
}

function settings(el, redraw) {
  el.innerHTML = S.dets.map((d) => {
    const s = settingsFor(d.id), loc = s.location;
    const lad = (l) => l.map((r) => `${r.n} | ${r.action}`).join("\n");
    return semesters(d) + attOffice(d) + `<form class="panel section" data-det="${d.id}"><h2>Det ${esc(d.code)}</h2><div class="form">
      <label class="f">PFRA: flag below<input type="number" step="0.5" min="0" max="100" required name="pfa_pass" value="${esc(s.pfa_pass)}"></label>
      <label class="f">PFRA: highlight at or above<input type="number" step="0.5" min="0" max="100" required name="pfa_top" value="${esc(s.pfa_top)}"></label>
      <label class="f">Attendance goal (%)<input type="number" min="0" max="100" required name="attendance_goal" value="${esc(Math.round(s.attendance_goal * 100))}"></label>
      <label class="f">Inspection pass mark (out of 100)<input type="number" step="0.5" min="0" max="100" required name="insp_pass" value="${esc(s.insp_pass)}"></label>
      <label class="f">Location <span class="mut">latitude, longitude</span><input type="text" name="latlon" value="${loc ? esc(`${loc.lat}, ${loc.lon}`) : ""}" placeholder="38.8895, -77.0353" autocomplete="off" spellcheck="false"></label>
      <label class="f">Time zone<input type="text" name="tz" list="tzs" value="${esc((loc && loc.tz) || HERE)}" autocomplete="off" spellcheck="false"></label>
      <p class="wide note" style="margin:-4px 0 0">The location is for the OPORD's weather: <b>Fill the weather</b> in the OPORD editor works out sunrise and sunset there and gets the National Weather Service forecast. In Google Maps, right-click the detachment and click the numbers at the top of the menu to copy them.</p>
      <label class="f wide">Unexcused PT ladder: <span class="mut">count | action, one per line</span><textarea name="ladder_pt" style="min-height:140px">${esc(lad(s.ladder_pt))}</textarea></label>
      <label class="f wide">Unexcused LLAB ladder<textarea name="ladder_llab">${esc(lad(s.ladder_llab))}</textarea></label>
      <label class="f wide">Standard flight positions <span class="mut">name | how many, one per line. Each flight commander can change their own flight's list.</span><textarea name="positions" style="min-height:160px">${esc(unitsFor(d.id).positions.map((x) => `${x.name} | ${x.slots}`).join("\n"))}</textarea></label>
    </div><div class="toolbar"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-reset>Back to defaults</button></div></form>`;
  }).join("") + `<datalist id="tzs">${(Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : []).map((z) => `<option value="${z}">`).join("")}</datalist>`;
  const parsePos = (t) => [...new Set(t.split(/\n/).map((x) => x.trim()).filter(Boolean))].map((l) => { const [n, k] = l.split("|"); return { name: n.trim().slice(0, 60), slots: Math.min(6, Math.max(1, parseInt(k, 10) || 1)) }; }).filter((x) => x.name);
  // "3 | Letter of counseling": a line without a number first would apply from the first absence, so it's refused.
  const parseLad = (t) => t.split(/\n/).filter((l) => l.trim()).map((l) => {
    const m = l.match(/^\s*(\d+)\s*\|(.+)$/);
    if (!m || !m[2].trim()) throw new Error(`Check this ladder line: "${l.trim()}". Write the count, a bar, then the action, like 3 | Letter of counseling.`);
    return { n: +m[1], action: m[2].trim() };
  });
  el.querySelectorAll("form[data-det]").forEach((f) => {
    const det = Number(f.dataset.det);
    // Keeps the keys this form doesn't edit (semesters, To-do owners, the rest of the units block). An empty location removes it.
    const save = async (change) => {
      try { await saveSettings(det, (data) => ({ ...data, ...change(data) })); toast("Settings saved."); redraw(); } catch (e) { toast(e.message, "err"); }
    };
    f.onsubmit = (e) => {
      e.preventDefault();
      let lad, location;
      try { lad = { ladder_pt: parseLad(f.ladder_pt.value), ladder_llab: parseLad(f.ladder_llab.value) }; location = parseLocation(f.latlon.value, f.tz.value); } catch (x) { return toast(x.message, "err"); }
      save((data) => ({ pfa_pass: +f.pfa_pass.value, pfa_top: +f.pfa_top.value, attendance_goal: +f.attendance_goal.value / 100, insp_pass: +f.insp_pass.value, units: { ...(data.units || {}), positions: parsePos(f.positions.value) }, ...lad, location }));
    };
    f.querySelector("[data-reset]").onclick = async () => {
      if (await confirmDialog("Go back to the default settings?", "The cutoffs, both unexcused ladders and the standard flight positions go back to the defaults. Semesters, To-do owners and the location stay.", "Use defaults")) save((data) => ({ ...DEFAULT_SETTINGS, units: { ...(data.units || {}), positions: undefined } }));
    };
  });
  el.querySelectorAll("[data-attoff] select").forEach((sel) => (sel.onchange = async () => {
    const det = Number(sel.closest("[data-attoff]").dataset.attoff), v = sel.value;
    const box = v ? orgOf(det).find((p) => p.id === v) : null;
    try {
      await saveSettings(det, (data) => {
        const next = { ...data };
        if (box) next.attendance_office = { box: box.id, title: box.title };
        else if (!v) delete next.attendance_office;
        return next;
      });
      toast(v ? `Attendance: ${box ? box.title : "unchanged"} and the offices above it.` : "Every POC can change attendance again.");
      redraw();
    } catch (e) { toast(e.message, "err"); redraw(); }
  }));
  el.querySelectorAll("[data-newterm]").forEach((b) => (b.onclick = () => newSemester(Number(b.dataset.newterm), redraw)));
  const termAt = (key) => { const [det, start] = key.split("|"), id = Number(det); return [id, termsFor(id).find((x) => x.start === start)]; };
  el.querySelectorAll("[data-edterm]").forEach((b) => (b.onclick = () => { const [id, t] = termAt(b.dataset.edterm); if (t) editSemester(id, t, redraw); }));
  el.querySelectorAll("[data-delterm]").forEach((b) => (b.onclick = () => { const [id, t] = termAt(b.dataset.delterm); if (t) deleteSemester(id, t, redraw); }));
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
  el.querySelectorAll("[data-act]").forEach((c) => (c.onchange = async () => { try { ok(await sb.from("eval_items").update({ active: c.checked }).eq("id", Number(c.dataset.act))); stale("eval_items"); await need("eval_items"); } catch (e) { c.checked = !c.checked; toast(e.message, "err"); } }));
  el.querySelector("#addIt").onclick = () => editDialog("Add evaluation item", `<div class="form"><label class="f">Code<input type="text" name="code" required placeholder="8.1"></label><label class="f">Kind<select name="kind"><option value="sob">SOB</option><option value="trait">Trait</option></select></label><label class="f wide">Text<input type="text" name="label" required></label></div>`, async (f) => {
    ok(await sb.from("eval_items").insert({ code: f.code.trim(), label: f.label.trim(), kind: f.kind, sort: (Math.max(0, ...its.map((i) => i.sort)) + 10) }));
    stale("eval_items"); await need("eval_items");
  }).then((x) => x && redraw());
}
