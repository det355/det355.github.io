import re, sys, glob, os
root = sys.argv[1]
bad = 0
for f in sorted(glob.glob(os.path.join(root, "js/**/*.js"), recursive=True)):
    s = open(f).read()
    imps = list(re.finditer(r'import\s*\{([^}]*)\}\s*from\s*"[^"]+";?', s))
    rest = s
    for m in reversed(imps):
        rest = rest[:m.start()] + " " * (m.end() - m.start()) + rest[m.end():]
    rest = rest.replace("...", "   ")
    for m in imps:
        for part in m.group(1).split(","):
            part = part.strip()
            if not part:
                continue
            name = part.split(" as ")[-1].strip()
            if not re.search(r'(?<![\w$.])' + re.escape(name) + r'(?![\w$])', rest):
                print(f"{os.path.relpath(f, root)}: unused import {name}")
                bad += 1
    # imported twice from the same module
    mods = [re.search(r'from\s*"([^"]+)"', m.group(0)).group(1) for m in imps]
    for x in set(mods):
        if mods.count(x) > 1:
            print(f"{os.path.relpath(f, root)}: two imports from {x}")
            bad += 1
print("unused imports:", bad)
