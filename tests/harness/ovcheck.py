#!/usr/bin/env python3
"""Staff Overview, To-do and Posts & tracker checks: the overview has no personal to-do, its figures match the attendance formula,
weeks to come say "Not yet recorded" instead of 0, the schedule doesn't repeat events, inspections stay within what
the account may see, rows link to the existing pages; To-do keeps its actions, folds "Take attendance" into one row,
lists rankings to submit, and the badge doesn't move.
Usage: python3 ovcheck.py [shots-prefix]   (run from the harness folder after sync.py)"""
import json, sys, time
from cdp import Chrome, Page

PFX = sys.argv[1] if len(sys.argv) > 1 else "shots/ov"
bad = 0

def check(cond, msg, extra=""):
    global bad
    if not cond: bad += 1
    print(("ok   " if cond else "FAIL ") + msg + (f"  [{extra}]" if extra and not cond else ""), flush=True)

def J(pg, expr):
    return json.loads(pg.js(f"JSON.stringify({expr})") or "null")

def text(pg, sel):
    return pg.js(f"(document.querySelector({json.dumps(sel)})||{{}}).innerText||''") or ""

def click(pg, sel, wait=0.5):
    pg.js(f"document.querySelector({json.dumps(sel)}).click()"); time.sleep(wait)

def problems(pg, label):
    p = pg.problems()
    check(not p, f"{label}: no console errors", "; ".join(p)[:500])

# The week's attendance figures, worked out here from the tables the way the staff meeting does:
# active cadets, events in the week that count; attended = present or late; denominator = attended + unexcused.
FIGURES = """(async (ws, we) => {
  const D = await import('./js/lib/data.js');
  const cad = new Set(D.cadetsActive().map((c) => c.id));
  const evs = D.T('events').filter((e) => D.inDet(e.detachment_id) && e.event_date >= ws && e.event_date <= we && e.counts).map((e) => e.id);
  const m = D.T('attendance').filter((a) => cad.has(a.cadet_id) && evs.includes(a.event_id));
  const att = m.filter((a) => a.status === 'present' || a.status === 'late').length, unx = m.filter((a) => a.status === 'unexcused').length;
  return { att, unx, denom: att + unx };
})"""

def fact(pg, i):
    return J(pg, f"(()=>{{const f=document.querySelectorAll('.ov-facts .fact')[{i}];return f?{{v:f.querySelector('.v').innerText,l:f.querySelector('.l').innerText,s:f.querySelector('.s').innerText}}:null}})()")

