#!/usr/bin/env python3
"""Form 2 checks: Evaluations, the Form 2 page, setup, the paper view and PDF, My record, the profile, evaluations
and inspections on OPORD events, the setter's to-do, and the database-not-updated state.
Usage: python3 f2check.py [shots-prefix]   (run from the harness folder after sync.py)"""
import json, sys, time
from cdp import Chrome, Page

PFX = sys.argv[1] if len(sys.argv) > 1 else "shots/f2"
s = open("site/fake-data.js").read(); D = json.loads(s[s.index("{"):s.rindex("}") + 1]); T = D["tables"]
CAL = next(c["id"] for c in T["cadets"] if c["last_name"] == "Calloway")
CAL_F2 = [f["id"] for f in T["form2s"] if f["cadet_id"] == CAL]
LLAB14 = next(o["event_id"] for o in T["opord_events"] if o["name"].startswith("LLAB 14"))
LLAB12_OE = next(o["id"] for o in T["opord_events"] if o["name"] == "LLAB 12")
QUINLAN_F2 = next(f["id"] for f in T["form2s"] if f["assessor_id"] == "00000000-0000-0000-0000-0000000000c3")
OTHER_F2 = next(f["id"] for f in T["form2s"] if f["assessor_id"] != "00000000-0000-0000-0000-0000000000c3")
bad = 0

def check(cond, msg, extra=""):
    global bad
    if not cond: bad += 1
    print(("ok   " if cond else "FAIL ") + msg + (f"  [{extra}]" if extra and not cond else ""), flush=True)

def J(pg, expr):
    return json.loads(pg.js(f"JSON.stringify({expr})") or "null")

def text(pg, sel):
    return pg.js(f"(document.querySelector({json.dumps(sel)})||{{}}).innerText||''") or ""

def click(pg, sel, wait=0.35):
    pg.js(f"document.querySelector({json.dumps(sel)}).click()"); time.sleep(wait)

def click_text(pg, sel, txt, wait=0.35):
    pg.js(f"[...document.querySelectorAll({json.dumps(sel)})].find(b=>b.textContent.includes({json.dumps(txt)})).click()"); time.sleep(wait)

def fill(pg, sel, val, wait=0.2):
    pg.js(f"(()=>{{const i=document.querySelector({json.dumps(sel)});i.value={json.dumps(val)};i.dispatchEvent(new Event('input',{{bubbles:true}}));i.dispatchEvent(new Event('change',{{bubbles:true}}));}})()"); time.sleep(wait)

def writes(pg, table):
    return J(pg, f"(window.__qd||[]).filter(q=>['insert','update','upsert','delete'].includes(q.op) && q.table==={json.dumps(table)})")

def blobs(pg):
    pg.js("window.__blobs=[];if(!window.__cob){window.__cob=URL.createObjectURL;URL.createObjectURL=(b)=>{window.__blobs.push([b.type,b.size]);return window.__cob(b)};}")

def problems(pg, label):
    p = pg.problems()
    check(not p, f"{label}: no console errors", "; ".join(p)[:500])

