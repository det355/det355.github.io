#!/usr/bin/env python3
"""Rebuild site/fake-data.json, the 14 tables the harness data started from.

On 2026-12-09 (transcript #2800) that file was a dump of the local Supabase right after the demo swap
(1-swap-in-demo.sql from src/gen.mjs + src/jobs-demo.mjs). No database is used here: the generator runs
under jsc and this script mirrors what the swap SQL and the column defaults did. Then the edits made to the
dump are replayed in order: #2848 / #2916 / #2922 (test accounts named Snuffy, C/Calloway, C/Quinlan) and
#3096 (org chart communication lines).

Ids: the generator's own were random, so they are rebuilt: the ones the old scripts or notes name are the
originals (C/Quinlan's cadet id is hardcoded in snapshot.py and readme_shots.py), the rest come from a hash,
so every run gives the same file. All names are the generator's made-up ones."""
import datetime as dt, hashlib, json, pathlib, re, subprocess, uuid
from zoneinfo import ZoneInfo

G = pathlib.Path(__file__).resolve().parent
H = G.parent
W = G / "work"
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
NOW = "2026-12-09T23:07:26.670993+00:00"        # now() inside the swap transaction (flights / det_settings updated_at)
BASE = dt.date(2026, 12, 8)                    # jobs-demo's base: the day before LLAB 14
NY = ZoneInfo("America/New_York")
ME = {"localadmin": "00000000-0000-0000-0000-0000000000a1", "localgmc": "00000000-0000-0000-0000-0000000000b2", "localpoc": "00000000-0000-0000-0000-0000000000c3"}
DET = 1

# ---------------------------------------------------------------- run the generator under jsc
W.mkdir(exist_ok=True)
jd = (G / "src/jobs-demo.mjs").read_text()
for a, b in [
    ("const raw = (s) => ({ $sql: s });", "const raw = (s) => s;"),
    ("const CID = (ln) => (lab(ln), raw(`(select cid::text from demo_jc where k = ${L(ln)})`));", 'const CID = (ln) => (lab(ln), "@CID:" + ln);'),
    ('const PID = (ln) => (ln === "admin" ? "adm" : (lab(ln), `(select pid from demo_jc where k = ${L(ln)})`));', 'const PID = (ln) => (ln === "admin" ? "@PID:admin" : (lab(ln), "@PID:" + ln));'),
    ('const WHO = (ln) => (ln === "admin" ? "adm_name" : (lab(ln), `(select who from demo_jc where k = ${L(ln)})`));', 'const WHO = (ln) => (ln === "admin" ? "@WHO:admin" : (lab(ln), "@WHO:" + ln));'),
    ("const DAY = (n) => raw(`to_char(${d(n)}, 'YYYY-MM-DD')`);", 'const DAY = (n) => "@DAY:" + n;'),
    ("const AT = ([n, hm]) => `((${d(n)} + time '${hm}') at time zone 'America/New_York')`;", 'const AT = ([n, hm]) => "@AT:" + n + "|" + hm;'),
    ('name: raw("adm_name"), profile_id: raw("adm::text")', 'name: "@WHO:admin", profile_id: "@PID:admin"'),
    ("  return { sql, boxes:", "  return { nodes, tk, TITLE, label: [...label], sql, boxes:"),
]:
    assert jd.count(a) == 1, a
    jd = jd.replace(a, b)
(W / "jobs-demo-rows.mjs").write_text(jd)
src = (G / "src/gen.mjs").read_text().split("\n")
start = next(i for i, l in enumerate(src) if l.startswith("// ---------- same generator"))
end = next(i for i, l in enumerate(src) if l.startswith("// ---------- SQL"))
head = '''import { itemsOf, scoreOf } from "../lib-5cea1f6/inspect.js";
import { parseOutline } from "../lib-6d59988/js/lib/orgtext.js";
import { CONFIG } from "../lib-6d59988/js/config.js";
import { jobsDemo } from "./jobs-demo-rows.mjs";
let __n = 0; const uid = () => "b0000000-0000-4000-8000-" + String(++__n).padStart(12, "0");
'''
tail = r'''
const JOBS = jobsDemo({ cadets, flights, parseOutline, unitLine: CONFIG.UNIT_LINE, uid });
print(JSON.stringify({ cadets, people, acct: [...acct], gmc4: gmc[4].id, poc0: poc[0].id, flightCC: flights.map((f, i) => [f, acct.get(poc[i].id)]),
  events, schedule_items, opords, opord_events, tasks, flight_roles, nodes: JOBS.nodes, tk: JOBS.tk, title: JOBS.TITLE, label: JOBS.label }));
'''
(W / "base-jsc.mjs").write_text(head + "\n".join(src[start:end]) + tail)
B = json.loads(subprocess.run([JSC, "-m", "base-jsc.mjs"], cwd=W, capture_output=True, text=True, check=True).stdout)

