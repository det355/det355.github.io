#!/usr/bin/env python3
"""Form 2 data for the harness (added 2026-12-17), on top of the recovered site/fake-data.js.

- Calendar: OPORD 12 (week of 23 Nov: PT 12.1, LLAB 12) and LLAB 13 on OPORD 13, so this week, last week and
  two weeks ago each have an LLAB and a PT whose OPORD event links its attendance event (event_id). Attendance
  is filled in for the three new events. New rows go at the end, so T["opords"][0] is still OPORD 13.
- form2_setters: C/Quinlan (the poc persona) and C/Beckett (A5/8), added by Capt Rivera.
- form2_plans: LLAB 14 (this week) and LLAB 13 (last week), three required competencies and a situation each.
- form2s: 12 at LLAB 14, 13 and 12, by C/Quinlan, C/Zamora and C/Grant, on GMC cadets only (C/Calloway, the gmc
  persona, has two). Required codes are each +1 or -1, every -1 has a comment, and the score follows
  js/lib/form2.js: each area is the sign of its marks' sum, the score adds the five areas.
- evaluations: every row gets event_id (null), and the ones at CDI point at CDI's event (it's on OPORD 13).
Made-up names only, as in the rest of the data."""
import hashlib, json, pathlib, uuid
H = pathlib.Path(__file__).resolve().parent.parent
F = H / "site/fake-data.js"
s = F.read_text(); i, j = s.index("{"), s.rindex("}") + 1
D = json.loads(s[i:j]); T = D["tables"]; ME = D["me"]; DET = 1
assert "form2s" not in T, "form2.py has already run on this file (rebuild with make_fixtures.py)"
hid = lambda *k: str(uuid.UUID(bytes=hashlib.md5(("tiger-hq harness form2/" + "/".join(map(str, k))).encode()).digest(), version=4))
NOW = "2026-12-09T23:07:26.670993+00:00"
cad = {c["last_name"]: c for c in T["cadets"]}
prof = {p["username"]: p for p in T["profiles"]}
ev_by = {(e["name"], e["event_date"]): e for e in T["events"]}
op = {o["number"]: o for o in T["opords"]}
QUOTE = op[13]["quote"], op[13]["quote_by"]

# ---------------------------------------------------------------- calendar
def event(name, kind, date):
    e = {"id": hid("events", name, date), "detachment_id": DET, "name": name, "kind": kind, "event_date": date, "required_levels": [], "counts": True, "created_at": "2026-08-20T12:00:00+00:00"}
    T["events"].append(e); ev_by[(name, date)] = e; return e
def oevent(o, sort, e, **kw):
    x = {"id": hid("opord_events", e["name"], e["event_date"]), "opord_id": o["id"], "sort": sort, "name": kw.pop("name", e["name"]), "kind": e["kind"], "event_date": e["event_date"],
         "time_text": None, "location": None, "address": None, "uod": None, "mandatory": True, "signup": False, "signup_cap": None, "details": {}, "event_id": e["id"], "created_at": NOW}
    x.update(kw); T["opord_events"].append(x); return x
def sched(n, name, date):
    T["schedule_items"].append({"id": hid("schedule_items", n, name, date), "detachment_id": DET, "opord": n, "name": name, "event_date": date, "updated_by": ME["localadmin"], "created_at": NOW, "updated_at": NOW})

pt121, llab12, llab13 = event("PT 12.1", "PT", "2026-11-24"), event("LLAB 12", "LLAB", "2026-11-25"), event("LLAB 13", "LLAB", "2026-12-02")
op12 = {"id": hid("opords", 12), "detachment_id": DET, "number": 12, "week_start": "2026-11-23", "title": "Thanksgiving week",
        "notes": "Short week: PT 12.1 Tuesday and LLAB 12 Wednesday, then no PT Friday for Thanksgiving. Travel safe.",
        "quote": QUOTE[0], "quote_by": QUOTE[1], "refs": [], "published": True, "published_at": "2026-11-23T12:00:00+00:00", "updated_by": ME["localadmin"],
        "created_at": "2026-11-23T12:00:00+00:00", "updated_at": "2026-11-23T12:00:00+00:00"}
T["opords"].append(op12)
oevent(op12, 0, pt121, time_text="0600-0700", location="Track", uod="PTGs", details={"background": "Partner workout and a 2-mile run."})
oe12 = oevent(op12, 1, llab12, time_text="1600-1800", location="Main gym", uod="OCPs", details={"sob": "GMC 10.1", "contact": "C/Zamora (A35)", "background": "Flight drill evaluation."})
oe13 = oevent(op[13], 2, llab13, time_text="1600-1800", location="Field house", uod="OCPs", details={"sob": "GMC 10.3", "contact": "C/Zamora (A35)", "background": "Leadership reaction course."})
oe14 = next(e for e in T["opord_events"] if e["opord_id"] == op[14]["id"] and e["kind"] == "LLAB")
sched(12, "PT 12.1", "2026-11-24"); sched(12, "LLAB 12", "2026-11-25"); sched(13, "LLAB 13", "2026-12-02")