ch = Chrome()
try:
    pg = Page(ch, 1280, 900, light=True)

    # ---- Evaluations, as a POC who sets Form 2s up (C/Quinlan)
    pg.go("poc", "evals"); st = pg.settle()
    check(st.get("h1") == "Evaluations", "evals: titled Evaluations", st.get("h1"))
    card = text(pg, "section.evc")
    check("LLAB 14" in card and "Fill out Form 2s" in card and "Evaluate a cadet" in card, "evals: event card on LLAB 14 (the day after) with both buttons", card[:200])
    check("C1" in card and "L1" in card and "M4" in card, "evals: card shows LLAB 14's required competencies", card[:200])
    check(pg.js("!!document.querySelector('a.btn[href=\"#/form2/setup\"]')"), "evals: setter sees Form 2 setup")
    check(pg.js("document.querySelectorAll('.f2-s').length") > 0, "evals: board shows latest Form 2 scores")
    pg.shot(f"{PFX}-evals.png")
    click(pg, '[data-tab="form2"]', 0.5)
    tab = text(pg, "#eb")
    check("Passed" in tab and "By cadet" in tab and "By competency" in tab and "Every Form 2" in tab, "evals: Form 2s tab has tiles, by cadet, by competency, log", tab[:200])
    pg.shot(f"{PFX}-evals-tab.png", full=True)
    blobs(pg); click(pg, "#f2pdf", 1.5)
    b = J(pg, "window.__blobs")
    check(b and b[0][0] == "application/pdf" and b[0][1] > 20000, "evals: Download PDF makes a PDF of every Form 2", b)
    click(pg, '[data-tab="who"]', 0.4)
    check("Form 2s" in text(pg, "#eb thead"), "evals: Evaluators tab counts Form 2s")
    problems(pg, "evals")

    # ---- Filling Form 2s out at LLAB 14
    pg.go("poc", f"form2?event={LLAB14}"); st = pg.settle()
    check(st.get("h1") == "Form 2s", "form2: page opens", st.get("h1"))
    check(pg.js("location.hash") == "#/form2", "form2: ?event= cleaned from the address")
    check("LLAB 14" in text(pg, "#ev option:checked"), "form2: event select on LLAB 14", text(pg, "#ev option:checked"))
    check(all(k in text(pg, "#plan") for k in ("C1", "L1", "M4")), "form2: plan strip shows C1 L1 M4", text(pg, "#plan"))
    q = text(pg, "#queue")
    check("No Form 2 yet" in q and "Filed" in q, "form2: queue has To do and Filed", q[:160])
    first = pg.js("document.querySelector('#queue .insp-ql [data-pick]').dataset.pick")
    click(pg, f'[data-pick="{first}"]', 0.4)
    check(pg.js("document.querySelectorAll('#card .f2-l')[0].querySelectorAll('[data-row]').length") == 3, "form2: card shows the 3 required competencies first")
    check(pg.js("document.querySelectorAll('#card [data-row] .tip-i').length") == 25, "form2: an i beside each of the 25 competencies", pg.js("document.querySelectorAll('#card [data-row] .tip-i').length"))
    click(pg, '[data-row="C1"] .tip-i', 0.3)
    tip = pg.js("(document.querySelector('.tip-box')||{}).innerText||''")
    check("Conveys information clearly" in tip and "Self" in tip and "Basic level" in tip, "form2: the i shows what C1 looks like at the Basic level", tip[:120])
    check(pg.js("document.querySelector('[data-row=\"C1\"] .tip-i').getAttribute('aria-expanded')") == "true", "form2: the i says it's open")
    check(pg.js("(()=>{const r=document.querySelector('.tip-box').getBoundingClientRect();return r.left>=0&&r.right<=document.documentElement.clientWidth})()"), "form2: the popover stays on screen")
    click(pg, "#card h2", 0.2)
    check(pg.js("!document.querySelector('.tip-box')"), "form2: tapping elsewhere closes it")
    check(pg.js("[...document.querySelectorAll('#card [data-loc][aria-pressed=\"true\"]')].map(b=>b.dataset.loc).join(' ')") == "live:P lift:P elevate:P", "form2: Leader of character starts at pass on all three lines")
    check("Fail" in text(pg, "#bar") and "Score C1, L1 and M4" in text(pg, "#bar"), "form2: bar starts at a fail and says what's missing", text(pg, "#bar"))
    click(pg, '[data-mark="C1:1"]'); click(pg, '[data-mark="L1:-1"]')
    check(pg.js("document.activeElement && document.activeElement.dataset.cm") == "L1", "form2: a −1 puts the cursor in its comment")
    check("Say why for the -1 on L1" in text(pg, "#bar") or "M4" in text(pg, "#bar"), "form2: bar says what's still needed", text(pg, "#bar"))
    click(pg, '[data-mark="M4:1"]')
    check("Say why for the -1 on L1" in text(pg, "#bar"), "form2: −1 without a comment blocks saving", text(pg, "#bar"))
    fill(pg, '[data-cm="L1"]', "Froze when the plan changed; never reset the element.")
    pg.js("document.querySelector('details.f2-more').open=true"); time.sleep(0.2)
    click(pg, '[data-mark="P3:1"]'); click(pg, '[data-mark="P3:1"]')
    check(pg.js("!document.querySelector('[data-row=\"P3\"] [aria-pressed=\"true\"]').dataset.mark.endsWith(':1')"), "form2: tapping an optional mark again clears it")
    click(pg, '[data-mark="W2:1"]')
    check("Leader of character" not in text(pg, "#bar"), "form2: Leader of character needs nothing more by default", text(pg, "#bar"))
    click(pg, '[data-loc="live:P"]'); click(pg, '[data-loc="lift:P"]'); click(pg, '[data-loc="elevate:F"]'); click(pg, '[data-loc="elevate:F"]')
    check(pg.js("document.querySelector('[data-loc=\"elevate:F\"]').getAttribute('aria-pressed')") == "true", "form2: tapping a Leader of character mark again keeps it")
    check("Leader of character" not in text(pg, "#bar"), "form2: bar clears once all three are marked", text(pg, "#bar"))
    fill(pg, "#f2x", "Strong command voice; work on the brief.")
    bar = text(pg, "#bar")
    check(bar.startswith("+2") or "+2" in bar.split("\n")[0], "form2: score is +2 (C +1, L −1, M +1, W +1)", bar[:80])
    check("Pass" in bar, "form2: +2 passes", bar[:80])
    pg.shot(f"{PFX}-fill.png", full=True)
    n0 = len(writes(pg, "form2s"))
    click(pg, "#save", 1.0)
    w = writes(pg, "form2s")
    check(len(w) == n0 + 1, "form2: Save and next sends one insert", w[-1:] if w else w)
    if w:
        row = json.dumps(w[-1])
        check(LLAB14 in row and first in row and '"C1":1' in row.replace(" ", "") and '"L1":-1' in row.replace(" ", ""), "form2: insert has the cadet, event and marks", row[:300])
        check('"elevate":"F"' in row.replace(" ", "") and "Froze when" in row, "form2: insert has the comment and leader of character", row[:300])
    check("+2" in text(pg, "#last") and "Undo" in text(pg, "#last"), "form2: saved banner with Undo", text(pg, "#last"))
    nxt = pg.js("(document.querySelector('#card h2')||{}).innerText||''")
    check(bool(nxt) and pg.js("document.querySelectorAll('#card [data-mark][aria-pressed=\"true\"]:not([data-mark$=\":0\"])').length") == 0
          and pg.js("document.querySelectorAll('#card [data-loc$=\":P\"][aria-pressed=\"true\"]').length") == 3, "form2: next cadet opens blank, Leader of character at pass", nxt)
    prev2 = pg.js("(async()=>{const m=await import('./js/lib/data.js');const n=document.querySelector('#card h2').innerText.split(',')[0].trim();const c=m.T('cadets').find(x=>x.last_name===n);return m.T('form2s').some(f=>f.cadet_id===c.id&&['BC','BCL'].includes(f.class_level))})()")
    if not prev2:
        check(pg.js("document.querySelector('#det').open") and "to fill in" in text(pg, "#detSum"), "form2: Part A opens when a box is empty (no Form 2 before to copy BC or BCL from)", text(pg, "#detSum"))
        for k in ("C1", "L1", "M4"): click(pg, f'[data-mark="{k}:1"]')
        check("Fill in Part A: BC or BCL" in text(pg, "#bar"), "form2: an empty Part A box blocks saving", text(pg, "#bar"))
        click(pg, '[data-dv="class_level:BCL"]')
        check("Part A" not in text(pg, "#bar") and "to fill in" not in text(pg, "#detSum"), "form2: picking BCL clears it", text(pg, "#bar"))
        for k in ("C1", "L1", "M4"): click(pg, f'[data-mark="{k}:1"]')
    check(first in pg.js("[...document.querySelectorAll('#queue [data-pick]')].filter(b=>b.textContent.includes('+2')).map(b=>b.dataset.pick).join(',')"), "form2: saved cadet moves to Filed with +2")
    click(pg, "#undo", 0.8)
    check(len([x for x in writes(pg, "form2s") if "delete" in json.dumps(x)]) >= 1 and "Undone" in (pg.js("(document.querySelector('.toast')||{}).innerText||''") or "Undone"), "form2: Undo deletes it and reopens it")
    check(pg.js("document.querySelectorAll('#card :is([data-mark],[data-loc])[aria-pressed=\"true\"]:not([data-mark$=\":0\"])').length") == 7, "form2: undone Form 2 comes back with its marks (4 marks, 3 leader of character)", pg.js("document.querySelectorAll('#card :is([data-mark],[data-loc])[aria-pressed=\"true\"]:not([data-mark$=\":0\"])').length"))
    pg.js("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))"); time.sleep(1.0)
    check(len([x for x in writes(pg, "form2s") if "insert" in json.dumps(x)]) >= 2, "form2: Enter saves again")
    problems(pg, "form2 filling")

    # ---- One Form 2, the paper view
    pg.go("poc", f"form2/{CAL_F2[0]}"); st = pg.settle()
    check((st.get("h1") or "").startswith("Form 2: Calloway"), "form2 doc: titled with the cadet", st.get("h1"))
    check(pg.js("!!document.querySelector('.f2-paper svg')"), "form2 doc: paper form drawn")
    svgw = pg.js("document.querySelector('.f2-paper svg').getBoundingClientRect().width")
    check(svgw > 700, "form2 doc: paper is readable width", svgw)
    blobs(pg); click(pg, "#pdf", 1.5)
    b = J(pg, "window.__blobs")
    check(b and b[0][0] == "application/pdf", "form2 doc: Download PDF", b)
    pg.shot(f"{PFX}-doc.png")
    problems(pg, "form2 doc")

    # ---- Edit your own from the paper view; Cancel goes back. Someone else's has no Edit.
    pg.go("poc", f"form2/{QUINLAN_F2}"); pg.settle()
    check(pg.js("[...document.querySelectorAll('.menu a, .mi, a')].some(a=>a.textContent.trim()==='Edit')"), "form2 doc: Edit on your own Form 2")
    pg.go("poc", f"form2/{OTHER_F2}"); pg.settle()
    check(not pg.js("[...document.querySelectorAll('.menu a, .mi, a')].some(a=>a.textContent.trim()==='Edit')") and not pg.js("!!document.querySelector('#del')"), "form2 doc: no Edit or Delete on another POC's Form 2")
    pg.go("poc", f"form2?edit={QUINLAN_F2}"); pg.settle()
    check("Editing" in text(pg, "#card .insp-eb") and "Save changes" in text(pg, "#bar"), "form2 edit: opens your Form 2 for editing", text(pg, "#card .insp-eb"))
    click(pg, "#cancel", 0.8)
    check(pg.js("location.hash") == f"#/form2/{QUINLAN_F2}", "form2 edit: Cancel goes back to the Form 2", pg.js("location.hash"))
    pg.go("poc", f"form2?edit={QUINLAN_F2}"); pg.settle()
    fill(pg, "#f2x", "Edited comment.")
    click(pg, "#save", 1.0)
    w = writes(pg, "form2s")
    check(w and w[-1]["op"] == "update" and "Edited comment." in json.dumps(w[-1]) and "cadet_id" not in json.dumps(w[-1]["payload"]), "form2 edit: Save changes sends an update (not the cadet or event)", w[-1:] if w else w)
    check(pg.js("location.hash") == f"#/form2/{QUINLAN_F2}", "form2 edit: saving goes back to the Form 2", pg.js("location.hash"))
    problems(pg, "form2 edit")

    # ---- Setup, as cadre
    pg.go("cadre", "form2/setup"); st = pg.settle()
    check(st.get("h1") == "Form 2 setup", "setup: opens for cadre", st.get("h1"))
    who = text(pg, ".f2-who")
    check("Quinlan" in who and "Beckett" in who, "setup: lists the two setters", who)
    check(pg.js("!!document.querySelector('#addSetter')"), "setup: cadre can add a POC")
    cand = pg.js("(document.querySelector('#addSetter option[value]:not([value=\"\"])')||{}).value")
    if cand:
        fill(pg, "#addSetter", cand, 0.8)
        check(any("insert" in json.dumps(x) for x in writes(pg, "form2_setters")), "setup: adding a POC inserts a setter")
    click(pg, f'[data-plan="{LLAB12_OE}"]', 0.5)
    check(pg.js("!!document.querySelector('dialog[open] .f2-pick')"), "setup: Set up opens the competency picker")
    pg.js("['C3','M2'].forEach(c=>document.querySelector(`dialog[open] input[value=${c}]`).checked=true)")
    fill(pg, "dialog[open] textarea[name=situation]", "Fake situation for the test.")
    pg.shot(f"{PFX}-setup-dialog.png")
    click(pg, "dialog[open] button[type=submit]", 1.0)
    w = writes(pg, "form2_plans")
    check(w and "C3" in json.dumps(w[-1]) and "M2" in json.dumps(w[-1]) and LLAB12_OE in json.dumps(w[-1]), "setup: saving upserts the plan", w[-1:] if w else w)
    check(pg.js("!document.querySelector('dialog[open]')"), "setup: dialog closes")
    check(pg.js(f"[...document.querySelectorAll('.f2-ev tr')].some(r=>r.textContent.includes('LLAB 12') && r.textContent.includes('C3') && r.textContent.includes('M2'))"), "setup: table shows LLAB 12's new competencies")
    pg.shot(f"{PFX}-setup.png", full=True)
    problems(pg, "setup")

    # ---- Setup as a POC who isn't a setter (admin with role=poc): sees it, can't change it
    pg.go("admin", "form2/setup", "role=poc"); pg.settle()
    check(pg.js("document.querySelectorAll('[data-plan]').length") == 0 and not pg.js("!!document.querySelector('#addSetter')"), "setup: a POC who isn't a setter can't change anything")
    pg.go("admin", "evals", "role=poc"); pg.settle()
    check(not pg.js("!!document.querySelector('a.btn[href=\"#/form2/setup\"]')"), "evals: non-setter POC has no setup button")
    problems(pg, "non-setter")

    # ---- GMC: My record, their own Form 2, and no staff pages
    pg.go("gmc", "me"); st = pg.settle()
    rec = text(pg, "#view")
    check("Latest Form 2" in rec and "Form 2s ·" in rec, "gmc: My record has Latest Form 2 and the Form 2s panel", rec[:120])
    check(pg.js("document.querySelectorAll('article.fe').length") >= 2, "gmc: both of Calloway's Form 2s show")
    pg.js("(document.querySelector('.mx-h')||document.body).scrollIntoView()"); time.sleep(0.2)
    pg.shot(f"{PFX}-gmc-record.png")
    blobs(pg); click(pg, "#f2pdf", 1.5)
    b = J(pg, "window.__blobs")
    check(b and b[0][0] == "application/pdf", "gmc: Download PDF on My record", b)
    pg.go("gmc", f"form2/{CAL_F2[0]}"); st = pg.settle()
    check(pg.js("!!document.querySelector('.f2-paper svg')") and "My record" in text(pg, ".ph"), "gmc: opens their own Form 2 with a way back", text(pg, ".ph")[:120])
    check(not pg.js("!!document.querySelector('#del')"), "gmc: can't delete")
    problems(pg, "gmc")
    for r in ("form2", "form2/setup"):
        pg.go("gmc", r); pg.settle(); time.sleep(0.3)
        check(pg.js("location.hash") == "#/me", f"gmc: #/{r} goes to My record", pg.js("location.hash"))

    # ---- The POC's view of a GMC profile
    pg.go("poc", f"cadet/{CAL}"); st = pg.settle()
    prof = text(pg, "#view")
    check("Form 2s" in prof and "Competencies marked" in prof, "profile: Form 2 tile and panel", prof[:120])
    check(pg.js("[...document.querySelectorAll('.menu a, [role=menu] a, .mi')].some(a=>a.textContent.includes('Fill out a Form 2'))"), "profile: More has Fill out a Form 2")
    pg.js("(document.querySelector('.mx-h')||document.body).scrollIntoView()"); time.sleep(0.2)
    pg.shot(f"{PFX}-profile.png")
    problems(pg, "profile")

    # ---- A new evaluation goes with an OPORD event
    pg.go("poc", "evals/new"); pg.settle()
    opt = text(pg, "select[name=event_id] option:checked")
    check("LLAB 14" in opt, "eval form: starts on LLAB 14", opt)
    check(pg.js("document.querySelector('input[name=sob_focus]').value") == "11.1, 11.2", "eval form: SOBs filled from the OPORD", pg.js("document.querySelector('input[name=sob_focus]').value"))
    check(not pg.js("!!document.querySelector('input[name=eval_date]')"), "eval form: no free date box")
    cad = pg.js("document.querySelector('select[name=cadet_id] option[value]:not([value=\"\"])').value")
    fill(pg, "select[name=cadet_id]", cad)
    click(pg, "#evf button[type=submit]", 1.0)
    w = writes(pg, "evaluations")
    check(w and LLAB14 in json.dumps(w[-1]) and "2026-12-09" in json.dumps(w[-1]), "eval form: saves the event id and the event's date", w[-1:] if w else w)
    check(f"event={LLAB14}" in pg.js("location.hash"), "eval form: next form stays on the event", pg.js("location.hash"))
    problems(pg, "eval form")

    # ---- Inspections only on OPORD events
    pg.go("poc", "inspections"); pg.settle()
    lab = text(pg, ".insp-set label")
    check("Event on the OPORD" in lab and "No event" not in text(pg, "#ev"), "inspections: OPORD events only", lab[:60])
    problems(pg, "inspections")

    # ---- Staff meeting: Form 2s on the Evaluations slide (week of 7 Dec: LLAB 14's five Form 2s)
    pg.go("poc", "meeting"); pg.settle()
    click(pg, '[data-go="evals"]', 0.5); click(pg, '[data-seg="ev:week"]', 0.5)
    blk = text(pg, ".mt-f2")
    blk = " ".join(blk.split())
    check("LLAB 14" in blk and "5 Filed" in blk and "2 Failed" in blk and "+1.8 Average" in blk, "meeting: Form 2 block shows LLAB 14, 5 filed, 2 failed, average +1.8", blk[:200])
    click(pg, '.mt-f2 [data-f2="L1"]', 0.5)
    dr = text(pg, "#dr")
    check("L1 Decision Making" in dr and "2 cadets with a −1" in dr and "Froze when" in dr, "meeting: a competency opens who got the −1, with the comment", dr[:200])
    click(pg, '[data-dr="close"]', 0.3); click(pg, ".mt-f2 [data-cadet]", 0.5)
    check("Form 2s" in text(pg, "#dr") and "Latest fail" in text(pg, "#dr"), "meeting: the cadet panel has a Form 2s tile", text(pg, "#dr")[:200])
    click(pg, '[data-dr="close"]', 0.3); click(pg, '[data-seg="ev:latest"]', 0.5)
    check("each cadet's latest this semester" in text(pg, ".mt-f2") and "Cadets" in text(pg, ".mt-f2"), "meeting: Latest to date counts each cadet's latest", text(pg, ".mt-f2")[:120])
    pg.js("window.print=()=>{}; document.querySelector('#print').click()"); time.sleep(0.6)
    check(pg.js("[...document.querySelectorAll('#printDeck > *')].some(s => /Form 2s/.test(s.innerText) && /Most often/.test(s.innerText))"), "meeting: printed slides include a Form 2s slide")
    problems(pg, "meeting")

    # ---- Before the database update: nothing breaks
    miss = "missing=form2s,form2_plans,form2_setters"
    for r in ("evals", "form2", "form2/setup", f"cadet/{CAL}", "staff", "todo", "meeting"):
        pg.go("poc", r, miss); st = pg.settle()
        check(not st.get("timeout") and not pg.problems(), f"no SQL yet: #/{r} loads cleanly", "; ".join(pg.problems())[:300])
    pg.go("poc", "form2", miss); pg.settle()
    check("20261216000000_form2.sql" in text(pg, "#view"), "no SQL yet: Form 2 page says which file to run")
    pg.go("poc", "evals/new", miss); pg.settle()
    cad = pg.js("document.querySelector('select[name=cadet_id] option[value]:not([value=\"\"])').value")
    fill(pg, "select[name=cadet_id]", cad)
    click(pg, "#evf button[type=submit]", 1.0)
    w = writes(pg, "evaluations")
    check(w and "event_id" not in json.dumps(w[-1]) and "LLAB 14" in json.dumps(w[-1]), "no SQL yet: evaluation saves without event_id", w[-1:] if w else w)
    pg.go("gmc", "me", miss); pg.settle()
    check(not pg.problems(), "no SQL yet: My record loads cleanly", "; ".join(pg.problems())[:300])

    # ---- The setter's to-do: an LLAB in the coming week with nothing set (clock moved to 20 Nov: LLAB 12 is on the 25th)
    when = "now=2026-11-20T10:00:00-05:00"
    pg.go("poc", "todo", when); pg.settle()
    td = text(pg, "#view")
    check("Set the Form 2 competencies" in td and "LLAB 12" in td, "to-do: setter gets Set the Form 2 competencies for LLAB 12", td[:300])
    pg.go("cadre", "todo", when); pg.settle()
    check("Set the Form 2 competencies" not in text(pg, "#view"), "to-do: cadre don't get it while setters are picked")
    pg.go("poc", "evals", when); pg.settle()
    card = text(pg, "section.evc")
    check("LLAB 12" in card and "None set" in card and pg.js("!!document.querySelector('section.evc [data-plan]')"), "evals: card offers Set them for the coming LLAB", card[:200])
    pg.go("poc", "duties"); pg.settle()
    check("Form 2 setup" in text(pg, "#view"), "to-do owners page mentions the Form 2 to-do")
    problems(pg, "to-do")

    # ---- Phone width
    ph = Page(ch, 390, 844, light=True, mobile=True)
    ph.go("poc", f"form2?event={LLAB14}"); ph.settle()
    first = ph.js("document.querySelector('#queue .insp-ql [data-pick]').dataset.pick")
    ph.js(f"document.querySelector('[data-pick=\"{first}\"]').click()"); time.sleep(0.8)
    check(ph.js("document.documentElement.scrollWidth <= window.innerWidth + 1"), "form2 phone: no sideways scrolling", ph.js("document.documentElement.scrollWidth"))
    ph.js("document.querySelector('[data-mark=\"C1:1\"]').click()"); time.sleep(0.2)
    ph.js("document.querySelector('#card').scrollIntoView()"); time.sleep(0.3)
    ph.shot(f"{PFX}-phone.png")
    check(not ph.problems(), "form2 phone: no console errors", "; ".join(ph.problems())[:300])
    ph.close()

finally:
    ch.close()
print(f"flagged: {bad}")