# ---------------------------------------------------------------- ids
KNOWN = {  # originals, from the transcripts
    ("cadets", "Quinlan"): "7c907fbd-eda7-4c60-bf43-01953003dd0d", ("cadets", "Calloway"): "6cc1ad56-923d-4560-b9af-e400a8d93082",
    ("cadets", "Abbott"): "50b5a750-bd3a-4ab2-b373-973a624b7626",
    ("profiles", "rivera"): "f1a9d992-02ea-4e39-8da8-8b166ec19246", ("profiles", "moreno"): "cd0b7acd-6494-4570-b645-7cc91325709f",
    ("profiles", "yates"): "200242e6-002f-4454-845e-ed7dfe1139fc", ("profiles", "archer"): "8c307243-7601-4865-a1a4-37c69ca03d4e",
    ("opords", 13): "82827c0a-4bbb-4e69-b027-57b9d2e04127", ("opords", 14): "e14c7d85-a6a8-4ffe-9baf-661165e91772",
    ("events", "PT 14.1"): "422986ff-585f-4409-a73d-479da24bcc99", ("events", "LLAB 14"): "7db584d8-d3fc-45df-b02c-74d5a1dc3c40",
    ("events", "PT 14.2"): "37315e1b-70c2-4825-a2e9-6decfc84afc0", ("events", "Extra Drill"): "7038752d-d502-45cb-96a8-c5b5d30f1039",
    ("org_positions", "A1/3 Operations"): "90ddbcaf-faa8-463f-b4b4-5e98fc29f9a0", ("org_positions", "A35 Future Ops"): "18429aa3-6c8b-4d18-ab65-ced997a57fcc",
    ("org_positions", "A34 DPFO"): "6332d019-4df5-48a3-a8ae-f96831f84a77",
    ("taskings", "FTX PT plan CONOP"): "524789d5-7f6c-4385-8afc-bf492d089422", ("taskings", "PT safety brief for the FTX"): "e79c9612-714f-46df-8c09-d9c3d162b8e8",
    ("taskings", "Spring LLAB 1 CONOP"): "2fbe5634-bb7d-410d-a5cc-ceb336c69ea1", ("taskings", "Holiday Social budget"): "60cdcad7-ea79-4191-bbb5-bda77db3c3d4",
    ("taskings", "Uniform and equipment inventory"): "b577bca2-ad18-4139-beb7-c9e695e13dfa", ("taskings", "Guidon and flag count"): "a7ea0eeb-9345-4736-aae3-0ebf66a4ce11",
    ("taskings", "Spring recruiting social media plan"): "88ca6b26-cb93-4bc4-98ff-bc000abf859b", ("taskings", "Wing standards brief for LLAB 1"): "536c0dbd-cbe2-4ff9-ad58-65e565c956ad",
    ("taskings", "Spring semester calendar"): "b0b50598-1240-410b-8d4e-d980d5d63f0f", ("taskings", "Flight competition score sheets"): "734ccabb-9ac9-486b-8d6a-b0b36202056a",
    ("taskings", "Dining Out venue options"): "e255dc89-3b32-4c9e-a3a3-6825c4ce730f", ("taskings", "Finals week morale event"): "c0c1bcb5-7a44-4968-a622-03bb408bf5c1",
    ("taskings", "RFF for Week 13"): "d1ebe12d-4dc1-4b1c-96ae-546558b0c58c", ("taskings", "RFF for Week 14"): "47731d52-0439-4e1e-a38d-9cea96d02148",
    ("taskings", "Holiday Social RFF"): "98199405-7844-42d7-8859-dd4be69ed17a", ("taskings", "RFF for Spring Week 1"): "8b1dae82-fe4e-43f6-bad9-8b93e189d1a2",
}
def hid(*key):
    return str(uuid.UUID(bytes=hashlib.md5(("tiger-hq harness fixture/" + "/".join(map(str, key))).encode()).digest(), version=4))
