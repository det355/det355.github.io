#!/usr/bin/env python3
"""README screenshots: light mode, JPEG, written straight into the repo's docs/screenshots.
Usage: readme_shots.py <repo> [name ...]"""
import base64, json, pathlib, sys, time
from collections import Counter
from cdp import Chrome, Page
H = pathlib.Path(__file__).parent
OUT = pathlib.Path(sys.argv[1]) / "docs/screenshots"
s = (H / "site/fake-data.js").read_text(); D = json.loads(s[s.index("{"):s.rindex("}") + 1]); T = D["tables"]
evs = T["events"]
llab = next(e["id"] for e in sorted(evs, key=lambda e: e["event_date"], reverse=True) if e["event_date"] <= "2026-12-09" and "LLAB" in e["name"])
cdi = next(e["id"] for e in evs if e["name"] == "CDI")
op14 = next(o["id"] for o in T["opords"] if o["number"] == 14)
cyc = T["ranking_cycles"][0]["id"]
tk = lambda t: next(x["id"] for x in T["taskings"] if x["title"] == t)
cnt = Counter(e["cadet_id"] for e in T["evaluations"]) + Counter(n["cadet_id"] for n in T["cadet_notes"]) + Counter(d["cadet_id"] for d in T["discipline"])
star = cnt.most_common(1)[0][0]
SV = lambda sel: f"(()=>{{const e=document.querySelector({json.dumps(sel)});if(e)e.scrollIntoView({{block:'start'}});}})()"
CL = lambda sel: f"document.querySelector({json.dumps(sel)}).click()"
CLT = lambda sel, txt: f"[...document.querySelectorAll({json.dumps(sel)})].find(b=>b.textContent.includes({json.dumps(txt)})).click()"
UP = "window.scrollBy(0,-16)"
PREV = CL("#prev")
MT = lambda k: [PREV, CL(f'[data-go="{k}"]')]
S = lambda name, who, route, q="", js=(), h=860, phone=False, w=1280: dict(name=name, who=who, route=route, q=q, js=list(js), h=h, phone=phone, w=w)
SHOTS = [
  S("sign-in", "out", "", h=760),
  S("today", "gmc", "", h=900),
  S("account-menu", "gmc", "", js=[CL("#meBtn")], h=620),
  S("pending", "gmc", "", q="role=pending", h=620),
  S("welcome-tour", "gmc", "", q="tour=1", js=[CL("[data-tn]"), CL("[data-tn]"), "document.querySelector('[data-tn]').blur()"], h=820),
  S("finder", "poc", "", js=[CL("#findBtn"), "(()=>{const i=document.querySelector('dialog.finder input');i.value='llab';i.dispatchEvent(new Event('input',{bubbles:true}))})()"], h=760),
  S("calendar-week", "gmc", "calendar", h=1000),
  S("calendar-semester", "poc", "calendar?view=semester", h=900),
  S("opord-signups", "gmc", f"opord/{op14}", h=900),
  S("opord-document", "gmc", f"opord/{op14}", js=[SV(".opdoc, .op-doc, article.doc, .doc"), UP], h=900),
  S("opord-event", "gmc", f"opord/{op14}", js=[SV(".od-sec"), UP], h=760),
  S("opord-approval", "gmc", f"opord/{op14}", js=[SV(".od-ap"), "window.scrollBy(0,-28)"], h=290),
  S("todo", "gmc", "todo", h=860),
  S("gmc-new-post", "gmc", "tasks", js=[CL("#new")], h=860),
  S("gmc-flights", "gmc", "flights", h=860),
  S("resources", "gmc", "resources", h=760),
  S("gmc-my-record", "gmc", "me", h=1000),
  S("jobs-org-chart", "poc", "org", h=900),
  S("jobs-org-person", "poc", "org", js=[CL('.ocn[data-cid="7c907fbd-eda7-4c60-bf43-01953003dd0d"]')], h=900),
  S("jobs-my-jobs", "poc", "todo", h=900),
  S("jobs-my-jobs-gmc", "gmc", "todo", js=[SV("#tk, .tk-list, [data-sec=taskings]")], h=860),
  S("jobs-new-tasking", "poc", "todo", js=[CL("#newTask"), "document.activeElement.blur()"], h=900),
  S("jobs-tasking", "poc", f"tasking/{tk('Spring LLAB 1 CONOP')}", h=960),
  S("jobs-rff-builder", "poc", "rff/new", h=960),
  S("jobs-rff", "poc", f"tasking/{tk('Holiday Social RFF')}", h=960),
  S("jobs-poam", "poc", "poam", h=860),
  S("staff-overview", "cadre", "staff", js=[CL("#wkPrev")], h=1000),
  S("people-filters", "poc", "roster", js=["document.querySelector('details.flt').open=true"], h=760),
  S("cadet-profile", "poc", f"cadet/{star}", h=1000),
  S("cadet-profile-evals", "poc", f"cadet/{star}", js=[SV(".mx-h, #rk"), UP], h=900),
  S("attendance-events", "poc", "attendance", h=900),
  S("attendance-take", "poc", f"attendance/event/{llab}", h=900),
  S("attendance-checkin", "poc", f"attendance/event/{llab}?mode=checkin", q="", h=844, phone=True),
  S("attendance-tracker", "poc", "attendance", js=[CL('[data-tab="tracker"]')], h=860),
  S("attendance-ladder", "poc", "attendance?tab=ladder", h=860),
  S("attendance-flight", "gmc", "attendance", q="duty=ACCO", h=720),
  S("evals-new", "poc", f"evals/new?cadet={star}", h=1000),
  S("evals-new-bottom", "poc", f"evals/new?cadet={star}", js=["window.scrollTo(0,document.body.scrollHeight)", "document.scrollingElement.scrollTop=1e6"], h=900),
  S("evals-board", "poc", "evals", h=900),
  S("evals-by-sob", "poc", "evals", js=[CL('[data-tab="heat"]')], h=900),
  S("evals-form2", "poc", "evals", js=[CL('[data-tab="form2"]')], h=1000),
  S("form2-fill", "poc", f"form2?event={llab}", js=[CL("#queue .insp-ql [data-pick]"), CL('[data-mark="C1:1"]'), CL('[data-mark="L1:-1"]'), "(()=>{const i=document.querySelector('[data-cm=L1]');i.value='Lost the count on the second facing; recovered after the judge\\'s prompt.';i.dispatchEvent(new Event('input',{bubbles:true}));i.blur()})()", CL('[data-mark="M4:1"]'), "document.activeElement.blur()", CL('[data-row="M4"] .tip-i')], h=1000),
  S("form2-doc", "poc", "form2/" + next(f["id"] for f in T["form2s"] if f["event_label"] == "LLAB 14" and f["score"] == 2), h=900),
  S("form2-setup", "poc", "form2/setup", js=["document.querySelectorAll('details.fold').forEach(d=>d.open=true)"], h=900),
  S("pfra", "poc", "pfra", js=[CL('[data-tab="table"]')], h=900),
  S("pfra-chart", "poc", "pfra", h=900),
  S("rankings", "poc", "rankings", h=760),
  S("rankings-mine", "poc", f"rankings/{cyc}/mine", h=900),
  S("rankings-combined", "poc", f"rankings/{cyc}", h=900),
  S("discipline", "poc", "discipline", h=760),
  S("inspections", "poc", "inspections", js=[f"(()=>{{const s=document.querySelector('#ev');s.value='{llab}';s.dispatchEvent(new Event('change',{{bubbles:true}}));s.dispatchEvent(new Event('input',{{bubbles:true}}))}})()", CL("[data-pick]")], h=900),
  S("schedule", "poc", "calendar?view=semester&edit=1", h=860),
  S("opord-list", "poc", "opord", h=760),
  S("opord-edit", "poc", f"opord/{op14}/edit", h=960),
  S("opord-edit-events", "poc", f"opord/{op14}/edit", js=[SV(".ees .ee"), UP, UP, UP, UP, UP], h=960),
  S("poc-flight-commander", "poc", "flights?view=grid&f=Alpha", js=["[...document.querySelectorAll('main *')].forEach(e=>{if(e.scrollWidth>e.clientWidth+20&&getComputedStyle(e).overflowX!=='visible')e.scrollLeft=e.scrollWidth})"], h=900),
  S("flights-members", "poc", "flights?view=members", h=860),
  S("meeting", "poc", "meeting", js=[PREV], h=900),
  S("meeting-present", "poc", "meeting", js=[PREV, CL("#present")], h=800),
  S("meeting-opord", "poc", "meeting", js=MT("opord"), h=860),
  S("meeting-ladder", "poc", "meeting", js=MT("attendance") + [CL('[data-seg="att:ladder"]')], h=860),
  S("meeting-semester", "poc", "meeting", js=MT("attendance") + [CL('[data-seg="att:term"]')], h=860),
  S("meeting-discipline", "poc", "meeting", js=MT("discipline"), h=860),
  S("meeting-inspections", "poc", "meeting", js=MT("inspections"), h=860),
  S("meeting-evals", "poc", "meeting", js=MT("evals") + [CL('[data-seg="ev:latest"]')], h=860),
  S("meeting-form2", "poc", "meeting", js=MT("evals") + [CL('[data-seg="ev:week"]'), SV(".mt-f2"), "window.scrollBy(0,-90)"], h=860),
  S("meeting-pfra", "poc", "meeting", js=MT("pfra"), h=860),
  S("meeting-debrief", "poc", "meeting", js=MT("debrief"), h=860),
  S("meeting-upcoming", "poc", "meeting", js=MT("upcoming"), h=860),
  S("meeting-roadblocks", "poc", "meeting", js=MT("roadblocks"), h=860),
  S("meeting-cadet-drawer", "poc", "meeting", js=MT("attendance") + [CL('[data-seg="att:ladder"]'), CL("#stage [data-cadet]")], h=860),
  S("meeting-item-drawer", "poc", "meeting", js=MT("evals") + [CL('[data-seg="ev:latest"]'), CL("#stage [data-item]")], h=860),
  S("meeting-debrief-edit", "poc", "meeting", js=MT("debrief") + [CL('[data-edit="debrief"]')], h=900),
  S("meeting-menu", "poc", "meeting", js=[PREV, "document.querySelector('details.dd').open=true"], h=860),
  S("admin-accounts", "admin", "admin", h=860),
  S("admin-settings", "admin", "admin", js=[CL('[data-tab="settings"]'), SV("form[data-det]"), UP], h=1000),
  S("admin-attendance-office", "admin", "admin", q="attoff=A34 DPFO", js=[CL('[data-tab="settings"]'), SV("[data-attoff]"), UP], h=640),
  S("admin-semesters", "admin", "admin", js=[CL('[data-tab="settings"]'), CLT("#ab h2", "Semesters") if False else SV("[data-newterm]"), "window.scrollBy(0,-420)"], h=700),
  S("admin-eval-items", "admin", "admin", js=[CL('[data-tab="items"]')], h=860),
  S("todo-owners", "admin", "duties", h=760),
  S("import", "admin", "import", h=860),
  S("jobs-org-editor", "admin", "org/edit", h=900),
]
only = set(sys.argv[2:])
ch = Chrome()
try:
    for x in SHOTS:
        if only and x["name"] not in only: continue
        pg = Page(ch, 390 if x["phone"] else x["w"], x["h"], light=True, mobile=x["phone"])
        pg.go(x["who"], x["route"], x["q"]); st = pg.settle()
        errs = []
        for e in x["js"]:
            try: pg.js(e)
            except Exception as ex: errs.append(f"js fail: {e[:60]}")
            time.sleep(0.5)
        time.sleep(0.5)
        data = ch.send("Page.captureScreenshot", {"format": "jpeg", "quality": 82}, session=pg.s)["data"]
        (OUT / f"{x['name']}.jpg").write_bytes(base64.b64decode(data))
        print(x["name"], "|", st.get("h1"), "|", "; ".join(errs + st.get("err", []) + pg.problems())[:200], flush=True)
        pg.close()
finally:
    ch.close()
