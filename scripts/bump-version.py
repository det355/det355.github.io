#!/usr/bin/env python3
"""Bump the cache-busting version in index.html so browsers load fresh JS and CSS right after a push.

GitHub Pages lets browsers cache files for 10 minutes. index.html carries an import map that adds
?v=N to every JavaScript module, so one bump refreshes all of them together.
Run from the repo root:  python3 scripts/bump-version.py
"""
import pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
html = (root / "index.html").read_text()
v = max(int(x) for x in re.findall(r"\?v=(\d+)", html)) + 1
mods = sorted(p.relative_to(root).as_posix() for p in (root / "js").rglob("*.js"))
imap = "<script type=\"importmap\">\n{ \"imports\": {\n" + ",\n".join(f'  "./{m}": "./{m}?v={v}"' for m in mods) + "\n} }\n</script>"
html = re.sub(r"<script type=\"importmap\">.*?</script>", imap, html, flags=re.S) if "importmap" in html else html.replace("<link rel=\"stylesheet\"", imap + "\n<link rel=\"stylesheet\"", 1)
html = re.sub(r"\?v=\d+", f"?v={v}", html)
(root / "index.html").write_text(html)
print(f"version {v}, {len(mods)} modules")
