#!/usr/bin/env python3
"""Rebuild gen/out/gen.json exactly as on 2026-12-10 (transcript #4418): the demo generator's body from
src/gen.mjs (seed 355) run under jsc with deterministic ids 9e000000-0000-4000-8000-<n>. augment.py reads it."""
import pathlib, shutil, subprocess
G = pathlib.Path(__file__).resolve().parent
OUT = G / "out"                         # where augment.py looks (not committed)
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
OUT.mkdir(exist_ok=True)
for f in ("inspect.js", "util.js"):   # js/lib at 5cea1f6, the commit checked out when gen.json was made
    shutil.copy(G / "lib-5cea1f6" / f, OUT / f)
src = (G / "src/gen.mjs").read_text().split("\n")
start = next(i for i, l in enumerate(src) if l.startswith("// ---------- same generator"))
end = next(i for i, l in enumerate(src) if l.startswith("// ---------- SQL"))
body = "\n".join(src[start:end])
head = '''import { itemsOf, scoreOf } from "./inspect.js";
let __n = 0; const uid = () => "9e000000-0000-4000-8000-" + String(++__n).padStart(12, "0");
'''
tail = r'''
const OUT = {
  cadets: cadets.map((c) => ({ id: c.id, last_name: c.last_name, first_name: c.first_name })),
  events: events.map((e) => ({ id: e.id, name: e.name, event_date: e.event_date })),
  people: people.map((p) => ({ id: p.id, username: p.username })),
  byLabel: [...byLabel],
  attendance: attendance.map((a) => ({ event_id: a.e.id, cadet_id: a.c.id, status: a.status, note: a.note })),
  pfa_tests: TESTS, pfa_results: pfa, evaluations, cadet_notes, discipline,
  signups: [["gmc", drillOE], ...fakeGmc.slice(0, 6).map((p) => [p, drillOE]), ["admin", socialOE], ["poc", socialOE], [rivera.id, socialOE], [moreno.id, socialOE], ...fakePoc.slice(0, 8).map((p) => [p, socialOE]), ...fakeGmc.slice(0, 11).map((p) => [p, socialOE])].map(([p, oe]) => ({ p, oe: oe.name })),
  tasks: tasks.map((t) => ({ id: t.id, title: t.title })),
  task_done: tasks.slice(0, 2).flatMap((t) => fakeGmc.slice(0, 7).map((p) => ({ t: t.id, p }))),
  resources, cycle, subs, entries, report,
  inspections: inspections.map((i) => ({ id: i.id, cadet_id: i.c.id, inspection_date: i.e.event_date, event_id: i.e.id, event_label: i.e.name, uniform: i.uniform, marks: i.marks, missed: i.missed, score: i.score, passed: i.passed, comments: i.comments, by: i.by, who: i.who, at: i.at })),
};
print(JSON.stringify(OUT));
'''
(OUT / "gen-jsc.mjs").write_text(head + body + tail)
r = subprocess.run([JSC, "-m", "gen-jsc.mjs"], cwd=OUT, capture_output=True, text=True, check=True)
(OUT / "gen.json").write_text(r.stdout)
print("gen.json", len(r.stdout.encode()), "bytes (the original was 420367)")
