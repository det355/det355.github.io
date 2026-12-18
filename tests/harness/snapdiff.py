#!/usr/bin/env python3
import difflib, json, sys
a, b = json.load(open(sys.argv[1])), json.load(open(sys.argv[2])); n = 0
for k in a.keys() | b.keys():
    if k not in a or k not in b: print("ONLY IN", "a" if k in a else "b", k); n += 1; continue
    for fld in ("text", "hrefs", "dlg", "problems", "h1"):
        x, y = a[k].get(fld), b[k].get(fld)
        if x == y: continue
        n += 1
        if isinstance(x, str) or isinstance(y, str):
            x, y = x or "", y or ""
            d = list(difflib.unified_diff(x.split("\n"), y.split("\n"), lineterm="", n=0))[2:]
        else:
            d = list(difflib.unified_diff([str(i) for i in (x or [])], [str(i) for i in (y or [])], lineterm="", n=0))[2:]
        print(f"=== {k} [{fld}]"); print("\n".join(l[:220] for l in d[:int(sys.argv[3]) if len(sys.argv) > 3 else 14]))
print(f"{n} differences across {len(a)} vs {len(b)} states")
