# Names exported by the app's modules, used in a file that neither imports nor declares them.
import re, sys, glob, os
root = os.path.join(sys.argv[1], "js")
files = sorted(glob.glob(os.path.join(root, "**/*.js"), recursive=True))
exports = {}
for f in files:
    s = open(f).read()
    for m in re.finditer(r'export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([A-Za-z_$][\w$]*)', s):
        exports.setdefault(m.group(1), os.path.relpath(f, root))
    for m in re.finditer(r'export\s*\{([^}]*)\}', s):
        for p in m.group(1).split(","):
            p = p.strip().split(" as ")[-1].strip()
            if p: exports.setdefault(p, os.path.relpath(f, root))
bad = 0
for f in files:
    s = open(f).read()
    code = re.sub(r'//[^\n]*', '', s)
    code = re.sub(r'`(?:[^`\\]|\\.)*`', lambda m: re.sub(r'[^${}()\w\s.,=>]+', ' ', m.group(0)), code)  # keep template expressions
    imported = set()
    for m in re.finditer(r'import\s*\{([^}]*)\}\s*from', s):
        for p in m.group(1).split(","):
            p = p.strip().split(" as ")[-1].strip()
            if p: imported.add(p)
    for name, src in exports.items():
        if os.path.relpath(f, root) == src or name in imported:
            continue
        if not re.search(r'(?<![\w$.])' + re.escape(name) + r'\s*\(', code) and not re.search(r'(?<![\w$.])\.\.\.' + re.escape(name) + r'(?![\w$])', code):
            continue
        decl = re.search(r'(?:const|let|var|function)\s+' + re.escape(name) + r'(?![\w$])|[{,(]\s*' + re.escape(name) + r'\s*[,})=:]|\b' + re.escape(name) + r'\s*=>', code)
        if decl:
            continue
        print(f"{os.path.relpath(f, root)}: uses {name} (exported by {src}) without importing it")
        bad += 1
print("missing:", bad)