IDS = {}
def assign(table, key, placeholder):
    IDS[placeholder] = KNOWN.get((table, key)) or hid(table, key)
for c in B["cadets"]: assign("cadets", c["last_name"], c["id"])
for p in B["people"]: assign("profiles", p["username"], p["id"])
for e in B["events"]: assign("events", e["name"] if (("events", e["name"]) in KNOWN) else f'{e["name"]}|{e["event_date"]}', e["id"])
for s in B["schedule_items"]: assign("schedule_items", f'{s["opord"]}|{s["name"]}|{s["event_date"]}', s["id"])
for o in B["opords"]: assign("opords", o["number"], o["id"])
for e in B["opord_events"]: assign("opord_events", f'{e["name"]}|{e["event_date"]}', e["id"])
for t in B["tasks"]: assign("tasks", t["title"], t["id"])
for n in B["nodes"]: assign("org_positions", n["title"] if ("org_positions", n["title"]) in KNOWN else f'{n["sort"]}|{n["title"]}', n["id"])
for t in B["tk"]: assign("taskings", t["title"], t["id"])
def R(v):
    """Placeholder ids -> final ids, anywhere in a value."""
    if isinstance(v, str): return IDS.get(v, v)
    if isinstance(v, list): return [R(x) for x in v]
    if isinstance(v, dict): return {k: R(x) for k, x in v.items()}
    return v
assert not [k for k, v in IDS.items() if list(IDS.values()).count(v) > 1], "id clash"

def jsonb(v):
    """Postgres jsonb key order: shorter keys first, then bytewise."""
    if isinstance(v, dict): return {k: jsonb(v[k]) for k in sorted(v, key=lambda k: (len(k.encode()), k.encode()))}
    if isinstance(v, list): return [jsonb(x) for x in v]
    return v
ts = lambda s: s.replace("Z", "+00:00") if s else s       # '2026-12-05T12:00:00Z' as timestamptz comes back with +00:00

# ---------------------------------------------------------------- the swap's inserts, as rows
cadets = [{"id": R(c["id"]), "detachment_id": DET, "last_name": c["last_name"], "first_name": c["first_name"], "as_level": c["as_level"], "tier": c["tier"],
           "school": c["school"], "flight": c["flight"], "squadron": c["squadron"], "status": c["status"], "notes": None,
           "created_at": "2026-08-20T12:00:00+00:00", "updated_at": "2026-08-20T12:00:00+00:00", "away_reason": c["away_reason"], "directorate": c["directorate"]} for c in B["cadets"]]
cad_by_ln = {c["last_name"]: c for c in cadets}
acct = {R(k): v for k, v in B["acct"]}                     # cadet id -> 'gmc' / 'poc' / profile placeholder
REF = lambda x: {"gmc": ME["localgmc"], "poc": ME["localpoc"], "admin": ME["localadmin"]}.get(x, R(x))
profiles = [{"id": R(p["id"]), "username": p["username"], "display_name": p["display_name"], "role": p["role"], "detachment_id": DET, "all_detachments": False,
             "staff_group": p["staff_group"], "active": True, "created_at": "2026-08-25T12:00:00+00:00", "cadet_id": R(p["cadet_id"])} for p in B["people"]]
profiles += [
    {"id": ME["localadmin"], "username": "localadmin", "display_name": "Local Admin", "role": "admin", "detachment_id": DET, "all_detachments": False, "staff_group": None, "active": True, "created_at": "2026-08-01T00:00:00+00:00", "cadet_id": None},
    {"id": ME["localgmc"], "username": "localgmc", "display_name": "Local GMC", "role": "gmc", "detachment_id": DET, "all_detachments": False, "staff_group": None, "active": True, "created_at": "2026-08-02T00:00:00+00:00", "cadet_id": R(B["gmc4"])},
    {"id": ME["localpoc"], "username": "localpoc", "display_name": "Local POC", "role": "poc", "detachment_id": DET, "all_detachments": False, "staff_group": "A3/A1", "active": True, "created_at": "2026-08-03T00:00:00+00:00", "cadet_id": R(B["poc0"])},
]
detachments = [{"id": DET, "code": "355", "name": "AFROTC Detachment 355", "nickname": "The Flying Tigers", "created_at": "2026-12-07T19:20:00+00:00"}]
events = [{"id": R(e["id"]), "detachment_id": DET, "name": e["name"], "kind": e["kind"], "event_date": e["event_date"], "required_levels": [], "counts": e["counts"],
           "created_at": "2026-08-20T12:00:00+00:00"} for e in B["events"]]
