#!/usr/bin/env python3
"""Screenshots for the unit patch: the sign-in page at several sizes and the app shell, light and dark.
Usage: look_patch.py <prefix>  (writes shots/<prefix>-*.png and prints any page problems)"""
import pathlib, sys, time
from cdp import Chrome, Page
OUT = pathlib.Path(__file__).parent / "shots"
pre = sys.argv[1] if len(sys.argv) > 1 else "x"
CASES = [
    ("signin-1280", "out", "", 1280, 760, True, False),
    ("signin-1920", "out", "", 1920, 1080, True, False),
    ("signin-short", "out", "", 1280, 600, True, False),
    ("signin-960", "out", "", 960, 720, True, False),
    ("signin-phone", "out", "", 390, 844, True, True),
    ("signin-phone-dark", "out", "", 390, 844, False, True),
    ("today-light", "gmc", "", 1280, 760, True, False),
    ("today-dark", "poc", "", 1280, 760, False, False),
    ("today-phone", "gmc", "", 390, 844, True, True),
    ("pending", "gmc", "", 1280, 760, True, False),
]
ch = Chrome()
try:
    for name, who, route, w, h, light, mobile in CASES:
        pg = Page(ch, w, h, light=light, mobile=mobile)
        pg.go(who, route, "role=pending" if name == "pending" else "")
        st = pg.settle()
        time.sleep(0.8)
        pg.shot(str(OUT / f"{pre}-{name}.png"))
        img = pg.js("(() => { const i = [...document.querySelectorAll('img.patch, img.gate-patch')]; return i.map(x => `${x.className} ${Math.round(x.getBoundingClientRect().width)}x${Math.round(x.getBoundingClientRect().height)} loaded=${x.complete && x.naturalWidth > 0}`).join('; '); })()")
        print(f"{name:18} | h1: {st.get('h1')} | {img or 'no patch img'} | {'; '.join(pg.problems()) or 'ok'}", flush=True)
        pg.close()
finally:
    ch.close()
