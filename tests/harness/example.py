#!/usr/bin/env python3
"""Example custom script: open a page as a persona, click, fill an input, read text, take screenshots.
Usage: python3 example.py   (writes shots/example-*.png)"""
import json, time
from cdp import Chrome, Page

def fill(pg, sel, text):  # set an input's value the way typing would, so the page's input handlers run
    pg.js(f"(() => {{ const i = document.querySelector({json.dumps(sel)}); i.value = {json.dumps(text)};"
          " i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()")

ch = Chrome()
try:
    pg = Page(ch, 1280, 900, light=True)          # default is 1440x1000, dark
    pg.go("poc", "")                              # site/index.html?as=poc#/  (Today, as C/Maj Quinlan)
    st = pg.settle()                              # waits for the view's h1; st["h1"], st["title"], st.get("timeout")
    print("h1:", st["h1"])
    pg.js("document.querySelector('#findBtn').click()"); time.sleep(0.3)
    fill(pg, "dialog.finder input", "llab"); time.sleep(0.4)
    print(pg.js("document.querySelector('dialog.finder').innerText")[:300])
    pg.shot("shots/example-page.png")                       # the viewport
    pg.shot("shots/example-finder.png", el="dialog.finder")  # one element
    print("asked the database for:", pg.js("window.__q.slice(-5)"))
    print("problems:", pg.problems() or "none")   # console errors, exceptions, failed loads on this page
finally:
    ch.close()