# ---------------------------------------------------------------- setters and plans
T["form2_setters"] = [
    {"detachment_id": DET, "profile_id": ME["localpoc"], "added_by": prof["rivera"]["id"], "created_at": "2026-11-20T15:00:00+00:00"},
    {"detachment_id": DET, "profile_id": prof["beckett"]["id"], "added_by": prof["rivera"]["id"], "created_at": "2026-11-20T15:05:00+00:00"},
]
SIT = {
    oe14["id"]: "Final LLAB flight drill competition. You are the element leader: form your element, march it to the judging area, run the sequence on the card and march it back. Judges score precision and command voice.",
    oe13["id"]: "Leadership reaction course, station 3. Your team has ten minutes and the gear in the box to get everyone and the ammo can across the 'river' without touching the water. Brief a plan, run it, and debrief.",
}
T["form2_plans"] = [
    {"opord_event_id": oe14["id"], "required": ["C1", "L1", "M4"], "situation": SIT[oe14["id"]], "updated_by": prof["beckett"]["id"], "updated_at": "2026-12-07T16:20:00+00:00"},
    {"opord_event_id": oe13["id"], "required": ["P2", "C2", "W2"], "situation": SIT[oe13["id"]], "updated_by": ME["localpoc"], "updated_at": "2026-11-30T18:45:00+00:00"},
]
plan = {p["opord_event_id"]: p for p in T["form2_plans"]}

# ---------------------------------------------------------------- Form 2s
AREAS = "PCWLM"
def score(marks): return sum((lambda t: (t > 0) - (t < 0))(sum(v for c, v in marks.items() if c[0] == a)) for a in AREAS)
RANK = {"Quinlan": "C/Maj", "Zamora": "C/Maj", "Grant": "C/Maj"}
FLT_CC = {"Alpha": "Quinlan", "Bravo": "Ramsey", "Charlie": "Rocha", "Delta": "Sato"}
FLT_RANK = {"Quinlan": "C/Maj", "Ramsey": "C/Capt", "Rocha": "C/Capt", "Sato": "C/Capt"}
PID = {"Quinlan": ME["localpoc"], "Zamora": prof["zamora"]["id"], "Grant": prof["grant"]["id"]}
label = lambda rank, ln: f"{rank} {ln}, {cad[ln]['first_name']}"
LLAB12_SIT = "Flight drill evaluation. March the flight from the formation area to the gym and back, calling every command yourself, then report the flight to the A35."
P3 = {"live": "P", "lift": "P", "elevate": "P"}
llab14 = ev_by[("LLAB 14", "2026-12-09")]
FORMS = [  # event, cadet, assessor, marks, comments, execution, loc, minutes after 2300Z on the day
    (llab13, "Brooks", "Quinlan", {"P2": 1, "C2": 1, "W2": 1}, {"W2": "Grabbed the plank and proposed the second plan before anyone asked."},
     "Calm, steady and kept the team talking. Ready for more responsibility.", P3, 20),
    (llab13, "Castillo", "Quinlan", {"P2": -1, "C2": 1, "W2": -1, "L1": 1}, {"P2": "Stuck with the first plan after it clearly failed.", "W2": "Waited to be told what to do on the second attempt.", "L1": "Made the call to reset when time was short."},
     "Good teammate, but needs to adjust faster when a plan breaks down.", {"live": "P", "lift": "P"}, 31),
    (llab13, "Holloway", "Grant", {"P2": 1, "C2": 1, "W2": 1, "C1": 1, "M2": 1}, {"M2": "Inventoried the gear box before the brief; nothing was wasted."},
     "Best brief of the station. Clear plan, clear roles.", P3, 44),
    (llab13, "Lindqvist", "Grant", {"P2": 1, "C2": -1, "W2": 1, "C3": 1}, {"C2": "Talked over two teammates during the planning brief.", "C3": "Coached the AS100 on the rope knot afterwards."},
     "Strong ideas; let the team finish theirs before deciding.", P3, 52),
    (llab12, "Calloway", "Zamora", {"L1": 1, "C1": 1, "P1": -1}, {"P1": "Rattled after the uniform correction and let it show for the rest of the lab.", "C1": "Commands carried to the back of the flight."},
     "Solid first time calling the flight. Shake off corrections and keep going.", {"live": "P", "lift": "P"}, 10),
    (llab12, "Delgado", "Zamora", {"C1": 1, "M1": 1}, {},
     "Called every command on time and owned one late turn without excuses.", P3, 18),
    (llab12, "Kessler", "Quinlan", {"W1": 1, "C4": -1}, {"C4": "Left the cleanup to the AS100s."},
     "Asked good questions about the sequence; pitch in when the lab wraps up.", {"live": "P", "lift": "F", "elevate": "P"}, 27),
    (llab14, "Calloway", "Quinlan", {"C1": 1, "L1": -1, "M4": 1, "P1": 1, "M1": 1},
     {"L1": "Froze when the element drifted off the line; needed the judge's prompt to call the correction.", "M4": "Every facing movement on the count."},
     "Big step up from LLAB 12. Next: make the correction yourself, sooner.", P3, 15),
    (llab14, "Abbott", "Quinlan", {"C1": 1, "L1": 1, "M4": 1, "C2": 1}, {"C2": "Kept the element together through the column movements."},
     "Sharp, confident and ready to lead an element in the spring.", P3, 24),
    (llab14, "Fontaine", "Zamora", {"C1": -1, "L1": 1, "M4": -1, "P3": 1}, {"C1": "Commands were too quiet to carry past the second rank.", "M4": "Two facing movements out of sequence and didn't catch it.", "P3": "Recovered well after the first mistake."},
     "Knows the sequence; needs the voice and the precision to match.", {"live": "P", "lift": "P", "elevate": "F"}, 33),
    (llab14, "Fletcher", "Zamora", {"C1": 1, "L1": 1, "M4": 1, "W2": 1, "L3": 1}, {"L3": "The element followed the corrections without a second look."},
     "Best element leader in Delta. Ready for Flt/CD.", P3, 41),
    (llab14, "Maddox", "Grant", {"C1": 1, "L1": -1, "M4": 1, "M1": -1}, {"L1": "Hesitated on whether to halt the element when the guide stepped off.", "M1": "Blamed the timer for the late start instead of owning it."},
     "Good commands; make the call and own the result.", {"live": "P", "lift": "P"}, 50),
]
# attendance at the new events: mostly present, a few excused, late or unexcused (fixed, from a hash);
# everyone with a Form 2 there was present
seen = {(e["id"], cad[ln]["id"]) for e, ln, *_ in FORMS}
for e in (pt121, llab12, llab13):
    for c in T["cadets"]:
        if c["status"] != "active": continue
        r = int(hashlib.md5(f'{e["id"]}/{c["id"]}'.encode()).hexdigest()[:8], 16) / 2**32
        st = "present" if (e["id"], c["id"]) in seen else "unexcused" if r < 0.015 else "excused" if r < 0.055 else "late" if r < 0.075 else "present"
        note = {"excused": ["Class conflict", "Medical", "Approved by cadre", "Exam"][int(r * 1000) % 4], "late": ["5 min late", "Train delay"][int(r * 1000) % 2]}.get(st)
        T["attendance"].append({"event_id": e["id"], "cadet_id": c["id"], "status": st, "note": note, "updated_by": ME["localadmin"], "updated_at": e["event_date"] + "T12:00:00+00:00"})
