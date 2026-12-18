#!/usr/bin/env python3
"""Regression snapshot: open ~170 (persona, route, clicks) states and record each view's visible text,
link targets and any errors. Usage: snapshot.py out.json [filter ...]; compare with snapdiff.py a.json b.json"""
import json, pathlib, re, sys, time
from collections import Counter
from cdp import Chrome, Page
H = pathlib.Path(__file__).parent
s = (H / "site/fake-data.js").read_text(); D = json.loads(s[s.index("{"):s.rindex("}") + 1]); T = D["tables"]
cad = T["cadets"][0]["id"]; tk = T["taskings"][0]["id"]
rff = next((t["id"] for t in T["taskings"] if t.get("kind") == "rff"), tk)
op = T["opords"][0]["id"]; ev = T["events"][0]["id"]
op14 = next(o["id"] for o in T["opords"] if o["number"] == 14)
llab = next(e["id"] for e in sorted(T["events"], key=lambda e: e["event_date"], reverse=True) if e["event_date"] <= "2026-12-09" and "LLAB" in e["name"])
cyc = T["ranking_cycles"][0]["id"]
cnt = Counter(e["cadet_id"] for e in T["evaluations"]) + Counter(n["cadet_id"] for n in T["cadet_notes"]) + Counter(d["cadet_id"] for d in T["discipline"])
star = cnt.most_common(1)[0][0]
poc_cadet = next(c["id"] for c in T["cadets"] if c["tier"] == "POC")
away = next((c["id"] for c in T["cadets"] if c["status"] != "active"), cad)
draft_rff = next((t["id"] for t in T["taskings"] if t["kind"] == "rff" and t["status"] == "draft"), rff)
CL = lambda sel: f"document.querySelector({json.dumps(sel)}).click()"
ADMIN = ["", "todo", "tasks", "week", "calendar", "calendar?view=semester", "calendar?view=semester&edit=1", "calendar?w=2026-12-14", "schedule", "opord", f"opord/{op}", "schedule", "org", "flights", "flights?view=grid&f=Bravo", "resources", "roster", f"cadet/{cad}", "poam", "rff",
         f"tasking/{tk}", f"tasking/{rff}", "staff", "attendance", f"attendance/event/{ev}", f"attendance/event/{ev}?mode=checkin", "evals", "pfra", "rankings", "discipline", "inspections",
         "meeting", "account", "import", "admin", "tours", "duties", "flights?view=members", "org/edit", "terms", "jobs", "nope"]
GMC = ["", "todo", "tasks", "calendar", "calendar?view=semester", "calendar?view=semester&edit=1", "opord", "schedule", "flights?view=grid", "org", "flights", "resources", "me", "poam", "rff", f"tasking/{tk}", "terms", "account", "staff", "admin", f"opord/{op14}"]
POC = ["", "todo", "tasks", "week", "staff", "me", "attendance", "meeting", "import", "org", "terms", "duties", "tours", "roster", "poam", "rff", "rff/new", f"rff/edit/{draft_rff}",
       f"cadet/{star}", f"cadet/{poc_cadet}", f"cadet/{away}", f"opord/{op14}", f"opord/{op14}/edit", f"opord/{op}/edit", "opord/new", f"evals/new?cadet={star}", f"inspections?cadet={star}",
       f"attendance/event/{llab}", f"attendance/event/{llab}?mode=checkin", "attendance?tab=tracker", "attendance?tab=ladder", f"rankings/{cyc}", f"rankings/{cyc}/mine",
       "calendar?w=2026-11-30", "calendar?w=2026-12-14", "flights?view=members", "pfra", "evals", "discipline", "inspections"] + \
      [f"flights?view=grid&f={f}" for f in ("Alpha", "Bravo", "Charlie", "Delta")] + [f"tasking/{t['id']}" for t in T["taskings"]]
