#!/usr/bin/env python3
"""Copy the repo's js/ and css/ into the harness site and rebuild its index.html from the repo's,
with an importmap covering every module and harness.js in place of app.js.
The harness's own files in site/ (harness.js, clock.js, fake-data.js) are left alone; clock.js runs first."""
import pathlib, re, shutil, sys
REPO = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent.parent  # default: this repo
H = pathlib.Path(__file__).parent / "site"
for d in ("js", "css", "img"):
    shutil.rmtree(H / d, ignore_errors=True)
    if (REPO / d).exists(): shutil.copytree(REPO / d, H / d)
html = (REPO / "index.html").read_text()
files = sorted(p.relative_to(REPO).as_posix() for p in (REPO / "js").rglob("*.js"))
imap = '<script src="clock.js"></script>\n<script type="importmap">\n{ "imports": {\n' + ",\n".join(f'  "./{f}": "./{f}?v=h"' for f in files) + "\n} }\n</script>"
html, n1 = re.subn(r'<script type="importmap">.*?</script>', lambda m: imap, html, flags=re.S)
html, n2 = re.subn(r'<script type="module" src="js/app\.js\?v=\d+"></script>', '<script type="module" src="harness.js"></script>', html)
assert n1 == 1 and n2 == 1, (n1, n2)
(H / "index.html").write_text(html)
print("synced", len(files), "modules")
