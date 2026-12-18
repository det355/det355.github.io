#!/usr/bin/env python3
"""Open each (persona, route) in one Chrome, wait for the page to settle, report heading + any errors."""
import json, pathlib, sys, time
from cdp import Chrome, Page
H = pathlib.Path(__file__).parent
s = (H / "site/fake-data.js").read_text(); D = json.loads(s[s.index("{"):s.rindex("}") + 1])
T = D["tables"]
cad = T["cadets"][0]["id"]; tk = T["taskings"][0]["id"]
rff = next((t["id"] for t in T["taskings"] if t.get("kind") == "rff"), tk)
op = T["opords"][0]["id"] if T.get("opords") else ""
ev = T["events"][0]["id"] if T.get("events") else ""
ADMIN = ["", "todo", "tasks", "week", "calendar", "calendar?view=semester", "calendar?view=semester&edit=1", "calendar?w=2026-12-14", "schedule", "opord", f"opord/{op}", "schedule", "org", "flights", "flights?view=grid&f=Bravo", "resources", "roster", f"cadet/{cad}", "poam", "rff",
         f"tasking/{tk}", f"tasking/{rff}", "staff", "attendance", f"attendance/event/{ev}", f"attendance/event/{ev}?mode=checkin", "evals", "pfra", "rankings", "discipline", "inspections",
         "meeting", "account", "import", "admin", "tours", "duties", "flights?view=members", "org/edit", "terms", "jobs", "nope"]
GMC = ["", "todo", "tasks", "calendar", "calendar?view=semester", "calendar?view=semester&edit=1", "opord", "schedule", "flights?view=grid", "org", "flights", "resources", "me", "poam", "rff", f"tasking/{tk}", "terms", "account", "staff", "admin"]
POC = ["", "todo", "tasks", "week", "staff", "me", "attendance", "meeting", "import", "org", "terms"]
OUT = [""]
jobs = [("admin", r) for r in ADMIN] + [("gmc", r) for r in GMC] + [("poc", r) for r in POC] + [("out", r) for r in OUT]
if len(sys.argv) > 1: jobs = [j for j in jobs if any(a in f"{j[0]}:{j[1]}" for a in sys.argv[1:])]
ch = Chrome(); pg = Page(ch); bad = 0; t0 = time.time()
try:
    for who, r in jobs:
        pg.go(who, r); st = pg.settle(); probs = st.get("err", []) + pg.problems()
        flag = "ERR " if probs else ("SLOW" if st.get("timeout") else "ok  ")
        bad += flag != "ok  "
        print(f"{flag}{who:5} #/{r[:34]:36} h1: {(st.get('h1') or '(none)')[:44]:46} title: {st.get('title','')}", flush=True)
        for p in dict.fromkeys(probs): print("      ", p[:400], flush=True)
finally:
    pg.close(); ch.close()
print(f"{len(jobs)} pages, {bad} flagged, {time.time() - t0:.0f}s")