att = {(a["event_id"], a["cadet_id"]): a["status"] for a in T["attendance"]}
oe_of = {llab12["id"]: oe12, llab13["id"]: oe13, llab14["id"]: oe14}
T["form2s"] = []
for e, ln, by, marks, comments, execution, loc, mins in FORMS:
    c = cad[ln]
    loc = {k: (loc or {}).get(k, "P") for k in ("live", "lift", "elevate")}  # all three are required
    assert c["tier"] == "GMC" and c["status"] == "active", ln
    assert att.get((e["id"], c["id"]), "present") in ("present", "late"), (ln, e["name"])
    p = plan.get(oe_of[e["id"]]["id"])
    req = p["required"] if p else []
    assert all(marks.get(x) in (1, -1) for x in req), (ln, e["name"], req)
    assert all(comments.get(x) for x, v in marks.items() if v == -1), (ln, e["name"])
    order = [a + str(n) for a in AREAS for n in range(1, 6)]
    marks = {x: marks[x] for x in order if x in marks}
    comments = {x: comments[x] for x in order if x in comments}
    at = f'{e["event_date"]}T23:{mins:02d}:00+00:00'
    T["form2s"].append({
        "id": hid("form2s", e["name"], ln), "cadet_id": c["id"], "event_id": e["id"], "event_label": e["name"], "assess_date": e["event_date"],
        "assessor_id": PID[by], "assessor_label": label(RANK[by], by), "instructor_label": label(FLT_RANK[FLT_CC[c["flight"]]], FLT_CC[c["flight"]]),
        "class_flight": f'{c["as_level"]} / {c["flight"]}', "service": "USAF", "class_level": "Lower", "other": None,
        "situation": p["situation"] if p else LLAB12_SIT, "required": list(req), "marks": marks, "comments": comments, "execution": execution, "loc": loc,
        "score": score(marks), "created_at": at, "updated_at": at})

# ---------------------------------------------------------------- evaluations tied to OPORD events
cdi = ev_by[("CDI", "2026-12-04")]
assert any(x["event_id"] == cdi["id"] for x in T["opord_events"])
for x in T["evaluations"]:
    x["event_id"] = cdi["id"] if (x["event_label"], x["eval_date"]) == ("CDI", "2026-12-04") else None

F.write_text(s[:i] + json.dumps(D, separators=(",", ":"), ensure_ascii=False) + s[j:])
print("form2:", {k: len(T[k]) for k in ("events", "opords", "opord_events", "schedule_items", "attendance", "form2_setters", "form2_plans", "form2s")},
      "| scores", [f["score"] for f in T["form2s"]], "| evaluations at CDI linked:", sum(1 for x in T["evaluations"] if x["event_id"]))
