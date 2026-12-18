#!/usr/bin/env python3
"""Harness only: add the staff-data tables (attendance, PFRA, evals, notes, discipline, inspections, rankings,
sign-ups, resources, meeting notes, eval items) to site/fake-data.js, from the demo generator's output (gen.json)
with its ids mapped onto fake-data.json's cadets, events and accounts."""
import json, pathlib, re
H = pathlib.Path(__file__).resolve().parent
G = json.load(open(H / "gen/out/gen.json"))
D = json.load(open(H / "site/fake-data.json"))
T = D["tables"]; ME = D["me"]; DET = 1
INIT = (H.parent.parent / "supabase/migrations/20261207000000_init.sql").read_text()
cad = {(c["last_name"], c["first_name"]): c["id"] for c in T["cadets"]}
C = {c["id"]: cad[(c["last_name"], c["first_name"])] for c in G["cadets"]}
evk = {(e["name"], e["event_date"]): e["id"] for e in T["events"]}
E = {e["id"]: evk[(e["name"], e["event_date"])] for e in G["events"]}
usr = {p["username"]: p["id"] for p in T["profiles"]}
P = {p["id"]: usr.get(p["username"]) for p in G["people"]}
P.update({"gmc": ME["localgmc"], "poc": ME["localpoc"], "admin": ME["localadmin"]})
lab = {k: P.get(v) for k, v in G["byLabel"]}
oe = {o["name"]: o["id"] for o in T["opord_events"]}
tk = {t["title"]: t["id"] for t in T["tasks"]}
TK = {t["id"]: tk[t["title"]] for t in G["tasks"]}
n = 0
def uid():
    global n; n += 1; return "7a000000-0000-4000-8000-%012d" % n
ts = lambda d: d + "T12:00:00+00:00"
miss = [k for k, v in P.items() if v is None]
assert not miss, miss
T["attendance"] = [{"event_id": E[a["event_id"]], "cadet_id": C[a["cadet_id"]], "status": a["status"], "note": a["note"], "updated_by": ME["localadmin"], "updated_at": ts("2026-12-01")} for a in G["attendance"]]
T["pfa_tests"] = [{**t, "detachment_id": DET, "created_at": ts("2026-09-01")} for t in G["pfa_tests"]]
T["pfa_results"] = [{**r, "cadet_id": C[r["cadet_id"]], "updated_by": ME["localadmin"]} for r in G["pfa_results"]]
items = re.search(r"insert into public\.eval_items \(code, label, kind, sort\) values\n(.*?);", INIT, re.S).group(1)
T["eval_items"] = [{"id": i + 1, "code": m[0], "label": m[1], "kind": m[2], "sort": int(m[3]), "active": True} for i, m in enumerate(re.findall(r"\('([^']*)', '([^']*)', '(\w+)', (\d+)\)", items))]
T["evaluations"] = [{"id": e["id"], "cadet_id": C[e["cadet_id"]], "evaluator_id": lab.get(e["evaluator_label"]), "evaluator_label": e["evaluator_label"], "eval_date": e["eval_date"], "event_label": e["event_label"], "squadron": None,
                     "scores": e["scores"], "comments": e["comments"], "did_well": e["did_well"], "focus_area": e["focus_area"], "follow_up": e.get("follow_up"), "created_at": ts(e["eval_date"])} for e in G["evaluations"]]
T["cadet_notes"] = [{"id": x["id"], "cadet_id": C[x["cadet_id"]], "author_id": lab.get(x["source"]), "source": x["source"], "body": x["body"], "created_at": x["created_at"]} for x in G["cadet_notes"]]
T["discipline"] = [{**x, "cadet_id": C[x["cadet_id"]], "entered_by": ME["localadmin"]} for x in G["discipline"]]
T["signups"] = [{"opord_event_id": oe[s["oe"]], "profile_id": P.get(s["p"], s["p"]), "created_at": ts("2026-12-08")} for s in G["signups"] if P.get(s["p"], s["p"])]
T["task_done"] = [{"task_id": TK[x["t"]], "profile_id": P[x["p"]], "done_at": ts("2026-12-08")} for x in G["task_done"]]
T["resources"] = [{**r, "detachment_id": DET, "audience": ["all"], "created_by": ME["localadmin"]} for r in G["resources"]]
cy = G["cycle"]
T["ranking_cycles"] = [{**cy, "detachment_id": DET, "created_by": ME["localadmin"]}]
T["ranking_submissions"] = [{"id": s["id"], "cycle_id": cy["id"], "ranker_id": P[s["ranker"]], "ranker_label": s["ranker_label"], "group_label": s["group_label"], "status": "submitted", "updated_at": s["submitted_at"], "submitted_at": s["submitted_at"]} for s in G["subs"]]
T["ranking_entries"] = [{"submission_id": e["submission_id"], "cadet_id": C[e["cadet_id"]], "position": e["position"], "note": e["note"]} for e in G["entries"]]
T["weekly_reports"] = [{"detachment_id": DET, "week_start": G["report"]["week_start"], "title": None, "data": G["report"]["data"], "updated_by": ME["localadmin"], "updated_at": ts("2026-12-05")}]
T["inspections"] = [{"id": i["id"], "cadet_id": C[i["cadet_id"]], "inspection_date": i["inspection_date"], "event_id": E[i["event_id"]], "event_label": i["event_label"], "uniform": i["uniform"], "marks": i["marks"], "missed": i["missed"],
                     "score": i["score"], "passed": i["passed"], "comments": i["comments"], "inspector_id": P.get(i["by"]) if i["by"] else None, "inspector_label": i["who"], "created_at": i["at"]} for i in G["inspections"]]
for p in T["profiles"]:
    p["username"] = {"localgmc": "calloway.s", "localpoc": "quinlan", "localadmin": "admin"}.get(p["username"], p["username"])
(H / "site/fake-data.js").write_text("export default " + json.dumps(D))
print({k: len(v) for k, v in T.items()})
