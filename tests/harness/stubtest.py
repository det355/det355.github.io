#!/usr/bin/env python3
"""Check the database stub in site/harness.js answers the way supabase-js + PostgREST would, for the calls the
app makes (Form 2 included). Prints one line per check and "stub: N checks, M failed". Usage: stubtest.py"""
import json
from cdp import Chrome, Page

JS = r"""(async () => {
  const { sb } = await import('./js/lib/data.js');
  const out = [], ok = (name, cond, got) => out.push([name, !!cond, cond ? '' : JSON.stringify(got).slice(0, 300)]);
  const db = window.__db;
  // reads: select * with order and range paging, count, columns, in, maybeSingle
  const n = db.attendance.length;
  const p0 = await sb.from('attendance').select('*', { count: 'exact' }).order('event_id', { ascending: true }).order('cadet_id', { ascending: true }).range(0, 999);
  const p1 = await sb.from('attendance').select('*').order('event_id', { ascending: true }).order('cadet_id', { ascending: true }).range(1000, 1999);
  ok('select * pages of 1000 with count', p0.count === n && p0.data.length === 1000 && p1.data.length === n - 1000, [p0.count, p0.data.length, p1.data.length, n]);
  const all = [...p0.data, ...p1.data], sorted = all.every((r, i) => !i || all[i - 1].event_id < r.event_id || (all[i - 1].event_id === r.event_id && all[i - 1].cadet_id <= r.cadet_id));
  ok('order by two columns', sorted, all.slice(0, 2));
  const cols = await sb.from('det_settings').select('data').eq('detachment_id', 1).maybeSingle();
  ok('select columns + maybeSingle', cols.data && Object.keys(cols.data).join() === 'data', cols);
  const none = await sb.from('profiles').select('*').eq('id', 'nobody').maybeSingle();
  ok('maybeSingle with no row', none.data === null && !none.error, none);
  const ids = db.cadets.slice(0, 3).map((c) => c.id);
  const inq = await sb.from('cadets').select('id').in('id', ids);
  ok('in()', inq.data.length === 3, inq);
  const many = await sb.from('cadets').select('*').maybeSingle();
  ok('maybeSingle with many rows is PGRST116', many.error && many.error.code === 'PGRST116', many);
  // unknown table: the optional-table path
  const miss = await sb.from('no_such_table').select('*');
  ok('unknown table is PGRST205', miss.error && miss.error.code === 'PGRST205' && /'public\.no_such_table'/.test(miss.error.message) && miss.data === null, miss);
  // insert(...).select().single()
  const ev = db.events.find((e) => e.name === 'LLAB 14');
  const PA = { instructor_label: 'C/Capt Rocha, Ari', class_flight: 'AS100 / Alpha', service: 'USAF', class_level: 'BC', situation: 'Reaction course.' };
  const ins = await sb.from('form2s').insert({ ...PA, cadet_id: db.cadets[1].id, event_id: ev.id, assessor_label: 'C/Maj Test, Pat', marks: { C1: 1, L1: 1, M4: -1, W3: 1 }, comments: { M4: 'Missed the count twice.' }, loc: { live: 'P', lift: 'P', elevate: 'P' } }).select().single();
  ok('insert().select().single() returns the new row', ins.data && ins.data.id && ins.data.event_label === 'LLAB 14' && ins.data.assess_date === ev.event_date, ins);
  ok('form2 trigger: required from the plan, score by area', ins.data && ins.data.required.join() === 'C1,L1,M4' && ins.data.score === 2, ins.data);
  const bad = await sb.from('form2s').insert({ cadet_id: db.cadets[1].id, event_id: ev.id, assessor_label: 'x', marks: { C1: 1 } });
  ok('form2 trigger: unscored required codes are refused', bad.error && /Score L1, M4: required/.test(bad.error.message), bad);
  const bare = await sb.from('form2s').insert({ cadet_id: db.cadets[1].id, event_id: ev.id, assessor_label: 'x', marks: { C1: 1, L1: 1, M4: -1 } });
  ok('form2 trigger: a -1 needs a comment', bare.error && /Say why for the -1 on M4/.test(bare.error.message), bare);
  const plain = await sb.from('form2s').insert({ ...PA, cadet_id: db.cadets[2].id, event_id: ev.id, assessor_label: 'x', marks: { C1: 1, L1: 1, M4: 1 }, loc: { live: 'P', lift: 'P', elevate: 'P' } });
  const noloc = await sb.from('form2s').insert({ cadet_id: db.cadets[3].id, event_id: ev.id, assessor_label: 'x', marks: { C1: 1, L1: 1, M4: 1 }, loc: { live: 'F' } });
  const noA = await sb.from('form2s').insert({ ...PA, class_level: 'Lower', situation: ' ', cadet_id: db.cadets[3].id, event_id: ev.id, assessor_label: 'x', marks: { C1: 1, L1: 1, M4: 1 }, loc: { live: 'P', lift: 'P', elevate: 'P' } });
  ok('form2 trigger: Part A filled in, class BC or BCL', noA.error && noA.error.message === 'Fill in Part A: BC or BCL and Situation.', noA);
  ok('form2 trigger: every Leader of Character line is marked', noloc.error && /Mark Leader of character pass or fail: Lift Others, Elevate Performance/.test(noloc.error.message), noloc);
  ok('insert without select returns no data', plain.data === null && !plain.error && plain.status === 201, plain);
  // update(...).eq('id', x).select().single()
  const up = await sb.from('form2s').update({ execution: 'Updated.', marks: { C1: 1, L1: 1, M4: 1 } }).eq('id', ins.data.id).select().single();
  ok('update().eq(id).select().single()', up.data && up.data.execution === 'Updated.' && up.data.score === 3 && up.data.cadet_id === ins.data.cadet_id, up);
  const reread = await sb.from('form2s').select('*').eq('id', ins.data.id).single();
  ok('the update is kept for this page', reread.data && reread.data.execution === 'Updated.', reread);
  // upsert(rows, { onConflict })
  const oe = db.opord_events.find((e) => e.name === 'PT 14.1');
  const u1 = await sb.from('form2_plans').upsert({ opord_event_id: oe.id, required: ['M1', 'P1', 'P1'], situation: 'Run the warm-up.' }, { onConflict: 'opord_event_id' }).select().single();
  ok('upsert inserts (trigger: dedupe, form order)', u1.data && u1.data.required.join() === 'P1,M1', u1);
  const u2 = await sb.from('form2_plans').upsert([{ opord_event_id: oe.id, required: ['C2'] }], { onConflict: 'opord_event_id' }).select();
  ok('upsert updates on the conflict key', u2.data.length === 1 && u2.data[0].required.join() === 'C2' && u2.data[0].situation === 'Run the warm-up.' && db.form2_plans.filter((p) => p.opord_event_id === oe.id).length === 1, u2);
  const u3 = await sb.from('form2_plans').upsert({ opord_event_id: oe.id, required: ['ZZ9'] }, { onConflict: 'opord_event_id' });
  ok('form2_plans trigger: unknown codes raise', u3.error && /Unknown competency/.test(u3.error.message), u3);
  // two-column key: form2_setters
  const pr = db.profiles.find((p) => p.username === 'grant');
  const s1 = await sb.from('form2_setters').insert({ detachment_id: 1, profile_id: pr.id }).select().single();
  ok('insert on a two-column key', s1.data && s1.data.profile_id === pr.id && !('id' in s1.data), s1);
  const dup = await sb.from('form2_setters').insert({ detachment_id: 1, profile_id: pr.id });
  ok('duplicate key is 23505', dup.error && dup.error.code === '23505', dup);
  const d1 = await sb.from('form2_setters').delete().eq('detachment_id', 1).eq('profile_id', pr.id).select();
  ok('delete().eq(a).eq(b)', d1.data.length === 1 && !db.form2_setters.some((x) => x.profile_id === pr.id), d1);
  await sb.from('form2_setters').insert({ detachment_id: 1, profile_id: pr.id });
  const d2 = await sb.from('form2_setters').delete().match({ detachment_id: 1, profile_id: pr.id });
  ok('delete().match({...})', !d2.error && d2.data === null && !db.form2_setters.some((x) => x.profile_id === pr.id), d2);
  ok('other setters kept', db.form2_setters.length === 2, db.form2_setters);
  // rpc
  const r1 = await sb.rpc('my_cadet_row'), r2 = await sb.rpc('no_such_function');
  ok('rpc known and unknown', Array.isArray(r1.data) && r2.error && /no database/.test(r2.error.message), [r1, r2]);
  // ?missing=
  return JSON.stringify(out);
})()"""

ch = Chrome()
fails = n = 0
try:
    pg = Page(ch, 1280, 800, light=True)
    pg.go("poc", ""); pg.settle()
    for name, good, got in json.loads(pg.js(JS)):
        n += 1; fails += not good
        print(("ok   " if good else "FAIL ") + name + ("" if good else "  -> " + got))
    pg.go("admin", "", "missing=form2s,form2_plans,form2_setters"); pg.settle()
    got = pg.js("(async () => { const { sb } = await import('./js/lib/data.js'); const r = await sb.from('form2s').select('*'); return r.error && r.error.code; })()")
    n += 1; fails += got != "PGRST205"
    print(("ok   " if got == "PGRST205" else "FAIL ") + "?missing=form2s makes the table missing" + ("" if got == "PGRST205" else f"  -> {got}"))
    probs = pg.problems()
    n += 1; fails += bool(probs)
    print(("ok   " if not probs else "FAIL ") + "no page problems" + ("" if not probs else f"  -> {probs}"))
finally:
    ch.close()
print(f"stub: {n} checks, {fails} failed")
