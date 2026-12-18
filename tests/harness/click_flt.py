#!/usr/bin/env python3
"""Flight attendance taker: mark statuses on the sheet, check people in, mark everyone present; print what the page shows."""
import json, sys, time
from cdp import Chrome, Page
EV = sys.argv[1]
ch = Chrome()
try:
    pg = Page(ch, 1280, 900, light=True)
    pg.go("gmc", f"attendance/event/{EV}", "duty=ACCO"); pg.settle(); time.sleep(0.5)
    q = lambda: json.loads(pg.js("JSON.stringify({ pressed: [...document.querySelectorAll('#view .stat-row button[aria-pressed=true]')].map(b => b.closest('tr').querySelector('.nm b').textContent + ':' + b.dataset.s), facts: [...document.querySelectorAll('#view .fact')].map(f => f.textContent.replace(/\\s+/g,' ').trim()), q: window.__q.slice(-3), toast: [...document.querySelectorAll('.toast')].map(t => t.textContent) })"))
    pg.js("document.querySelector('#view .stat-row button[data-s=late]').click()"); time.sleep(0.5)
    print("after Late:", q())
    pg.js("document.querySelector('#view .stat-row button[data-s=\"\"]').click()"); time.sleep(0.5)
    print("after clear:", q())
    pg.js("document.querySelector('#allP').click()"); time.sleep(0.7)
    print("after all present:", q())
    pg.go("gmc", f"attendance/event/{EV}?mode=checkin", "duty=ACCO"); pg.settle(); time.sleep(0.5)
    pg.js("document.querySelector('#view [data-show=todo]').click()"); time.sleep(0.3)
    before = pg.js("document.querySelectorAll('#view ul.ci li').length")
    print("check-in, not marked:", before, json.loads(pg.js("JSON.stringify([...document.querySelectorAll('#view .ci-n')].map(x => x.textContent))")))
    pg.go("gmc", "", "duty=ACCO"); pg.settle(); time.sleep(0.6)
    print("today waiting:", json.loads(pg.js("JSON.stringify([...document.querySelectorAll('.wo .wo-r .wo-m')].map(x => x.textContent).filter(x => /marked/.test(x)))")))
    print("problems:", pg.problems() or "none")
finally:
    ch.close()
