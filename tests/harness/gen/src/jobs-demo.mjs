// The Jobs demo for the made-up demo cadets: an org chart, and taskings and RFFs in every state.
// Returns one plpgsql block (do $jobs$ ... $jobs$;) used by the swap script and 4-jobs-update-and-demo.sql.
// People are looked up by name and dates follow the loaded demo's own week (LLAB 14 is its Wednesday),
// so it also works on a demo that was loaded in an earlier week.
//
// What each test account sees:
//   your POC account (C/Quinlan: Alpha Flight/CC and A34 PFO)  greenlight T2, accept the Holiday Social RFF,
//                                                               doing T1 (the CONOP) and T10
//   your GMC account (C/Calloway: DLOGO)                        accept T6 and the Holiday Social RFF, doing T5 (late)
//   your admin account                                          greenlight T9 as cadre
export function jobsDemo({ cadets, flights, parseOutline, unitLine, uid }) {
  const L = (v) => (v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
  const raw = (s) => ({ $sql: s });
  // A JS value as a SQL expression that builds the same jsonb; {$sql} values go in as they are.
  const J = (v) => {
    if (v === null || v === undefined) return "null";
    if (typeof v === "object" && "$sql" in v) return v.$sql;
    if (Array.isArray(v)) return v.length ? `jsonb_build_array(${v.map(J).join(", ")})` : `'[]'::jsonb`;
    if (typeof v === "object") {
      const e = Object.entries(v).filter(([, x]) => x !== undefined);
      return e.length ? `jsonb_build_object(${e.map(([k, x]) => `${L(k)}, ${J(x)}`).join(", ")})` : `'{}'::jsonb`;
    }
    return typeof v === "string" ? `${L(v)}::text` : String(v);
  };

  const OUTLINE = `CW/CC: C/Col Whitaker
  GMC Advisor: C/Maj Valdez #opcon
  CW/CD: C/Lt Col Winslow
    A1/3 Operations: C/Lt Col Yates
      A1/3 Deputy: C/Maj Underwood
      A33 Current Ops: C/Maj Sheridan; C/Capt Tran
      A35 Future Ops: C/Maj Zamora
      A31 AO: C/Fontaine
      Alpha Flight/CC: C/Maj Quinlan
      Bravo Flight/CC: C/Capt Ramsey
      Charlie Flight/CC: C/Capt Rocha
      Delta Flight/CC: C/Capt Sato
      A34 PFO: C/Maj Quinlan
        A34 DPFO: C/Garrison
    A4/7 Support: C/Lt Col Archer
      PAO: C/Capt Vance
        DPAO: C/Ibarra
      MWRO: C/Guerrero
      LOGO: C/Jensen
        DLOGO: C/Calloway
      FO: C/Kessler
    A5/8 Plans and Programs: C/Lt Col Beckett
      A5/2: C/Maj Dunbar
        A23: C/Lawson; C/Lindqvist
      A53 Ops and Plans: C/Maj Ferris; C/Marlowe
        A53 Deputy: C/Pemberton; C/4C
    CW/OGV Standards: C/Maj Grant`;
  const TITLE = "Cadet Wing · Fall 2026";

  const active = cadets.filter((c) => c.status === "active");
  const { nodes, problems } = parseOutline(OUTLINE, { cadets: active, flights, newId: uid });
  const bad = problems.filter((p) => p.level !== "info");
  if (bad.length) throw new Error("Demo org chart: " + JSON.stringify(bad));
  const byLn = new Map(cadets.map((c) => [c.last_name, c])), lnOf = new Map(cadets.map((c) => [c.id, c.last_name]));
  const label = new Map();
  nodes.forEach((n) => n.holders.forEach((h) => { const ln = h.cadet_id && lnOf.get(h.cadet_id); if (ln && !label.has(ln)) label.set(ln, h.label); }));
  const lab = (ln) => { if (!label.has(ln)) throw new Error("Not on the demo chart: " + ln); return label.get(ln); };

  // Lookups, filled in by name when the block runs.
  const CID = (ln) => (lab(ln), raw(`(select cid::text from demo_jc where k = ${L(ln)})`));
  const PID = (ln) => (ln === "admin" ? "adm" : (lab(ln), `(select pid from demo_jc where k = ${L(ln)})`));
  const WHO = (ln) => (ln === "admin" ? "adm_name" : (lab(ln), `(select who from demo_jc where k = ${L(ln)})`));
  const d = (n) => (n < 0 ? `(base - ${-n})` : `(base + ${n})`);
  const DAY = (n) => raw(`to_char(${d(n)}, 'YYYY-MM-DD')`);
  const AT = ([n, hm]) => `((${d(n)} + time '${hm}') at time zone 'America/New_York')`;

  const node = (title) => { const n = nodes.find((x) => x.title === title); if (!n) throw new Error("No box: " + title); return n; };
  const step = (title, extra) => ({ label: title, people: node(title).holders.filter((h) => h.cadet_id).map((h) => ({ cadet_id: CID(lnOf.get(h.cadet_id)), label: h.label })), ...extra });
  const due = (n) => (n == null ? {} : { due: DAY(n) });
  const pending = (title, dueN) => step(title, { ...due(dueN), state: "pending" });
  const greenlit = (title, at, by, note, dueN) => step(title, { ...due(dueN), state: "approved", at: raw(AT(at)), by: raw(WHO(by)), ...(note ? { note } : {}) });
  const sentBack = (title, at, by, note, dueN) => step(title, { ...due(dueN), state: "returned", at: raw(AT(at)), by: raw(WHO(by)), note });
  const cadreStep = (dueN) => ({ label: "Cadre", name: raw("adm_name"), profile_id: raw("adm::text"), people: [], ...due(dueN), state: "pending" });
  const person = (ln, o = {}) => ({ cadet_id: CID(ln), label: lab(ln), ...(o.acc ? { accepted_at: raw(AT(o.acc)) } : {}), ...(o.dec ? { declined_at: raw(AT(o.dec)) } : {}), ...(o.sig ? { sig: o.sig } : {}) });

  // RFFs: the same fingerprint the site makes (js/lib/jobs.js sig, js/lib/rff.js rffLinesFor), so editing a
  // demo RFF keeps the acceptances of the people whose part didn't change. Event times are plain text.
  const sig = (obj) => { const s = JSON.stringify(obj); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const linesFor = (events, ln) => events.flatMap((e) => e.rows.filter((r) => r.who.includes(ln)).map((r) => ({ event: (e.name || "Event") + (e.time ? ` · ${e.time}` : ""), task: r.task || "", dur: r.dur || "" })));
  const sigBlock = (ln, title) => { const c = byLn.get(ln), rank = (lab(ln).match(/^C\/((?:Lt Col|Col|Maj|Capt))\b/) || [])[1]; return [`${c.first_name} ${c.last_name}`.toUpperCase() + (rank ? `, C/${rank}` : "") + ", AFROTC", title, unitLine].join("\n"); };
  const rff = ({ ws, week, term, opord, mission, events, author, as }, acc = {}) => {
    const order = [];
    events.forEach((e) => e.rows.forEach((r) => r.who.forEach((ln) => { if (!order.includes(ln)) order.push(ln); })));
    return {
      doc: { ws: DAY(ws), week, term, opord, mission, events: events.map((e) => ({ name: e.name, time: e.time, rows: e.rows.map((r) => ({ people: r.who.map((ln) => ({ cadet_id: CID(ln), label: lab(ln) })), task: r.task, dur: r.dur })) })), sig: sigBlock(author, as) },
      assignees: order.map((ln) => person(ln, { acc: acc[ln], sig: sig(linesFor(events, ln)) })),
    };
  };

  const tk = [];
  const add = (t) => tk.push({ id: uid(), kind: "task", details: null, link: null, due: null, step: 0, route: [], rff: null, closed: null, ...t });

  // ---------- taskings ----------
  add({ title: "FTX PT plan CONOP", from: ["Yates", "A1/3 Operations"], status: "in_progress", due: 3,
    details: "Write the CONOP for PT at the spring FTX: the schedule, workouts by flight, the safety plan and what you need from A4/7. Start from the CONOP template and put the link to your doc here when you submit.",
    assignees: [person("Quinlan", { acc: [-4, "10:30"] })],
    route: [pending("A34 PFO", 4), pending("A1/3 Operations", 6), pending("CW/CD", 8), pending("CW/CC", 10)],
    log: [["created", [-6, "09:00"], "Yates"], ["accepted", [-4, "10:30"], "Quinlan"], ["note", [-3, "16:05"], "Yates", "Talk to C/Archer about the field gear list before you build the schedule."]] });
  add({ title: "PT safety brief for the FTX", from: ["Quinlan", "A34 PFO"], status: "in_review", due: 0, link: "https://drive.example.com/ftx-pt-safety-brief",
    details: "Build the safety brief for FTX PT: hydration, cold-weather injuries, the injury plan and who carries the med kit. Ten slides at most.",
    assignees: [person("Garrison", { acc: [-5, "12:15"] })],
    route: [pending("A34 PFO", 2), pending("A1/3 Operations", 4)],
    log: [["created", [-6, "13:00"], "Quinlan"], ["accepted", [-5, "12:15"], "Garrison"], ["submitted", [-1, "20:40"], "Garrison", "The draft is in the doc. I left the med kit question for you."]] });
  add({ title: "Spring LLAB 1 CONOP", from: ["Yates", "A1/3 Operations"], status: "in_review", step: 1, due: -2, link: "https://drive.example.com/spring-llab-1-conop",
    details: "The orientation LLAB for new cadets: welcome brief, flight assignments, drill basics and a tour of the det. Plan for 25 AS100s.",
    assignees: [person("Zamora", { acc: [-8, "11:00"] })],
    route: [greenlit("A1/3 Operations", [-1, "09:30"], "Yates", "Good. Tighten the timeline for drill basics."), pending("CW/CD", 2)],
    log: [["created", [-9, "10:00"], "Yates"], ["accepted", [-8, "11:00"], "Zamora"], ["submitted", [-3, "21:15"], "Zamora"], ["approved", [-1, "09:30"], "Yates", "Good. Tighten the timeline for drill basics.", "A1/3 Operations"]] });
  add({ title: "Holiday Social budget", from: ["Archer", "A4/7 Support"], status: "returned", due: 2, link: "https://drive.example.com/holiday-social-budget",
    details: "Budget for the Holiday Social: food, drinks, decorations and the venue deposit. Split what the det pays from what cadets chip in.",
    assignees: [person("Kessler", { acc: [-6, "14:00"] })],
    route: [sentBack("A4/7 Support", [-1, "08:45"], "Archer", "Add the vendor quotes and a line for decorations."), pending("CW/CD")],
    log: [["created", [-7, "09:30"], "Archer"], ["accepted", [-6, "14:00"], "Kessler"], ["submitted", [-2, "19:00"], "Kessler"], ["returned", [-1, "08:45"], "Archer", "Add the vendor quotes and a line for decorations.", "A4/7 Support"]] });
  add({ title: "Uniform and equipment inventory", from: ["Archer", "A4/7 Support"], status: "in_progress", due: -3, link: "https://drive.example.com/supply-inventory",
    details: "Count every uniform item and piece of PT gear in the supply closet and update the inventory sheet, so A4/7 can place the spring order.",
    assignees: [person("Jensen", { acc: [-10, "18:00"] }), person("Calloway", { acc: [-9, "12:00"] })],
    route: [pending("A4/7 Support")],
    log: [["created", [-11, "10:00"], "Archer"], ["accepted", [-10, "18:00"], "Jensen"], ["accepted", [-9, "12:00"], "Calloway"], ["note", [-2, "17:30"], "Jensen", "About two-thirds done. We need the closet key back from cadre to finish."], ["note", [-1, "09:00"], "Archer", "The key is at the cadre office front desk."]] });
  add({ title: "Guidon and flag count", from: ["Archer", "A4/7 Support"], status: "assigned", due: 5,
    details: "Check every guidon, flag and streamer before the spring change of command. List anything torn or missing.",
    assignees: [person("Calloway")],
    route: [pending("LOGO"), pending("A4/7 Support")],
    log: [["created", [-1, "16:00"], "Archer"]] });
  add({ title: "Spring recruiting social media plan", from: ["Archer", "A4/7 Support"], status: "assigned", due: 7,
    details: "Plan four weeks of posts for spring recruiting: what we post, when, and who takes the photos. Include the spring open house.",
    assignees: [person("Vance"), person("Ibarra")],
    route: [pending("A4/7 Support"), pending("CW/CD")],
    log: [["created", [0, "09:10"], "Archer"]] });
  add({ title: "Wing standards brief for LLAB 1", from: ["Winslow", "CW/CD"], status: "approved", due: -4, link: "https://drive.example.com/standards-brief", closed: [-2, "11:00"],
    details: "A ten-minute brief on uniform and grooming standards for the first spring LLAB.",
    assignees: [person("Grant", { acc: [-12, "10:00"] })],
    route: [greenlit("CW/CD", [-2, "11:00"], "Winslow", "Approved. Add a slide on the new hair standards.")],
    log: [["created", [-13, "09:00"], "Winslow"], ["accepted", [-12, "10:00"], "Grant"], ["submitted", [-4, "18:30"], "Grant"], ["approved", [-2, "11:00"], "Winslow", "Approved. Add a slide on the new hair standards.", "CW/CD"]] });
  add({ title: "Spring semester calendar", from: ["Beckett", "A5/8 Plans and Programs"], status: "in_review", step: 2, due: -5, link: "https://drive.example.com/spring-calendar",
    details: "Every PT, LLAB and wing event for the spring, with the OPORD numbers. Check it against the school calendars for breaks.",
    assignees: [person("Ferris", { acc: [-14, "10:00"] }), person("Marlowe", { acc: [-14, "15:00"] })],
    route: [greenlit("A5/8 Plans and Programs", [-3, "10:00"], "Beckett"), greenlit("CW/CC", [-2, "14:00"], "Whitaker", "Looks right. Cadre has the final say on the break weeks."), cadreStep(3)],
    log: [["created", [-15, "09:00"], "Beckett"], ["accepted", [-14, "10:00"], "Ferris"], ["accepted", [-14, "15:00"], "Marlowe"], ["submitted", [-5, "22:00"], "Ferris", "C/Marlowe checked it against every school's calendar."], ["approved", [-3, "10:00"], "Beckett", null, "A5/8 Plans and Programs"], ["approved", [-2, "14:00"], "Whitaker", "Looks right. Cadre has the final say on the break weeks.", "CW/CC"]] });
  add({ title: "Flight competition score sheets", from: ["Yates", "A1/3 Operations"], status: "in_progress", due: 1,
    details: "Each flight commander fills in the drill score sheet for their flight at the Final LLAB and submits it before leaving the gym.",
    assignees: [person("Quinlan", { acc: [-3, "08:20"] }), person("Ramsey", { acc: [-3, "09:05"] }), person("Rocha", { acc: [-3, "12:40"] }), person("Sato", { acc: [-2, "07:50"] })],
    log: [["created", [-4, "08:00"], "Yates"], ["accepted", [-3, "08:20"], "Quinlan"], ["accepted", [-3, "09:05"], "Ramsey"], ["accepted", [-3, "12:40"], "Rocha"], ["accepted", [-2, "07:50"], "Sato"]] });
  add({ title: "Dining Out venue options", from: ["Beckett", "A5/8 Plans and Programs"], status: "cancelled", due: 4, closed: [-3, "15:00"],
    details: "Three venue options for the spring Dining Out, with prices and capacity.",
    assignees: [person("Dunbar", { acc: [-10, "09:00"] })],
    route: [pending("A5/8 Plans and Programs")],
    log: [["created", [-11, "12:00"], "Beckett"], ["accepted", [-10, "09:00"], "Dunbar"], ["cancelled", [-3, "15:00"], "Beckett", "Cadre booked the venue, so this isn't needed."]] });
  add({ title: "Finals week morale event", from: ["Archer", "A4/7 Support"], status: "declined", due: 3,
    details: "Something low-key for finals week: coffee and donuts at the det, or a study night.",
    assignees: [person("Guerrero", { dec: [-1, "13:00"] })],
    route: [pending("A4/7 Support")],
    log: [["created", [-2, "11:00"], "Archer"], ["declined", [-1, "13:00"], "Guerrero", "I'm away that weekend. C/Ibarra said they could take it."]] });

  // ---------- RFFs ----------
  const r13 = rff({ ws: -8, week: 13, term: "F2026", opord: 13, author: "Yates", as: "A1/3 Operations",
    mission: "Det 355 runs PT 13.1 and the Commander's Dress Inspection. The staff below run each event.",
    events: [
      { name: "PT 13.1", time: "Tue · 0600-0700", rows: [{ who: ["Quinlan"], task: "PT lead: team circuit", dur: "0545-0715" }, { who: ["Ramsey", "Rocha"], task: "Safety and water", dur: "0545-0715" }, { who: ["Garrison"], task: "Set up the equipment", dur: "0530-0600" }] },
      { name: "CDI", time: "Fri · 1500-1700", rows: [{ who: ["Grant"], task: "Lead inspector", dur: "1430-1700" }, { who: ["Sheridan", "Tran"], task: "Inspectors", dur: "1430-1700" }, { who: ["Fontaine"], task: "Sign-in table", dur: "1430-1530" }] },
    ] }, { Quinlan: [-13, "09:00"], Ramsey: [-13, "09:40"], Rocha: [-13, "11:15"], Garrison: [-13, "17:30"], Grant: [-12, "08:10"], Sheridan: [-12, "10:00"], Tran: [-12, "12:30"], Fontaine: [-11, "19:45"] });
  add({ kind: "rff", title: "RFF for Week 13", from: ["Yates", "A1/3 Operations"], status: "approved", due: -11, closed: [-10, "10:00"], rff: r13.doc, assignees: r13.assignees,
    route: [greenlit("CW/CC", [-10, "10:00"], "Whitaker")],
    log: [["created", [-14, "20:00"], "Yates"], ["sent", [-13, "08:00"], "Yates"], ...Object.entries({ Quinlan: [-13, "09:00"], Ramsey: [-13, "09:40"], Rocha: [-13, "11:15"], Garrison: [-13, "17:30"], Grant: [-12, "08:10"], Sheridan: [-12, "10:00"], Tran: [-12, "12:30"], Fontaine: [-11, "19:45"] }).map(([ln, at]) => ["accepted", at, ln]), ["approved", [-10, "10:00"], "Whitaker", null, "CW/CC"]] });

  const acc14 = { Quinlan: [-7, "08:30"], Sato: [-7, "09:15"], Garrison: [-7, "12:00"], Zamora: [-7, "13:20"], Grant: [-7, "15:00"], Sheridan: [-6, "08:00"], Fontaine: [-6, "10:30"], Vance: [-6, "14:10"], Ibarra: [-6, "18:00"], Ramsey: [-5, "09:00"] };
  const r14 = rff({ ws: -1, week: 14, term: "F2026", opord: 14, author: "Yates", as: "A1/3 Operations",
    mission: "Det 355 runs PT 14.1, the Final LLAB flight drill competition and PT 14.2. The staff below run each event.",
    events: [
      { name: "PT 14.1", time: "Tue · 0600-0700", rows: [{ who: ["Quinlan"], task: "PT lead: mile time trial", dur: "0545-0715" }, { who: ["Sato"], task: "Timer and scores", dur: "0545-0715" }, { who: ["Garrison"], task: "Set up the equipment", dur: "0530-0600" }] },
      { name: "LLAB 14 - Final LLAB", time: "Wed · 1600-1800", rows: [{ who: ["Zamora"], task: "LLAB lead: run the drill competition", dur: "1500-1830" }, { who: ["Grant", "Sheridan"], task: "Drill judges", dur: "1545-1800" }, { who: ["Fontaine"], task: "AO: sign-in and accountability", dur: "1530-1800" }, { who: ["Vance", "Ibarra"], task: "Photos for social media", dur: "1600-1800" }] },
      { name: "PT 14.2", time: "Fri · 0600-0700", rows: [{ who: ["Ramsey"], task: "PT lead: core and stretch", dur: "0545-0715" }, { who: ["Garrison"], task: "Set up the equipment", dur: "0530-0600" }] },
    ] }, acc14);
  add({ kind: "rff", title: "RFF for Week 14", from: ["Yates", "A1/3 Operations"], status: "approved", due: -5, closed: [-4, "09:00"], rff: r14.doc, assignees: r14.assignees,
    route: [greenlit("CW/CC", [-4, "09:00"], "Whitaker", "Good to go.")],
    log: [["created", [-8, "19:00"], "Yates"], ["sent", [-7, "08:00"], "Yates"], ...Object.entries(acc14).map(([ln, at]) => ["accepted", at, ln]), ["approved", [-4, "09:00"], "Whitaker", "Good to go.", "CW/CC"]] });

  const accSoc = { Guerrero: [-1, "18:00"], Kessler: [-1, "19:30"], Ibarra: [-1, "20:00"], Lawson: [-1, "21:00"], Jensen: [0, "08:30"] };
  const soc = rff({ ws: -1, week: 14, term: "F2026", opord: 14, author: "Archer", as: "A4/7 Support",
    mission: "A4/7 runs the Holiday Social at the student center. The staff below set up, run and clean up.",
    events: [{ name: "Holiday Social", time: "Sat · 1900", rows: [{ who: ["Guerrero", "Calloway"], task: "Setup and decorations", dur: "1700-1900" }, { who: ["Kessler"], task: "Food, drinks and the budget", dur: "1800-2100" }, { who: ["Ibarra"], task: "Photos", dur: "1900-2100" }, { who: ["Quinlan"], task: "MC and toasts", dur: "1930-2000" }, { who: ["Jensen", "Lawson"], task: "Cleanup", dur: "2100-2200" }] }],
  }, accSoc);
  add({ kind: "rff", title: "Holiday Social RFF", from: ["Archer", "A4/7 Support"], status: "assigned", due: 2, rff: soc.doc, assignees: soc.assignees,
    route: [pending("CW/CD"), pending("CW/CC")],
    log: [["created", [-2, "15:00"], "Archer"], ["sent", [-1, "17:00"], "Archer"], ...Object.entries(accSoc).map(([ln, at]) => ["accepted", at, ln])] });

  const s1 = rff({ ws: 34, week: 1, term: "S2027", opord: null, author: "Yates", as: "A1/3 Operations",
    mission: "Det 355 starts the spring with PT 1.1 and the orientation LLAB.",
    events: [
      { name: "PT 1.1", time: "Tue · 0600-0700", rows: [{ who: ["Quinlan"], task: "PT lead", dur: "0545-0715" }] },
      { name: "LLAB 1", time: "Wed · 1600-1800", rows: [{ who: ["Zamora"], task: "LLAB lead: orientation", dur: "1500-1830" }, { who: ["Fontaine"], task: "AO: sign-in", dur: "1530-1800" }] },
    ] });
  add({ kind: "rff", title: "RFF for Spring Week 1", from: ["Yates", "A1/3 Operations"], status: "draft", due: 30, rff: s1.doc, assignees: s1.assignees,
    route: [pending("CW/CC")],
    log: [["created", [0, "07:45"], "Yates"]] });

  // ---------- SQL ----------
  const names = [...label.keys()];
  const sql = `do $jobs$
declare
  det int;
  base date;   -- the Tuesday of the demo's "this week"
  adm uuid;
  adm_name text;
begin
  if to_regclass('backup_real.cadets') is null or not exists (select 1 from auth.users where raw_app_meta_data ->> 'tigerhq_demo' = 'true') then
    raise notice 'The demo data is not loaded, so no demo org chart or taskings were added.';
    return;
  end if;
  select c.detachment_id into det from public.cadets c where c.last_name = ${L("Whitaker")} and c.first_name = ${L(byLn.get("Whitaker").first_name)} limit 1;
  if det is null then
    raise notice 'The demo cadets are not here, so no demo org chart or taskings were added.';
    return;
  end if;
  base := coalesce((select e.event_date from public.events e where e.detachment_id = det and e.name = 'LLAB 14' order by e.event_date desc limit 1) - 1,
                   date '2026-12-08' + (date_trunc('week', now() at time zone 'America/New_York')::date - date '2026-12-07'));
  select p.id, p.display_name into adm, adm_name from public.profiles p where p.role = 'admin' order by p.created_at limit 1;
  adm_name := coalesce(adm_name, 'Cadre');
  perform set_config('app.tasking_rpc', 'on', true); -- load the workflow as it stands, not as a new tasking

  create temp table demo_jc (k text primary key, cid uuid, pid uuid, who text) on commit drop;
  insert into demo_jc (k, cid, pid, who)
  select v.k, c.id, p.id, coalesce(p.display_name, 'C/' || v.k)
  from (values ${names.map((ln) => `(${L(ln)}, ${L(byLn.get(ln).first_name)})`).join(", ")}) v(k, fn)
  left join public.cadets c on c.detachment_id = det and c.last_name = v.k and c.first_name = v.fn
  left join lateral (select x.id, x.display_name from public.profiles x where x.cadet_id = c.id order by x.created_at limit 1) p on true;

  delete from public.taskings where detachment_id = det;
  delete from public.org_positions where detachment_id = det;

  -- The org chart (${nodes.length} boxes)
  insert into public.org_positions (id, detachment_id, parent_id, sort, title, holders, line, color, flight) values
${nodes.map((n) => `    (${L(n.id)}, det, ${L(n.parent_id)}, ${n.sort}, ${L(n.title)}, ${J(n.holders.map((h) => ({ cadet_id: h.cadet_id ? CID(lnOf.get(h.cadet_id)) : null, label: h.label })))}, ${L(n.line)}, ${L(n.color)}, ${L(n.flight)})`).join(",\n")};
  insert into public.det_settings (detachment_id, data) values (det, jsonb_build_object('org_title', ${L(TITLE)}::text))
  on conflict (detachment_id) do update set data = public.det_settings.data || excluded.data;

  -- Taskings and RFFs (${tk.length})
${tk.map((t) => {
  const last = t.log[t.log.length - 1][1];
  return `  insert into public.taskings (id, detachment_id, kind, title, details, link, due, status, step, assignees, route, rff, from_profile, from_cadet, from_name, from_title, created_at, updated_at, closed_at)
  values (${L(t.id)}, det, ${L(t.kind)}, ${L(t.title)}, ${L(t.details)}, ${L(t.link)}, ${t.due == null ? "null" : d(t.due)}, ${L(t.status)}, ${t.step},
    ${J(t.assignees)},
    ${J(t.route)},
    ${t.rff ? J(t.rff) : "null"},
    ${PID(t.from[0])}, (select cid from demo_jc where k = ${L(t.from[0])}), ${L(lab(t.from[0]))}, ${L(t.from[1])}, ${AT(t.log[0][1])}, ${AT(last)}, ${t.closed ? AT(t.closed) : "null"});
  insert into public.tasking_log (tasking_id, at, profile_id, who, action, step_label, note) values
${t.log.map(([action, at, ln, note, stepLabel]) => `    (${L(t.id)}, ${AT(at)}, ${PID(ln)}, ${WHO(ln)}, ${L(action)}, ${L(stepLabel || null)}, ${L(note || null)})`).join(",\n")};`;
}).join("\n")}

  perform set_config('app.tasking_rpc', 'off', true);
end $jobs$;`;
  return { sql, boxes: nodes.length, taskings: tk.length, logLines: tk.reduce((a, t) => a + t.log.length, 0), outline: OUTLINE };
}
