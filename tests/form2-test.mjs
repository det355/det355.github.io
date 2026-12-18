// Unit tests for js/lib/form2.js: the Form 2's 25 competencies, how a Form 2 is scored, and what stops one
// saving. The database works the score out by the same rule (supabase/migrations/20261216000000_form2.sql).
// Run either way:
//   node tests/form2-test.mjs        (Node 22 or newer)
//   open tests/unit.html in a browser (from the live site, or any local web server)
import { OLA, CODES, CHARACTER, areaTotal, scoreOf, passes, cleanMarks, cleanComments, problems, sortCodes, itemName, fullName } from "../js/lib/form2.js";

const lines = [];
let pass = 0, fail = 0;
const same = (got, want, name) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; lines.push(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };

// The form
same(CODES.length, 25, "25 competencies");
same(OLA.map((g) => g.key).join(""), "PCWLM", "five areas in form order: Professionalism, Communication, Warfighting, Leadership, Mission Execution");
same(OLA.every((g) => g.items.length === 5 && g.items.every((i) => i.code[0] === g.key)), true, "five to an area, each code starting with its area's letter");
same(CHARACTER.map(([k]) => k), ["live", "lift", "elevate"], "Leader of Character: Live Honorably, Lift Others, Elevate Performance");
same(itemName("C3"), "C3 Develops People", "itemName");
same(fullName("C3"), "C3 Develops People - Develop Others", "fullName: the Airman and Guardian wording");
same(fullName("L5"), "L5 Moral/Physical Courage", "fullName: no Guardian wording");
same(sortCodes(["M1", "P2", "zz", "P2"]), ["P2", "M1"], "sortCodes: form order, unknown codes and repeats dropped");

// The score: each area -1, 0 or +1, added up
same(scoreOf({}), 0, "nothing marked: 0, a fail");
same(scoreOf({ C2: 1, L1: 1, P4: -1 }), 1, "the README's example: C +1, L +1, P -1 is +1");
same(scoreOf({ P1: 1, P2: 1, C1: -1 }), 0, "two +1s in one area count once");
same(scoreOf({ P1: 1, P2: -1 }), 0, "a +1 and a -1 in one area cancel");
same(scoreOf({ P1: 1, P2: 1, P3: 1, C1: 1 }), 2, "an area holds at +1");
same(scoreOf({ P1: 1, C1: 1, W1: 1, L1: 1, M1: 1 }), 5, "the most: +5");
same(scoreOf({ P1: -1, C1: -1, W1: -1, L1: -1, M1: -1 }), -5, "the least: -5");
same(scoreOf({ P1: "1", C1: "-1", W1: 2, L1: "x" }), 0, "anything but +1 or -1 is not observed");
same(areaTotal({ L1: -1, L2: -1, L3: 1 }, OLA[3]), -1, "an area with more -1s than +1s is -1");
same([passes(1), passes(0), passes(-2), passes(null)], [true, false, false, false], "+1 or better passes; no score isn't a pass");

// What's kept
same(cleanMarks({ M5: 1, P1: -1, X9: 1, C2: 0 }), { P1: -1, M5: 1 }, "marks: only +1 and -1 on the 25, in form order");
same(cleanComments({ P1: "  why ", C2: "x", M5: "" }, { P1: -1 }), { P1: "why" }, "comments: trimmed, only on marked competencies");

// What stops it saving (the database says the same)
const LOC = { live: "P", lift: "P", elevate: "F" };
same(problems({}, {}, ["P1", "C3"], LOC), ["Score P1 and C3: required at this event."], "a required competency left blank");
same(problems({ P1: -1, C3: 1 }, {}, ["P1", "C3"], LOC), ["Say why for the -1 on P1."], "a -1 with no comment");
same(problems({ W2: -1 }, { W2: " " }, [], LOC), ["Say why for the -1 on W2."], "a blank comment doesn't count");
same(problems({ P1: -1, C3: 1 }, { P1: "Late to the formation." }, ["P1", "C3"], LOC), [], "everything required scored, every -1 explained");
same(problems({}, {}, []), ["Mark Leader of character pass or fail: Live Honorably, Lift Others and Elevate Performance."], "Leader of character is required");
same(problems({}, {}, [], { live: "F", lift: "", elevate: "X" }), ["Mark Leader of character pass or fail: Lift Others and Elevate Performance."], "on all three lines, P or F only");
same(problems({ P1: -1 }, {}, ["C3"], { live: "P" }), ["Score C3: required at this event.", "Say why for the -1 on P1.", "Mark Leader of character pass or fail: Lift Others and Elevate Performance."], "every problem, in order");

const text = `form2.js\n${lines.join("\n")}\n${pass} passed, ${fail} failed`;
if (typeof document !== "undefined") { document.getElementById("out").textContent += text + "\n\n"; if (fail) document.title = "FAIL"; }
else { console.log(text); process.exitCode = fail ? 1 : 0; }
