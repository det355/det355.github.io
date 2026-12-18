#!/usr/bin/env python3
"""Flight attendance: a cadet who is their flight's ACCO this week, next to the same cadet without the position,
and staff. Usage: look_flt.py <prefix>  (writes shots/<prefix>-*.png, prints what each page shows and any problems)"""
import json, pathlib, sys, time
from cdp import Chrome, Page
OUT = pathlib.Path(__file__).parent / "shots"
pre = sys.argv[1] if len(sys.argv) > 1 else "x"
SRC = (pathlib.Path(__file__).parent / "site/fake-data.js").read_text()
DATA = json.loads(SRC[SRC.index("{"):SRC.rindex("}") + 1])
import datetime
from cdp import TODAY as d  # the test page's (pinned) today, not the machine's
WS = d - datetime.timedelta(days=d.weekday())
evs = sorted(DATA["tables"]["events"], key=lambda e: e["event_date"])
this_week = [e for e in evs if WS.isoformat() <= e["event_date"] <= (WS + datetime.timedelta(days=6)).isoformat()]
last_week = [e for e in evs if (WS - datetime.timedelta(days=7)).isoformat() <= e["event_date"] < WS.isoformat()]
EV = next(e for e in this_week if e["kind"] == "PT")
OLD = last_week[0]

FACTS = """(() => {
  const t = (s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\\s+/g, ' ').trim());
  return JSON.stringify({
    navh: t('#side .nav-h'), staffLinks: t('#side .nav-h + nav a'), pos: t('.pos-c').join(''), posBtn: t('.pos-c .btn'),
    waiting: t('.wo .wo-r .wo-t').filter((x) => /attendance/i.test(x)), waitMeta: t('.wo .wo-r .wo-m').filter((x) => /marked/i.test(x)).slice(0, 2),
    sub: t('#view .ph p').slice(0, 1), weeks: t('#view .panel.section h2'), rows: t('#view table.t tbody tr td:nth-child(2) b'),
    next: t('#view .at-next h2'), sheet: t('#view table.t tbody tr .nm b'), ci: t('#view ul.ci .nm b'), tabs: t('#view .seg button'),
    empty: t('#view .panel.empty'), badge: t('#side [data-badge] .bd'), title: document.title });
})()"""

CASES = [
    # name, who, route, extra, w, h, light, mobile
    ("gmc-today", "gmc", "", "", 1280, 900, True, False),
    ("gmc-att", "gmc", "attendance", "", 1280, 900, True, False),
    ("acco-today", "gmc", "", "duty=ACCO", 1280, 900, True, False),
    ("acco-att", "gmc", "attendance", "duty=ACCO", 1280, 900, True, False),
    ("acco-sheet", "gmc", f"attendance/event/{EV['id']}", "duty=ACCO", 1280, 900, True, False),
    ("acco-checkin", "gmc", f"attendance/event/{EV['id']}?mode=checkin", "duty=ACCO", 1280, 900, True, False),
    ("acco-old", "gmc", f"attendance/event/{OLD['id']}", "duty=ACCO", 1280, 900, True, False),
    ("acco-att-dark", "gmc", "attendance", "duty=ACCO", 1280, 900, False, False),
    ("acco-today-phone", "gmc", "", "duty=ACCO", 390, 844, True, True),
    ("acco-att-phone", "gmc", "attendance", "duty=ACCO", 390, 844, True, True),
    ("acco-sheet-phone", "gmc", f"attendance/event/{EV['id']}", "duty=ACCO", 390, 844, False, True),
    ("poc-att", "poc", "attendance", "", 1280, 900, True, False),
    ("poc-sheet", "poc", f"attendance/event/{EV['id']}", "", 1280, 900, True, False),
    ("admin-att", "admin", "attendance", "", 1280, 900, True, False),
]
only = set(sys.argv[2:])
ch = Chrome()
try:
    for name, who, route, extra, w, h, light, mobile in CASES:
        if only and name not in only: continue
        pg = Page(ch, w, h, light=light, mobile=mobile)
        pg.go(who, route, extra)
        st = pg.settle()
        time.sleep(0.9)
        pg.shot(str(OUT / f"{pre}-{name}.png"))
        f = json.loads(pg.js(FACTS))
        keep = {k: v for k, v in f.items() if v not in ([], "", None)}
        print(f"{name:18} | h1: {st.get('h1')} | {'; '.join(pg.problems()) or 'ok'}\n   {json.dumps(keep)[:900]}", flush=True)
        pg.close()
finally:
    ch.close()