CLICKS = [  # (who, route, label, js list)
  ("poc", "evals", "heat", [CL('[data-tab="heat"]')]), ("poc", "evals", "list", [CL('[data-tab="list"]')]), ("poc", "evals", "who", [CL('[data-tab="who"]')]),
  ("poc", "pfra", "tests", [CL('[data-tab="tests"]')]), ("poc", "pfra", "table", [CL('[data-tab="table"]')]),
  ("poc", f"rankings/{cyc}", "stats", [CL('[data-tab="stats"]')]), ("poc", f"rankings/{cyc}", "lists", [CL('[data-tab="lists"]')]), ("poc", f"rankings/{cyc}", "subs", [CL('[data-tab="subs"]')]),
  ("admin", "admin", "settings", [CL('[data-tab="settings"]')]), ("admin", "admin", "dets", [CL('[data-tab="dets"]')]), ("admin", "admin", "items", [CL('[data-tab="items"]')]),
  ("poc", "tasks", "tracker", [CL('[data-tab="tracker"]')]), ("poc", "tasks", "todo", [CL('[data-tab="todo"]')]),
  ("poc", "org", "list", [CL('[data-m="list"]')]), ("poc", "org", "person", [CL('.ocn[data-cid="7c907fbd-eda7-4c60-bf43-01953003dd0d"]')]),
  ("poc", "todo", "newtask", [CL("#newTask")]), ("gmc", "tasks", "newpost", [CL("#new")]),
  ("poc", "inspections", "score", [f"(()=>{{const s=document.querySelector('#ev');s.value='{llab}';s.dispatchEvent(new Event('change',{{bubbles:true}}))}})()", CL("[data-pick]")]),
  ("poc", "", "finder", [CL("#findBtn"), "(()=>{const i=document.querySelector('dialog.finder input');i.value='llab';i.dispatchEvent(new Event('input',{bubbles:true}))})()"]),
] + [("poc", "meeting", f"m-{k}", [CL("#prev"), CL(f'[data-go="{k}"]')]) for k in ("overview", "opord", "attendance", "discipline", "inspections", "evals", "pfra", "debrief", "aar", "upcoming", "roadblocks", "other", "questions")] + [
  ("poc", "meeting", "m-ladder", [CL("#prev"), CL('[data-go="attendance"]'), CL('[data-seg="att:ladder"]')]),
  ("poc", "meeting", "m-term", [CL("#prev"), CL('[data-go="attendance"]'), CL('[data-seg="att:term"]')]),
  ("poc", "meeting", "m-evlatest", [CL("#prev"), CL('[data-go="evals"]'), CL('[data-seg="ev:latest"]')]),
  ("poc", "meeting", "m-cadet", [CL("#prev"), CL('[data-go="attendance"]'), CL('[data-seg="att:ladder"]'), CL("#stage [data-cadet]")]),
  ("poc", "meeting", "m-item", [CL("#prev"), CL('[data-go="evals"]'), CL('[data-seg="ev:latest"]'), CL("#stage [data-item]")]),
  ("poc", "meeting", "m-thisweek", [CL('[data-go="overview"]')]),
]
jobs = [(w, r, "", []) for w, L in (("admin", ADMIN), ("gmc", GMC), ("poc", POC), ("out", [""])) for r in L] + CLICKS
out = sys.argv[1]; flt = sys.argv[2:]
if flt: jobs = [j for j in jobs if any(a in f"{j[0]}:{j[1]}:{j[2]}" for a in flt)]
CAP = """(() => { const v = document.querySelector('dialog[open]') ? document.body : (document.querySelector('#view') || document.body);
  const t = v.innerText.replace(/Good (morning|afternoon|evening)/g, 'Good X').replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n').trim();
  const hrefs = [...v.querySelectorAll('a[href]')].map(a => a.getAttribute('href'));
  const dlg = [...document.querySelectorAll('dialog[open]')].map(d => d.innerText.replace(/\\s+/g, ' ').trim().slice(0, 4000));
  return JSON.stringify({ text: t, hrefs, dlg }); })()"""
res = {}; ch = Chrome(); pg = Page(ch); t0 = time.time()
try:
    for i, (who, r, lab, js) in enumerate(jobs):
        key = f"{who}:{r}:{lab}"; a = time.time()
        pg.go(who, r, f"n={i}"); st = pg.settle(); errs = []
        for e in js:
            try: pg.js(e)
            except Exception as ex: errs.append(f"click failed: {e[:70]}")
            time.sleep(0.7)
        if js: time.sleep(0.4)
        cap = json.loads(pg.js(CAP)); cap["problems"] = errs + st.get("err", []) + pg.problems(); cap["h1"] = st.get("h1"); cap["ms"] = round((time.time() - a) * 1000)
        res[key] = cap
        if cap["problems"]: print("PROBLEM", key, cap["problems"][:2], flush=True)
finally:
    pg.close(); ch.close()
pathlib.Path(out).write_text(json.dumps(res, indent=0))
print(f"{len(res)} states, {sum(1 for v in res.values() if v['problems'])} with problems, {time.time() - t0:.0f}s")
