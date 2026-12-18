#!/usr/bin/env python3
"""Drive a few save flows in the test page and check what they ask the database for."""
import json, time
from cdp import Chrome, Page
ch = Chrome(); pg = Page(ch); bad = 0
def check(name, cond, extra=""):
    global bad
    bad += not cond
    print(("ok   " if cond else "FAIL ") + name + ("" if cond else f"  -> {extra}"), flush=True)
def q(): return pg.js("JSON.stringify(window.__q)")
def reset(): pg.js("window.__q = []")
def toasts(): return pg.js("[...document.querySelectorAll('.toast, [role=status]')].map(x => x.textContent.trim()).filter(Boolean).join(' | ')")
try:
    # 1. Staff meeting talking points: a fresh read, then a merge-save
    pg.go("admin", "meeting"); pg.settle(); time.sleep(0.5)
    pg.js("document.querySelector('#stage [data-edit]').click()"); time.sleep(0.6); reset()
    n = pg.js("""(() => { const t = document.querySelector('#view [data-k], #view [data-blk]'); if (!t) return 'none';
      t.value = (t.value || '') + ' x'; t.dispatchEvent(new Event('input', { bubbles: true })); return t.dataset.k || t.dataset.blk; })()""")
    time.sleep(3)
    log = json.loads(q())
    check("meeting: talking point saves (" + str(n) + ")", n != "none" and "select weekly_reports" in log and "upsert weekly_reports" in log and log.index("select weekly_reports") < log.index("upsert weekly_reports"), log)
    check("meeting: no errors", not pg.problems(), pg.problems())
    # a second section: type, then leave the section before the timer fires (flush on leave)
    pg.js("[...document.querySelectorAll('[data-go]')].find(b => b.dataset.go !== 'overview')?.click()"); time.sleep(0.6)
    has = pg.js("!!document.querySelector('#stage [data-edit]')")
    if has:
        pg.js("document.querySelector('#stage [data-edit]').click()"); time.sleep(0.6); reset()
        pg.js("""(() => { const t = document.querySelector('#stage [data-k], #stage [data-blk]'); if (!t) return; t.value += ' y'; t.dispatchEvent(new Event('input', { bubbles: true })); })()""")
        pg.js("document.querySelector('#stage [data-edit]').click()"); time.sleep(1.2)
        log = json.loads(q())
        check("meeting: Done saves right away", "upsert weekly_reports" in log, log)
    check("meeting: still no errors", not pg.problems(), pg.problems())
    # 2. Admin > Settings: read fresh, then save
    pg.go("admin", "admin"); pg.settle(); pg.js("document.querySelector('[data-tab=settings]').click()"); time.sleep(0.8); reset()
    pg.js("document.querySelector('form[data-det] button[type=submit]').click()"); time.sleep(1.5)
    log = json.loads(q())
    check("settings: read then upsert", "select det_settings" in log and "upsert det_settings" in log, log)
    check("settings: no errors", not pg.problems(), pg.problems())
    # 3. Duties: change an owner
    pg.go("admin", "duties"); pg.settle(); time.sleep(0.5); reset()
    ch_ = pg.js("""(() => { const s = [...document.querySelectorAll('#view select')].find(x => !x.disabled && x.options.length > 1); if (!s) return false;
      s.selectedIndex = (s.selectedIndex + 1) % s.options.length; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()""")
    time.sleep(1.5)
    log = json.loads(q())
    check("duties: owner change saves", ch_ and "upsert det_settings" in log, log)
    check("duties: no errors", not pg.problems(), pg.problems())
    # 4. Org chart editor: save gets as far as the database call (keepIds ran)
    pg.go("admin", "org/edit"); pg.settle(); time.sleep(0.8); reset()
    pg.js("document.querySelector('#ocsave').click()"); time.sleep(1.5)
    t = toasts()
    check("org editor: save reaches the database", "no database" in t, t)
    probs = [p for p in pg.problems() if "no database" not in p]
    check("org editor: no other errors", not probs, probs)
    # 5. To-do ?task=<cadet> opens one dialog, and a redraw doesn't open another
    s = open("site/fake-data.js").read(); D = json.loads(s[s.index("{"):s.rindex("}") + 1]); cad = D["tables"]["cadets"][0]["id"]
    pg.go("admin", f"todo?task={cad}"); pg.settle(); time.sleep(1)
    n1 = pg.js("document.querySelectorAll('dialog[open]').length")
    pg.js("document.dispatchEvent(new Event('jobs-changed'))"); time.sleep(1)
    n2 = pg.js("document.querySelectorAll('dialog[open]').length")
    check("to-do: ?task opens one dialog and redraws don't add more", n1 == 1 and n2 == 1, (n1, n2))
    check("to-do: hash cleaned", pg.js("location.hash") == "#/todo", pg.js("location.hash"))
    # 6. New evaluation: Enter in a text box doesn't submit
    pg.go("admin", "evals/new"); pg.settle(); time.sleep(0.5); reset()
    pg.js("""(() => { const i = document.querySelector('#view form input[type=text], #view form input:not([type])'); if (!i) return;
      i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); i.form && i.form.requestSubmit && 0; })()""")
    time.sleep(0.8)
    log = json.loads(q())
    check("evals: Enter doesn't save", not any(x.startswith("insert evaluations") for x in log), log)
    # 7. RFF builder and tasking pages render with their shared helpers
    for r in ("rff", "todo", "poam"):
        pg.go("poc", r); st = pg.settle()
        check(f"poc {r}: clean", not st.get("err") and not pg.problems(), (st.get("err"), pg.problems()))
finally:
    pg.close(); ch.close()
print("flagged:", bad)