schedule_items = [{"id": R(s["id"]), "detachment_id": DET, "opord": s["opord"], "name": s["name"], "event_date": s["event_date"], "updated_by": ME["localadmin"],
                   "created_at": NOW, "updated_at": NOW} for s in B["schedule_items"]]
opords = [{"id": R(o["id"]), "detachment_id": DET, "number": o["number"], "week_start": o["week_start"], "title": o["title"], "notes": o["notes"], "quote": o["quote"],
           "quote_by": o["quote_by"], "refs": [], "published": o["published"], "published_at": ts(o["published_at"]), "updated_by": ME["localadmin"],
           "created_at": ts(o["created_at"]), "updated_at": ts(o["created_at"])} for o in B["opords"]]
opord_events = [{"id": R(e["id"]), "opord_id": R(e["opord_id"]), "sort": e["sort"], "name": e["name"], "kind": e["kind"], "event_date": e["event_date"], "time_text": e["time_text"],
                 "location": e["location"], "address": e["address"], "uod": e["uod"], "mandatory": e["mandatory"], "signup": e["signup"], "signup_cap": e["signup_cap"],
                 "details": jsonb(e["details"]), "event_id": R(e["event_id"]), "created_at": NOW} for e in B["opord_events"]]
tasks = [{"id": R(t["id"]), "detachment_id": DET, "kind": t["kind"], "title": t["title"], "body": t["body"], "link": t["link"], "due": t["due"], "priority": t["priority"],
          "audience": t["audience"], "author_name": t["author_name"], "created_by": REF(t["by"]) or ME["localadmin"], "created_at": ts(t["created_at"]), "updated_at": ts(t["created_at"])} for t in B["tasks"]]
flights = [{"id": hid("flights", f), "detachment_id": DET, "name": f, "commander_id": REF(cc), "positions": None, "updated_at": NOW} for f, cc in B["flightCC"]]
flight_roles = [{"id": hid("flight_roles", r["week_start"], r["flight"], r["position"], r["slot"]), "detachment_id": DET, "week_start": r["week_start"], "flight": r["flight"],
                 "position": r["position"], "slot": r["slot"], "cadet_id": R(r["cadet_id"]), "name": r["name"]} for r in B["flight_roles"]]

# ---------------------------------------------------------------- the jobs block (org chart, det_settings, taskings)
label = dict(B["label"])
def pid(ln):   # (select x.id from profiles x where x.cadet_id = c.id order by x.created_at limit 1)
    if ln == "admin": return ME["localadmin"]
    c = cad_by_ln[ln]
    mine = sorted((p for p in profiles if p["cadet_id"] == c["id"]), key=lambda p: p["created_at"])
    return mine[0]["id"] if mine else None
def who(ln):
    if ln == "admin": return next(p for p in sorted(profiles, key=lambda p: p["created_at"]) if p["role"] == "admin")["display_name"]
    i = pid(ln)
    return next((p["display_name"] for p in profiles if p["id"] == i), None) or "C/" + ln
day = lambda n: (BASE + dt.timedelta(days=int(n))).isoformat()
def at(n, hm):
    d = BASE + dt.timedelta(days=int(n)); h, m = map(int, hm.split(":"))
    return dt.datetime(d.year, d.month, d.day, h, m, tzinfo=NY).astimezone(dt.timezone.utc).isoformat()
def fill(v):
    if isinstance(v, str):
        m = re.fullmatch(r"@(CID|PID|WHO|DAY|AT):(.*)", v)
        if not m: return v
        k, a = m.groups()
        return {"CID": lambda: cad_by_ln[a]["id"], "PID": lambda: pid(a), "WHO": lambda: who(a), "DAY": lambda: day(a), "AT": lambda: at(*a.split("|"))}[k]()
    if isinstance(v, list): return [fill(x) for x in v]
    if isinstance(v, dict): return {k: fill(x) for k, x in v.items()}
    return v
ln_of = {c["id"]: c["last_name"] for c in B["cadets"]}
org_positions = [{"id": R(n["id"]), "detachment_id": DET, "parent_id": R(n["parent_id"]), "sort": n["sort"], "title": n["title"],
                  "holders": jsonb([{"cadet_id": cad_by_ln[ln_of[h["cadet_id"]]]["id"] if h["cadet_id"] else None, "label": h["label"]} for h in n["holders"]]),
                  "line": n["line"], "color": n["color"], "flight": n["flight"], "created_at": NOW} for n in B["nodes"]]
