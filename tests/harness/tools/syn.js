let bad = 0;
for (const f of arguments) {
  try { checkModuleSyntax(read(f)); } catch (e) { bad++; print(f + ": " + e); }
}
print(bad ? bad + " file(s) with syntax errors" : "syntax ok (" + arguments.length + " files)");
