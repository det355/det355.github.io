import "./globals.js";
import * as U from "./js/lib/util.js";
import * as I from "./js/lib/inspect.js";
import * as C from "./js/lib/calc.js";
import * as O from "./js/lib/orgtext.js";
import * as SP from "./js/lib/schedparse.js";
import { orgTree } from "./js/lib/jobs.js";
let pass = 0, fail = 0;
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else { fail++; print(`FAIL ${name}\n   got  ${g}\n   want ${w}`); } };
// ---- escaping
eq("esc", U.esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
eq("esc null", U.esc(null), ""); eq("esc 0", U.esc(0), "0");
// ---- dates: local, across DST (US: 8 Mar 2026, 1 Nov 2026; NZ: 5 Apr 2026, 27 Sep 2026)
eq("addDays dst start", U.addDays("2026-03-07", 1), "2026-03-08");
eq("addDays dst start2", U.addDays("2026-03-08", 1), "2026-03-09");
eq("addDays dst end", U.addDays("2026-10-31", 1), "2026-11-01");
eq("addDays dst end2", U.addDays("2026-11-01", 7), "2026-11-08");
eq("addDays nz", U.addDays("2026-09-26", 2), "2026-09-28");
eq("addDays neg", U.addDays("2026-03-01", -1), "2026-02-28");
eq("addDays year", U.addDays("2026-12-31", 1), "2027-01-01");
eq("weekStart sun", U.weekStart("2026-12-13"), "2026-12-07");
eq("weekStart mon", U.weekStart("2026-12-07"), "2026-12-07");
eq("weekStart dst", U.weekStart("2026-03-10"), "2026-03-09");
eq("weekStart dst sun", U.weekStart("2026-11-01"), "2026-10-26");
eq("fmtDay", U.fmtDay("2026-12-07"), "7 Dec");
eq("fmtWeek", U.fmtWeek("2026-12-07"), "7 Dec to 13 Dec");
const n = new Date(); eq("today", U.today(), `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`);
eq("toISODate iso", U.toISODate("2026-09-15"), "2026-09-15");
eq("toISODate us", U.toISODate("9/15/2026"), "2026-09-15");
eq("toISODate us2", U.toISODate("9/15/26"), "2026-09-15");
eq("toISODate serial", U.toISODate(46280), "2026-09-15");
eq("toISODate words", U.toISODate("15 Sep 2026"), "2026-09-15");
eq("toISODate bad", U.toISODate("hello"), null);
eq("toISODate feb30", U.toISODate("2026-02-30"), null);
eq("leadDate", SP.leadDate("15 Sep 26 - Diagnostic PFA", 2026).date, "2026-09-15");
eq("leadDate us", SP.leadDate("9/15", 2026).date, "2026-09-15");
eq("leadDate serial", SP.leadDate(46280, 2026).date, "2026-09-15");
// ---- CSV
const rows = [["a", "b,c", 'say "hi"', "line1\nline2", ""], ["1", "2", "3", "4", "5"]];
eq("csv roundtrip", U.parseCSV(U.toCSV(rows)), rows);
eq("csv semicolon", U.parseCSV("a;b\n1;2\n"), [["a", "b"], ["1", "2"]]);
eq("csv crlf", U.parseCSV("a,b\r\n1,2\r\n"), [["a", "b"], ["1", "2"]]);
eq("csv bom", U.parseCSV("﻿a,b\n"), [["a", "b"]]);
// ---- names
eq("splitName", U.splitName("C/Wang, Ethan"), { last: "Wang", first: "Ethan" });
eq("cleanName", U.cleanName("c/ Doe *"), "Doe");
const cad = [{ id: 1, last_name: "Smith", first_name: "Ann" }, { id: 2, last_name: "Smith", first_name: "Bob" }, { id: 3, last_name: "Ng", first_name: "Kai" }];
const m1 = U.matchCadet("Ng", cad), m2 = U.matchCadet("Smith", cad), m3 = U.matchCadet("Smith, Bob", cad);
eq("match unique", m1 && (m1.cadet || m1).id, 3);
print("matchCadet shapes:", JSON.stringify(m1), JSON.stringify(m2), JSON.stringify(m3));
// ---- stats
eq("mean", U.mean([1, 2, 3]), 2); eq("median even", U.median([4, 1, 3, 2]), 2.5); eq("ranks ties", U.ranks([10, 20, 20, 30]), [1, 2.5, 2.5, 4]);
eq("spearman perfect", U.spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
eq("normAS", [U.normAS("as 200"), U.normAS("AS250"), U.normAS("300")], ["AS200", "AS250", "AS300"]);
eq("tierFor", [U.tierFor("AS300"), U.tierFor("as400"), U.tierFor("AS250")], ["POC", "POC", "GMC"]);
eq("plural", [U.plural(1, "cadet"), U.plural(2, "cadet"), U.plural(0, "box", "boxes")], ["1 cadet", "2 cadets", "0 boxes"]);
eq("ord", [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(U.ord), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th"]);
eq("fs", [U.fs(3), U.fs(3.14159), U.fs(null), U.fs("7")], ["3", "3.1", "", "7"]);
eq("pct", [U.pct(0.5), U.pct(null), U.pct(1)], ["50%", "n/a", "100%"]);
eq("num", [U.num("12"), U.num(" 3.5 "), U.num(""), U.num("x")], [12, 3.5, null, null]);
// ---- inspections (README: comparative 12 items, blues 22, OCPs 20; 80 appearance + 2 x 10 knowledge)
eq("items", ["comparative", "blues", "ocp"].map((u) => I.itemsOf(u).length), [12, 22, 20]);
const comp = I.itemsOf("comparative");
eq("README example", I.scoreOf("comparative", [comp[0]], 1, 80).score, 83.33);
eq("README example pass", I.scoreOf("comparative", [comp[0]], 1, 80).passed, true);
eq("both wrong fails", I.scoreOf("ocp", [], 2, 80).passed, false);
eq("perfect", I.scoreOf("blues", [], 0, 80).score, 100);
eq("under mark", I.scoreOf("ocp", I.itemsOf("ocp").slice(0, 6), 0, 80).passed, false);
eq("unknown marks ignored", I.scoreOf("ocp", ["Nope: x"], 0, 80).score, 100);
// ---- attendance math (README: attended / (attended + unexcused); excused and pending left out; voluntary not counted)
const evs = [{ id: "e1", kind: "PT", counts: true, event_date: "2026-09-01" }, { id: "e2", kind: "PT", counts: true, event_date: "2026-09-02" }, { id: "e3", kind: "PT", counts: true, event_date: "2026-09-03" }, { id: "e4", kind: "PT", counts: false, event_date: "2026-09-04" }, { id: "e5", kind: "LLAB", counts: true, event_date: "2026-09-05" }];
const att = C.attKey([{ event_id: "e1", cadet_id: "c", status: "present" }, { event_id: "e2", cadet_id: "c", status: "unexcused" }, { event_id: "e3", cadet_id: "c", status: "excused" }, { event_id: "e4", cadet_id: "c", status: "unexcused" }, { event_id: "e5", cadet_id: "c", status: "late" }]);
const st = C.attendanceStats({ id: "c", as_level: "AS100" }, evs, att);
eq("PT pct", st.PT.pct, 0.5); eq("PT unx", st.PT.unx, 1); eq("LLAB pct", st.LLAB.pct, 1);
eq("ladder", [C.ladderAction([{ n: 1, a: "x" }, { n: 3, a: "y" }], 2), C.ladderAction([{ n: 1, a: "x" }], 0)], [{ n: 1, a: "x" }, null]);
// ---- org outline: parse -> tree -> text -> parse keeps the chart
let k = 0; const ids = () => "id" + ++k;
const text = O.SAMPLE + "\n  Hell's Angels: TBD #flight\n  Bravo Flt/CC: C/Maj Doe; C/Capt Roe #gold";
const p1 = O.parseOutline(text, { newId: ids });
const t2 = O.toOutline(orgTree(p1.nodes).flat);
const p2 = O.parseOutline(t2, { newId: ids });
const shape = (p) => { const byId = new Map(p.nodes.map((n) => [n.id, n])); return p.nodes.map((n) => [n.title, n.parent_id ? byId.get(n.parent_id).title : null, n.holders.map((h) => h.label), n.line, n.color, n.flight, n.links.map((l) => byId.get(l).title)]); };
eq("outline roundtrip", shape(p2), shape(p1));
eq("flightIn", [O.flightIn("Alpha Flight/CC"), O.flightIn("Bravo Flt/CC"), O.flightIn("A1/3 Operations"), O.flightIn("Flight Commander")], ["Alpha", "Bravo", null, null]);
// ---- audit fixes
const { times } = await import("./js/views/today.js");
eq("toISODate year only", U.toISODate("2026"), null);
eq("toISODate no year", U.toISODate("Sep 15"), null);
eq("toISODate dd-mon-yy", U.toISODate("15-Sep-26"), "2026-09-15");
eq("toISODate long", [U.toISODate("September 15, 2026"), U.toISODate("Tue Sep 15 2026"), U.toISODate("Tuesday, Sept. 15, 2026")], ["2026-09-15", "2026-09-15", "2026-09-15"]);
eq("toISODate leap", [U.toISODate("2/29/2028"), U.toISODate("2/29/2027"), U.toISODate("2026-02-31"), U.toISODate("13/1/2026")], ["2028-02-29", null, null, null]);
eq("toISODate serial text", [U.toISODate("46280"), U.toISODate(123), U.toISODate(new Date("x"))], ["2026-09-15", null, null]);
eq("toISODate date obj", U.toISODate(new Date(2026, 8, 15)), "2026-09-15");
eq("csv formula", U.toCSV([["=HYPERLINK(1)", "-5", "+1.5", "@x", 5, -3, "-", "a-b", "\tx"]]), "﻿'=HYPERLINK(1),-5,+1.5,'@x,5,-3,'-,a-b,'\tx\n");
eq("csv quote mid field", U.parseCSV('a,5\'10"\nb,c\n'), [["a", `5'10"`], ["b", "c"]]);
eq("csv quoted", U.parseCSV('"a, b","say ""hi"""\n'), [["a, b", 'say "hi"']]);
const ts = "2026-12-10T01:30:00+00:00", local = new Date(ts);
const want = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
eq("localDay", U.localDay(ts), want);
eq("parseDay ts", U.iso(U.parseDay(ts)), want);
eq("fmtDay ts", U.fmtDay(ts), `${local.getDate()} ${U.MON[local.getMonth()]}`);
eq("localDay empty", U.localDay(null), "");
eq("times", [times("6-7pm"), times("7:00-8:30pm"), times("11-1pm"), times("0600-0730"), times("6:00 AM"), times("6am-7"), times("12-1pm"), times("1300-1500"), times("TBD")],
  [{ start: 1080, end: 1140 }, { start: 1140, end: 1230 }, { start: 660, end: 780 }, { start: 360, end: 450 }, { start: 360, end: 420 }, { start: 360, end: 420 }, { start: 720, end: 780 }, { start: 780, end: 900 }, null]);
// ---- org chart: name labels that read back as the same cadet
const sm = [{ id: "a", last_name: "Smith", first_name: "Ann" }, { id: "b", last_name: "Smith", first_name: "Bob" }, { id: "c", last_name: "Smith", first_name: "Alex" }, { id: "d", last_name: "Ng", first_name: "Kai" }, { id: "e", last_name: "Lee", first_name: "" }];
const lab = (s) => { const h = O.parseHolder(s, sm); return [h.cadet_id, h.label]; };
eq("holder unique", lab("C/Capt Ng"), ["d", "C/Capt Ng"]);
eq("holder initial", lab("Smith, Bob"), ["b", "C/Smith, B."]);
eq("holder shared initial", lab("C/Maj Smith, Ann"), ["a", "C/Maj Smith, Ann"]);
eq("holder no first", lab("Lee"), ["e", "C/Lee"]);
eq("holder ambiguous", lab("Smith")[0], null);
eq("holder reads back", ["Smith, Bob", "Smith, Ann", "Smith, Alex", "Ng"].map((s) => O.parseHolder(lab(s)[1], sm).cadet_id), ["b", "a", "c", "d"]);
// ---- org chart: comma titles survive text -> chart -> text
const ct = "Wing: TBD\n  Ops, Plans: TBD\n  A1/3: TBD\n  PFO: TBD\n\nA1/3 <-> PFO, Ops, Plans";
const q1 = O.parseOutline(ct, { newId: ids });
const linksOf = (p) => { const by = new Map(p.nodes.map((n) => [n.id, n.title])); return p.nodes.flatMap((n) => n.links.map((l) => n.title + " -> " + by.get(l))).sort(); };
eq("comma list", [linksOf(q1), q1.problems.map((x) => x.level)], [["A1/3 -> PFO"], ["warn", "warn"]]);
const q2 = O.parseOutline("Wing: TBD\n  Ops, Plans: TBD\n  A1/3: TBD\n  PFO: TBD\n\nA1/3 <-> Ops, Plans\nA1/3 <-> PFO", { newId: ids });
eq("comma title link", linksOf(q2), ["A1/3 -> Ops, Plans", "A1/3 -> PFO"]);
const q3 = O.parseOutline(O.toOutline(orgTree(q2.nodes).flat), { newId: ids });
eq("comma title roundtrip", linksOf(q3), linksOf(q2));
eq("comma title no warnings", q3.problems, []);
// ---- org chart: saving keeps box ids
const oldT = "Wing: TBD\n  Ops: TBD\n    Deputy: TBD\n  Support: TBD\n    Deputy: TBD\n\nOps <-> Support";
const old = O.parseOutline(oldT, { newId: ids }).nodes;
const oid = (title, parent) => old.find((n) => n.title === title && (parent === undefined || old.find((x) => x.id === n.parent_id)?.title === parent)).id;
// Reordered, one box renamed, one added, the Deputy under Support moved first.
const neu = O.parseOutline("Wing: TBD\n  Support: TBD\n    Deputy: TBD\n  Operations: TBD\n    Deputy: TBD\n    Planner: TBD\n\nOperations <-> Support", { newId: ids }).nodes;
const kept = O.keepIds(neu, old), kid = (title, parent) => kept.find((n) => n.title === title && (parent === undefined || kept.find((x) => x.id === n.parent_id)?.title === parent));
eq("keep root", kid("Wing").id, oid("Wing"));
eq("keep same parent", kid("Deputy", "Support").id, oid("Deputy", "Support"));
eq("keep under renamed parent", kid("Deputy", "Operations").id, oid("Deputy", "Ops"));
eq("new box new id", old.some((n) => n.id === kid("Planner").id), false);
eq("renamed box new id", old.some((n) => n.id === kid("Operations").id), false);
eq("parents follow", kid("Deputy", "Support").parent_id, oid("Support"));
eq("links follow", kid("Operations").links, [oid("Support")]);
eq("ids unique", new Set(kept.map((n) => n.id)).size, kept.length);
eq("keep empty old", O.keepIds(neu, []).map((n) => n.id), neu.map((n) => n.id));
// ---- OPORD events: date order, types, PMT, references, weather
const P = await import("./js/lib/portal.js");
eq("startMin", ["0530 - 0650", "1500-1600", "6:30 PM", "6:30-8 PM", "11-1 PM", "12-1 PM", "10:30-11:30 AM", "6pm", "TBD", "", null].map(P.startMin),
  [330, 900, 1110, 1110, 660, 720, 630, 1080, 1e4, 1e4, 1e4]);
const evx = [{ n: "c", event_date: "2026-11-05", time_text: "0530" }, { n: "e", event_date: null, time_text: "0600" }, { n: "b", event_date: "2026-11-04", time_text: "6-8 PM" }, { n: "a", event_date: "2026-11-04", time_text: "0600" }, { n: "d", event_date: "2026-11-05", time_text: "" }];
eq("byWhen", [...evx].sort(P.byWhen).map((e) => e.n).join(""), "abcde");
eq("typeOf", [{ kind: "Other", name: "Extra Drill" }, { kind: "Other", name: "Social" }, { kind: "Extra Drill", name: "Drill" }, { kind: "PT", name: "PT 9.1" }].map(P.typeOf), ["Extra Drill", "Other", "Extra Drill", "PT"]);
eq("pmtOf", [{ mandatory: true, details: { nonpmt: "1" } }, { mandatory: false }, { mandatory: false, details: { nonpmt: "1" } }].map(P.pmtOf), ["m", "v", "n"]);
eq("refsOf", P.refsOf("AFROTCI 36-2011 | https://example.com/a\nCONOP https://example.com/b\n\n  Just a title  "), [{ title: "AFROTCI 36-2011", url: "https://example.com/a" }, { title: "CONOP", url: "https://example.com/b" }, { title: "Just a title", url: "" }]);
eq("refLink", [P.refLink({ title: "A", url: "https://example.com" }), P.refLink({ title: "B", url: "javascript:alert(1)" }), P.refLink({ title: "", url: "https://example.com/x" })],
  ['<a href="https://example.com" target="_blank" rel="noopener">A</a>', "B", '<a href="https://example.com/x" target="_blank" rel="noopener">https://example.com/x</a>']);
eq("wxVal", [P.wxVal("hi", "68"), P.wxVal("lo", "45°"), P.wxVal("precip", "0.05"), P.wxVal("wind", "11-15"), P.wxVal("wind", "NW 10"), P.wxVal("wx", "Sunny"), P.wxVal("hi", "")], ["68°", "45°", "0.05 in", "11-15 mph", "NW 10", "Sunny", ""]);
const ox = P.opExtras({ address: "1 Main St", details: { sob_gmc: "Blues", sob_poc: "OCPs", wx: "Sunny", hi: "68" } });
eq("opExtras labels", ox.map(([l]) => l), ["Address", "SOB", "Weather"]);
eq("opExtras values", ox.slice(1), [["SOB", "GMC Blues; POC OCPs"], ["Weather", "Sunny · High 68°"]]);
// ---- a flight's own attendance: the ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL for the week
{
  const D = await import("./js/lib/data.js"), Du = await import("./js/lib/duties.js");
  const td = U.today(), ws = U.weekStart(td), sun = U.addDays(ws, 6);
  D.S.me = { id: "me", role: "gmc", active: true, cadet_id: "c1", detachment_id: 1 };
  D.S.t = {
    duty: [{ detachment_id: 1, flight: "Bravo", week_start: ws, positions: ["ACCO"] }],
    duty_roster: [
      { id: "c1", detachment_id: 1, last_name: "A", flight: "Bravo", as_level: "AS100", status: "active" },
      { id: "c2", detachment_id: 1, last_name: "B", flight: "Bravo", as_level: "AS200", status: "active" },
      { id: "c3", detachment_id: 1, last_name: "C", flight: "Bravo", as_level: "AS100", status: "inactive" }],
    events: [
      { id: "e1", detachment_id: 1, name: "PT", kind: "PT", event_date: td, required_levels: [] },
      { id: "e2", detachment_id: 1, name: "Sun", kind: "PT", event_date: sun, required_levels: ["AS200"] },
      { id: "e3", detachment_id: 1, name: "Next", kind: "PT", event_date: U.addDays(ws, 7), required_levels: [] },
      { id: "e4", detachment_id: 1, name: "Before", kind: "PT", event_date: U.addDays(ws, -1), required_levels: [] },
      { id: "e5", detachment_id: 2, name: "Elsewhere", kind: "PT", event_date: td, required_levels: [] }],
    attendance: [{ event_id: "e1", cadet_id: "c1", status: "present" }],
  };
  eq("onDuty gmc", D.onDuty(), true);
  eq("dutyEvents: this week, this detachment", Du.dutyEvents().map((e) => e.id), ["e1", "e2"]);
  eq("dutyCadets: the flight", Du.dutyCadets(D.S.t.events[0]).map((c) => c.id), ["c1", "c2", "c3"]);
  eq("dutyCadets: by AS level", Du.dutyCadets(D.S.t.events[1]).map((c) => c.id), ["c2"]);
  eq("dutyName", Du.dutyName(), "Bravo Flight");
  eq("dutyNameOf", [Du.dutyNameOf(D.S.t.events[0]), Du.dutyNameOf(D.S.t.events[2])], ["Bravo Flight", ""]);
  const due = Du.myDuties();
  eq("flight to-do: up to today", due.map((x) => x.text), td === sun ? ["Take attendance for PT", "Take attendance for Sun"] : ["Take attendance for PT"]);
  eq("flight to-do: active cadets left", /1 of 2 not marked/.test(due[0].html), true);
  D.S.t.attendance.push({ event_id: "e1", cadet_id: "c2", status: "late" });
  eq("flight to-do: done once marked", Du.myDuties().some((x) => x.href.endsWith("/e1")), false);
  D.S.t.duty.push({ detachment_id: 1, flight: "Alpha Flight", week_start: ws, positions: ["Flt/PTL"] });
  eq("dutyName: two flights", Du.dutyName(), "Your flights");
  eq("dutyNameOf: two flights", Du.dutyNameOf(D.S.t.events[0]), "Bravo Flight, Alpha Flight");
  D.S.me.role = "poc";
  eq("onDuty: staff take everyone's", D.onDuty(), false);
  D.S.me.role = "gmc"; D.S.t.duty = [];
  eq("onDuty: no position", D.onDuty(), false);
  eq("flight to-do: none", Du.myDuties(), []);
}
print(`${pass} passed, ${fail} failed`);