det_settings = [{"detachment_id": DET, "data": jsonb({"org_title": B["title"]}), "updated_at": NOW}]
taskings, tasking_log = [], []
for t in B["tk"]:
    log = t["log"]
    taskings.append({"id": R(t["id"]), "detachment_id": DET, "kind": t["kind"], "title": t["title"], "details": t["details"], "link": t["link"],
                     "due": None if t["due"] is None else day(t["due"]), "status": t["status"], "step": t["step"],
                     "assignees": jsonb(fill(t["assignees"])), "route": jsonb(fill(t["route"])), "rff": jsonb(fill(t["rff"])) if t["rff"] else None,
                     "from_profile": pid(t["from"][0]), "from_cadet": cad_by_ln[t["from"][0]]["id"], "from_name": label[t["from"][0]], "from_title": t["from"][1],
                     "created_at": at(*log[0][1]), "updated_at": at(*log[-1][1]), "closed_at": at(*t["closed"]) if t["closed"] else None})
    for i, (action, when, ln, *rest) in enumerate(log):
        note = rest[0] if rest else None
        step_label = rest[1] if len(rest) > 1 else None
        tasking_log.append({"id": hid("tasking_log", t["title"], i), "tasking_id": R(t["id"]), "at": at(*when), "profile_id": pid(ln), "who": who(ln),
                            "action": action, "step_label": step_label or None, "note": note or None})

d = {"me": dict(ME), "tables": {"profiles": profiles, "detachments": detachments, "cadets": cadets, "det_settings": det_settings, "org_positions": org_positions,
                                "taskings": taskings, "tasking_log": tasking_log, "flights": flights, "opords": opords, "opord_events": opord_events, "events": events,
                                "schedule_items": schedule_items, "flight_roles": flight_roles, "tasks": tasks}}
print("dump:", {k: len(v) for k, v in d["tables"].items()})

# ---------------------------------------------------------------- #2848: the test accounts' display names
names = {'localpoc': 'C/Maj Quinlan', 'localgmc': 'C/Calloway', 'localadmin': 'Snuffy'}
ids = {v: k for k, v in d['me'].items()}
for pr in d['tables']['profiles']:
    if pr['id'] in ids: pr['display_name'] = names[ids[pr['id']]]
# ---------------------------------------------------------------- #2916: the same names in the Jobs records
m = {'Local POC': 'C/Maj Quinlan', 'Local GMC': 'C/Calloway', 'Local Admin': 'Snuffy'}
for l in d['tables']['tasking_log']:
    l['who'] = m.get(l['who'], l['who'])
for t in d['tables']['taskings']:
    for s in t.get('route') or []:
        if s.get('by') in m: s['by'] = m[s['by']]
        if s.get('name') in m: s['name'] = m[s['name']]
    if t.get('from_name') in m: t['from_name'] = m[t['from_name']]
# ---------------------------------------------------------------- #2922: C/Maj Quinlan -> C/Quinlan
for pr in d['tables']['profiles']:
    if pr['display_name'] == 'C/Maj Quinlan': pr['display_name'] = 'C/Quinlan'
for l in d['tables']['tasking_log']:
    if l['who'] == 'C/Maj Quinlan': l['who'] = 'C/Quinlan'
for t in d['tables']['taskings']:
    for s in t.get('route') or []:
        if s.get('by') == 'C/Maj Quinlan': s['by'] = 'C/Quinlan'
# ---------------------------------------------------------------- #3096: communication lines on the org chart
o = d['tables']['org_positions']; by = {x['title']: x['id'] for x in o}
for x in o: x['links'] = []
for x in o:
    if x['title'] == 'A35 Future Ops': x['links'] = [by['A4/7 Support'], by['A5/8 Plans and Programs'], by['CW/OGV Standards']]
    if x['title'] == 'A34 PFO': x['links'] = [by['A4/7 Support']]

leftover = re.findall(r'"@(?:CID|PID|WHO|DAY|AT):[^"]*"|b0000000-0000-4000-8000-\d{12}', json.dumps(d))
assert not leftover, leftover[:5]
(H / "site").mkdir(exist_ok=True)
json.dump(d, open(H / "site/fake-data.json", "w"))
print("wrote site/fake-data.json")
