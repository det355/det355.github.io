import { S, changePassword, ROLE_LABEL } from "../lib/data.js";
import { esc, toast } from "../lib/util.js";

export async function render(el) {
  el.innerHTML = `<div class="login"><h1>Your password</h1><p class="sub">${esc(S.me.display_name)} (${esc(S.me.username)}), ${esc(ROLE_LABEL[S.me.role] || S.me.role)}.</p>
    <form id="pw"><label class="f">New password<input type="password" name="a" minlength="8" autocomplete="new-password" required></label>
    <label class="f">Type it again<input type="password" name="b" minlength="8" autocomplete="new-password" required></label>
    <p class="err" id="e" hidden></p><button class="btn primary" type="submit">Change password</button></form>
    <p class="mut small" style="margin-top:16px"><a href="#/">Back</a></p></div>`;
  el.querySelector("#pw").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target, e = el.querySelector("#e");
    e.hidden = true;
    if (f.a.value !== f.b.value) { e.textContent = "The two passwords don't match."; e.hidden = false; return; }
    try { await changePassword(f.a.value); f.reset(); toast("Password changed."); }
    catch (x) { e.textContent = x.message; e.hidden = false; }
  };
}