ch = Chrome()
try:
    pg = Page(ch, 1280, 900, light=True)

    # ---- Staff Overview, this week, as cadre
    pg.go("cadre", "staff"); st = pg.settle()
    check(st.get("h1") == "Staff overview", "overview: titled Staff overview", st.get("h1"))
    body = text(pg, "#view")
    check("To do" not in body and "Greenlight" not in body and "Take attendance" not in body and "Submit your ranking" not in body,
          "overview: no personal to-do (taskings, rankings, standing duties)")
    check(not pg.js("document.querySelector('#view [data-do], #view .wo, #view .tk input[type=checkbox]')"), "overview: no accept / greenlight / check-off controls")
    check(pg.js("!!document.querySelector('#wkPrev') && !!document.querySelector('#wkNext') && !!document.querySelector('#wkPick') && !!document.querySelector('a[href=\"#/meeting\"]')"),
          "overview: week buttons, date picker and Staff meeting slides kept")
    check("OPORD 14" in text(pg, ".ph p"), "overview: header names the OPORD", text(pg, ".ph p"))
    check(pg.js("document.querySelectorAll('.ov-facts .fact').length") == 4, "overview: four figures")
    rows = J(pg, "[...document.querySelectorAll('.ov .ag li .ag-n a')].map(a=>a.getAttribute('href'))")
    check(len(rows) == 4 and all(h.startswith("#/attendance/event/") for h in rows), "overview: this week's four events, each linking to its attendance sheet", rows)
    check("No attendance records yet" in body, "overview: events with no marks say so")
    sched = J(pg, "[...document.querySelectorAll('.ov .panel:nth-child(2) .ag-n')].map(n=>n.firstChild.textContent.trim())")
    evn = J(pg, "[...document.querySelectorAll('.ov .ag li .ag-n a')].map(a=>a.textContent.trim().toLowerCase())")
    check(sched and not any(any(s.lower().startswith(e) for e in evn) for s in sched), "overview: master schedule leaves out items already listed as events", sched)
    att = fact(pg, 1)
    check(att and att["v"] == "n/a" and "No resolved marks" in att["s"], "overview: attendance is n/a with no resolved marks this week", att)
    pg.shot(f"{PFX}-this-week.png")
    problems(pg, "overview this week")

    # ---- last week: the figures match the formula
    click(pg, "#wkPrev")
    f = J(pg, "null") or None
    f = json.loads(pg.js(f"{FIGURES}('2026-11-30','2026-12-06').then(JSON.stringify)") or "{}")
    att = fact(pg, 1); unx = fact(pg, 2)
    want = f"{round(100 * f['att'] / f['denom'])}%" if f.get("denom") else "n/a"
    check(att and att["v"] == want, f"overview last week: attendance {want} matches the formula", att)
    check(att and str(f.get("denom")) in att["s"], "overview last week: says how many resolved marks it's out of", att)
    check(unx and unx["v"] == str(f.get("unx")), "overview last week: unexcused count matches", unx)
    check("Past week" in text(pg, ".ph p"), "overview last week: header says Past week")
    names = J(pg, "[...document.querySelectorAll('.ov-l li > a[href^=\"#/cadet/\"]')].map(a=>a.getAttribute('href'))")
    check(len(names) > 0, "overview last week: watchlist rows link to cadet profiles", names)
    problems(pg, "overview last week")

    # ---- next week: nothing recorded yet, not zeros
    click(pg, "#wkNow"); click(pg, "#wkNext")
    att = fact(pg, 1); unx = fact(pg, 2)
    check(att and att["s"] == "Not yet recorded" and unx and unx["s"] == "Not yet recorded" and "0" not in att["v"] + unx["v"],
          "overview next week: attendance and unexcused say Not yet recorded, not 0", [att, unx])
    check("Coming week" in text(pg, ".ph p"), "overview next week: header says Coming week")
    pg.shot(f"{PFX}-next-week.png")

    # ---- a POC sees inspections for GMC only (canSeeSensitive), as before
    pg.go("poc", "staff"); pg.settle(); click(pg, "#wkPrev")
    tiers = json.loads(pg.js("""(async () => { const D = await import('./js/lib/data.js');
      const ids = [...document.querySelectorAll('.ov-col .panel')].filter(p => /Inspections/.test(p.querySelector('h2').textContent))
        .flatMap(p => [...p.querySelectorAll('a[href^="#/cadet/"]')].map(a => a.getAttribute('href').split('/')[2]));
      return JSON.stringify(ids.map(id => D.T('cadets').find(c => c.id === id)?.tier)); })()""") or "[]")
    check(all(t == "GMC" for t in tiers), "overview as POC: inspection rows are GMC cadets only", tiers)
    insp_poc = text(pg, ".ov-col:last-child")
    pg.go("cadre", "staff"); pg.settle(); click(pg, "#wkPrev")
    check(J(pg, "/(\\d+) inspected/.exec(document.querySelector('.ov-sum')?.textContent||'')?.[1]") is not None, "overview as cadre: inspection summary shown")

    # ---- GMC can't open it
    pg.go("gmc", "staff"); st = pg.settle()
    check(st.get("h1") != "Staff overview", "overview: a GMC cadet can't open it", st.get("h1"))

    # ---- phone
    ph = Page(ch, 390, 844, light=True, mobile=True)
    ph.go("cadre", "staff"); ph.settle()
    check(ph.js("document.documentElement.scrollWidth <= innerWidth + 1"), "overview phone: no sideways scrolling")
    check(ph.js("getComputedStyle(document.querySelector('.ov')).gridTemplateColumns.split(' ').length") == 1, "overview phone: one column")
    ph.shot(f"{PFX}-phone.png", full=True)
    problems(ph, "overview phone")

    # ---- To-do, as a POC with standing duties
    pg.go("poc", "todo"); st = pg.settle()
    check(st.get("h1") == "My to-do", "todo: titled My to-do", st.get("h1"))
    badge = text(pg, "#side [data-badge] .bd")
    check(pg.js("!!document.querySelector('[data-do=approve]') && !!document.querySelector('[data-do=accept]')"), "todo: Greenlight and Accept buttons kept")
    grp = J(pg, "[...document.querySelectorAll('.tdo-main section:first-child .grp-l')].map(h=>h.textContent)")
    check(grp == ["Taskings", "Standing duties"], "todo: Waiting on you grouped into Taskings and Standing duties", grp)
    evb = J(pg, "[...document.querySelectorAll('.wo-evs a')].map(a=>a.getAttribute('href'))")
    check(len(evb) == 4 and all(h.startswith("#/attendance/event/") for h in evb), "todo: Take attendance folded into one row, a button per event", evb)
    check(pg.js("document.querySelector('.wo-evs').closest('.wo-r').classList.contains('late')"), "todo: the attendance row is marked late (events already past)")
    cnt = text(pg, ".tdo-main section:first-child h2 .cnt")
    check(cnt == "8", "todo: Waiting on you still counts each item (8)", cnt)
    check(pg.js("!!document.querySelector('.tk input[type=checkbox]')"), "todo: suspense checkboxes kept")
    check("Rankings to submit" not in text(pg, "#view"), "todo: no rankings section when none are open")
    problems(pg, "todo")

    # rankings to submit: an open cycle with no list from me shows up, the badge stays the same
    pg.js("""(async () => { const D = await import('./js/lib/data.js'); await D.need('ranking_cycles', 'ranking_submissions');
      D.S.t.ranking_cycles.push({ id: 'cy-test', name: 'Spring POC rankings', status: 'open', detachment_id: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' });
      location.hash = '#/todo?x=1'; })()"""); time.sleep(1.2)
    rk = text(pg, "#view")
    check("Rankings to submit" in rk and "Spring POC rankings" in rk and pg.js("!!document.querySelector('a[href=\"#/rankings/cy-test/mine\"]')"),
          "todo: an open ranking you haven't submitted shows, linking to your list", rk[:200])
    check(text(pg, "#side [data-badge] .bd") == badge, "todo: the To-do badge doesn't change", [badge, text(pg, "#side [data-badge] .bd")])
    pg.shot(f"{PFX}-todo.png", full=True)

    # ---- To-do as GMC: no staff groups, still works
    pg.go("gmc", "todo"); pg.settle()
    check("Standing duties" not in text(pg, "#view") and "Rankings to submit" not in text(pg, "#view"), "todo as GMC: no standing duties or rankings")
    problems(pg, "todo gmc")

    ph.go("poc", "todo"); ph.settle()
    check(ph.js("document.documentElement.scrollWidth <= innerWidth + 1"), "todo phone: no sideways scrolling")
    problems(ph, "todo phone")

    # ---- Posts & tracker (staff)
    pg.go("poc", "tasks"); st = pg.settle()
    check(st.get("h1") == "Posts & tracker", "posts: titled Posts & tracker", st.get("h1"))
    tabs = J(pg, "[...document.querySelectorAll('[data-tab]')].map(b=>b.textContent)")
    check(tabs == ["All posts", "Suspense tracker", "Staff to-do"], "posts: staff keep All posts, Suspense tracker and Staff to-do", tabs)
    sub_posts = text(pg, ".ph p")
    n_rows = pg.js("document.querySelectorAll('.pl-r').length")
    check(n_rows == 6, "posts: every post listed", n_rows)
    check("What's aimed at you is on My to-do" in sub_posts, "posts: says personal work is on My to-do", sub_posts)
    done = J(pg, "[...document.querySelectorAll('[data-trk]')].map(b=>b.textContent)")
    check(done and all(" of " in d and d.endswith("done") for d in done), "posts: suspenses show how many are done", done)
    check(pg.js("document.querySelectorAll('.pl-r [data-ed]').length") == 6 and pg.js("document.querySelectorAll('.pl-r [data-del]').length") == 6, "posts: Edit and Delete on each")
    pg.js("[...document.querySelectorAll('[data-k]')].find(b=>b.dataset.k==='suspense').click()"); time.sleep(0.3)
    check(pg.js("document.querySelectorAll('.pl-r').length") == 3, "posts: the Suspenses filter shows the three suspenses")
    pg.js("document.querySelector('.pl-r [data-del]').click()"); time.sleep(0.4)
    check(pg.js("!!document.querySelector('dialog[open]')"), "posts: Delete asks first")
    pg.js("document.querySelector('dialog[open] [value=cancel], dialog[open] button:not(.danger):not(.primary)')?.click()"); time.sleep(0.3)
    check(not [q for q in J(pg, "window.__qd||[]") if q.get("op") == "delete"], "posts: cancelling the delete deletes nothing")
    pg.js("document.querySelector('[data-trk]').click()"); time.sleep(0.5)
    check(pg.js("document.querySelector('[data-tab=tracker]').getAttribute('aria-pressed')") == "true", "posts: a done count opens the tracker")
    check(text(pg, ".ph p") != sub_posts, "posts: each tab says what it's for")
    heads = J(pg, "[...document.querySelectorAll('th.tr-h')].map(h=>h.innerText)")
    check(len(heads) == 3 and all(" of " in h for h in heads), "tracker: a column per suspense, with its title and how many are done", heads)
    before = pg.js("document.querySelectorAll('.tr-m tbody tr').length")
    pg.js("document.querySelector('#left').click()"); time.sleep(0.4)
    after = pg.js("document.querySelectorAll('.tr-m tbody tr').length")
    check(0 < after < before, "tracker: Only people with something left narrows the rows", [before, after])
    check(pg.js("!!document.querySelector('[data-export]')"), "tracker: download kept")
    pg.js("document.querySelector('button[data-t][data-on=\"1\"]').click()"); time.sleep(0.5)
    check([q for q in J(pg, "window.__qd||[]") if q.get("table") == "task_done" and q.get("op") in ("insert", "upsert")], "tracker: clicking a box checks it off for that person")
    problems(pg, "tracker")
    pg.js("document.querySelector('[data-tab=todo]').click()"); time.sleep(0.5)
    check(pg.js("document.querySelectorAll('#tb .tk input[data-done]').length") >= 1 and "Owner" in text(pg, "#tb"), "staff to-do: rows with a checkbox and owner")
    pg.js("document.querySelector('#tb input[data-done]').click()"); time.sleep(0.5)
    check([q for q in J(pg, "window.__qd||[]") if q.get("table") == "task_done" and q.get("op") in ("insert", "upsert")], "staff to-do: checking one off saves it")
    problems(pg, "staff to-do")

    # older posts fold away
    pg.js("""(async () => { const D = await import('./js/lib/data.js');
      D.S.t.tasks.push({ id: 'old-test', detachment_id: 1, kind: 'suspense', title: 'Old form', due: '2026-10-01', audience: ['all'], created_at: '2026-09-20T12:00:00Z', created_by: null });
      document.querySelector('[data-tab=posts]').click(); })()"""); time.sleep(0.6)
    check("Include older posts (1)" in text(pg, "#tb") and "Old form" not in text(pg, "#tb"), "posts: a post due months ago is folded away, with a count")
    pg.js("document.querySelector('#pold').click()"); time.sleep(0.4)
    check("Old form" in text(pg, "#tb"), "posts: Include older posts shows it")

    # ---- GMC: My posts
    pg.go("gmc", "tasks"); st = pg.settle()
    check(st.get("h1") == "My posts" and not pg.js("document.querySelector('[data-tab]')"), "my posts: GMC see My posts, no staff tabs", st.get("h1"))
    problems(pg, "my posts")

    for tabsel in ("posts", "todo"):
        ph.go("poc", "tasks"); ph.settle()
        ph.js(f"document.querySelector('[data-tab={tabsel}]').click()"); time.sleep(0.4)
        check(ph.js("document.documentElement.scrollWidth <= innerWidth + 1"), f"posts phone ({tabsel}): no sideways scrolling")
finally:
    ch.close()
print(f"flagged: {bad}")
sys.exit(1 if bad else 0)
