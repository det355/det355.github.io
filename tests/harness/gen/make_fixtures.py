#!/usr/bin/env python3
"""Rebuild site/fake-data.js from scratch, the same bytes every time:
  1. make_gen_json.py  gen/out/gen.json from the demo generator (as on 2026-12-10)
  2. base.py           site/fake-data.json: the 14 tables of the 2026-12-09 dump, with that day's edits
  3. ../augment.py     the staff-data tables from gen.json -> site/fake-data.js (recovered as it was)
  4. post.py           the 2026-12-11 edits (OPORD 14 details and signatures)
  5. form2.py          the Form 2 data (2026-12-17); skip it with --no-form2
Usage: python3 gen/make_fixtures.py [--no-form2]"""
import hashlib, json, pathlib, subprocess, sys
G = pathlib.Path(__file__).resolve().parent
H = G.parent
steps = [G / "make_gen_json.py", G / "base.py", H / "augment.py", G / "post.py"] + ([] if "--no-form2" in sys.argv else [G / "form2.py"])
for p in steps:
    r = subprocess.run([sys.executable, str(p)], cwd=H, capture_output=True, text=True)
    print(f"{p.name}: " + (r.stdout.strip().splitlines() or [""])[-1][:300])
    if r.returncode: sys.exit(r.stderr)
s = (H / "site/fake-data.js").read_bytes()
D = json.loads(s[s.index(b"{"):])
print(f"site/fake-data.js: {len(s)} bytes, md5 {hashlib.md5(s).hexdigest()}, {len(D['tables'])} tables")
print({k: len(v) for k, v in D["tables"].items()})
