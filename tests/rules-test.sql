-- Database rule tests for a LOCAL Supabase with every migration applied (supabase db reset). They run inside
-- one transaction that is rolled back at the end, so nothing is kept:
--   docker exec -i supabase_db_tiger-hq psql -X -q -U postgres -d postgres < tests/rules-test.sql
-- Each check prints "pass: ..."; the first failure stops the run. A full run ends with "ALL TESTS PASSED".
\set ON_ERROR_STOP 1
begin;
set client_min_messages = notice;

create function pg_temp.become(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p::text, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.unbecome() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', what; end if;
  raise notice 'pass: %', what;
end $$;
-- Runs sql as the account; returns the error message, or null when it worked.
create function pg_temp.try(p uuid, q text) returns text language plpgsql as $$
declare m text;
begin
  perform pg_temp.become(p);
  begin
    execute q;
  exception when others then
    m := sqlerrm;
  end;
  perform pg_temp.unbecome();
  return m;
end $$;
-- Runs a query that returns one value, as the account.
create function pg_temp.val(p uuid, q text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.become(p);
  execute q into v;
  perform pg_temp.unbecome();
  return v;
end $$;

create temp table ids (name text primary key, id uuid);
insert into public.detachments (code, name) values ('T2', 'Test Det Two');
create temp table d2 as select id from public.detachments where code = 'T2';

insert into ids values
  ('admin_all', app.create_login('t_admin_all', 'password123')),
  ('admin_one', app.create_login('t_admin_one', 'password123')),
  ('admin_two', app.create_login('t_admin_two', 'password123')),
  ('cadre', app.create_login('t_cadre', 'password123')),
  ('poc', app.create_login('t_poc', 'password123')),
  ('gmc', app.create_login('t_gmc', 'password123')),
  ('pending', app.create_login('t_pending', 'password123')),
  ('gone', app.create_login('t_gone', 'password123'));
insert into public.cadets (id, detachment_id, last_name, first_name, as_level, tier) values
  ('00000000-0000-0000-0000-0000000000a1', 1, 'Tgmc', 'Ann', 'AS100', 'GMC'),
  ('00000000-0000-0000-0000-0000000000a2', 1, 'Tpoc', 'Bo', 'AS300', 'POC'),
  ('00000000-0000-0000-0000-0000000000a3', 1, 'Tpend', 'Cy', 'AS100', 'GMC'),
  ('00000000-0000-0000-0000-0000000000a4', (select id from d2), 'Tother', 'Di', 'AS100', 'GMC'),
  ('00000000-0000-0000-0000-0000000000a5', 1, 'Tpoc2', 'Ed', 'AS400', 'POC');
insert into public.profiles (id, username, display_name, role, detachment_id, all_detachments, staff_group, cadet_id)
select i.id, 't_' || i.name, initcap(i.name) || ' Test', r.role::public.app_role, r.det, r.alld, r.grp, r.cadet
from ids i join (values
  ('admin_all', 'admin', 1, true, null, null::uuid),
  ('admin_one', 'admin', 1, false, null, null),
  ('admin_two', 'admin', null, false, null, null),
  ('cadre', 'cadre', 1, false, null, null),
  ('poc', 'poc', 1, false, 'A3/A1', '00000000-0000-0000-0000-0000000000a2'::uuid),
  ('gmc', 'gmc', 1, false, null, '00000000-0000-0000-0000-0000000000a1'::uuid),
  ('pending', 'pending', 1, false, null, '00000000-0000-0000-0000-0000000000a3'::uuid),
  ('gone', 'poc', 1, false, null, null)
) as r(name, role, det, alld, grp, cadet) on r.name = i.name;
update public.profiles set detachment_id = (select id from d2) where id = (select id from ids where name = 'admin_two');

do $$
declare
  a_all uuid := (select id from ids where name = 'admin_all');
  a_one uuid := (select id from ids where name = 'admin_one');
  a_two uuid := (select id from ids where name = 'admin_two');
  cadre uuid := (select id from ids where name = 'cadre');
  poc uuid := (select id from ids where name = 'poc');
  gmc uuid := (select id from ids where name = 'gmc');
  pend uuid := (select id from ids where name = 'pending');
  gone uuid := (select id from ids where name = 'gone');
  det2 int := (select id from d2);
  m text; v text; n int;
  cy_open uuid; cy_closed uuid; s_cadre uuid; s_poc uuid; s_poc2 uuid;
  tk uuid; tk2 uuid; t_todo uuid; t_sus uuid; oe uuid; op uuid; op2 uuid;
  ws date := date_trunc('week', current_date)::date;
  a1 uuid := '00000000-0000-0000-0000-0000000000a1'; a2 uuid := '00000000-0000-0000-0000-0000000000a2';
  a4 uuid := '00000000-0000-0000-0000-0000000000a4'; a5 uuid := '00000000-0000-0000-0000-0000000000a5';
  a6 uuid := '00000000-0000-0000-0000-0000000000a6';
  e1 uuid := '00000000-0000-0000-0000-0000000000e1'; e2 uuid := '00000000-0000-0000-0000-0000000000e2';
  e3 uuid := '00000000-0000-0000-0000-0000000000e3'; e4 uuid := '00000000-0000-0000-0000-0000000000e4';
  e5 uuid := '00000000-0000-0000-0000-0000000000e5'; e6 uuid := '00000000-0000-0000-0000-0000000000e6';
  poc_b uuid; poc_two uuid; op3 uuid; op4 uuid; oe3 uuid; oe4 uuid; f1 uuid; f2 uuid; f3 uuid;
begin
  -- 1. Names
  m := pg_temp.try(gmc, format('update public.profiles set display_name = %L where id = %L', 'Lt Col Fake', gmc));
  perform pg_temp.ok((select display_name from public.profiles where id = gmc) = 'Gmc Test', 'a cadet cannot rename their own account');
  m := pg_temp.try(poc, format('insert into public.tasks (detachment_id, kind, title, audience, author_name, created_by) values (1, %L, %L, %L, %L, %L)', 'announcement', 'Hi', '{all}', 'Lt Col Fake', cadre));
  perform pg_temp.ok(m is null, 'staff can post (' || coalesce(m, 'ok') || ')');
  perform pg_temp.ok((select author_name || '|' || created_by::text from public.tasks where title = 'Hi') = 'Poc Test|' || poc::text, 'a staff post is filed under its real author');
  m := pg_temp.try(cadre, format('update public.tasks set author_name = %L, title = %L where title = %L', 'Someone Else', 'Hi2', 'Hi'));
  perform pg_temp.ok((select author_name || '|' || title from public.tasks where created_by = poc and kind = 'announcement') = 'Poc Test|Hi2', 'an edit keeps the author');
  m := pg_temp.try(gmc, format('insert into public.tasks (detachment_id, kind, title, audience) values (1, %L, %L, %L)', 'suspense', 'Mine', '{all}'));
  perform pg_temp.ok(m is null and (select author_name from public.tasks where title = 'Mine') = 'Gmc Test', 'a cadet can still post, as themself');
  m := pg_temp.try(poc, format('insert into public.discipline (cadet_id, reason, action, entered_by) values (%L, %L, %L, %L)', '00000000-0000-0000-0000-0000000000a1', 'r', 'a', cadre));
  perform pg_temp.ok(m like '%row-level security%', 'POC cannot file discipline under cadre');
  m := pg_temp.try(poc, format('insert into public.discipline (cadet_id, reason, action) values (%L, %L, %L)', '00000000-0000-0000-0000-0000000000a1', 'r', 'a'));
  perform pg_temp.ok(m is null, 'POC files discipline as themself');
  m := pg_temp.try(cadre, format('insert into public.discipline (cadet_id, reason, action, entered_by) values (%L, %L, %L, %L)', '00000000-0000-0000-0000-0000000000a1', 'r2', 'a', poc));
  perform pg_temp.ok(m is null, 'cadre may file for someone else');
  m := pg_temp.try(poc, format('update public.discipline set entered_by = %L where reason = %L', cadre, 'r'));
  perform pg_temp.ok(m like '%row-level security%', 'POC cannot hand an entry to someone else');
  m := pg_temp.try(poc, format('insert into public.inspections (cadet_id, uniform, score, passed, inspector_label, inspector_id) values (%L, %L, 90, true, %L, %L)', '00000000-0000-0000-0000-0000000000a1', 'ocp', 'X', cadre));
  perform pg_temp.ok(m like '%row-level security%', 'POC cannot file an inspection under cadre');
  m := pg_temp.try(poc, format('insert into public.inspections (cadet_id, uniform, score, passed, inspector_label) values (%L, %L, 90, true, %L)', '00000000-0000-0000-0000-0000000000a1', 'ocp', 'X'));
  perform pg_temp.ok(m is null, 'POC inspects as themself');
  m := pg_temp.try(poc, format('insert into public.evaluations (cadet_id, evaluator_id, evaluator_label, eval_date) values (%L, %L, %L, current_date)', '00000000-0000-0000-0000-0000000000a1', poc, 'P'));
  perform pg_temp.ok(m is null, 'POC evaluates');
  m := pg_temp.try(poc, format('update public.evaluations set evaluator_id = %L where evaluator_label = %L', cadre, 'P'));
  perform pg_temp.ok(m like '%row-level security%', 'POC cannot hand an evaluation to cadre');

  -- 2. Admins
  m := pg_temp.try(a_one, 'select public.admin_create_user(''t_x1'', ''X'', ''password123'', ''gmc'', ' || det2 || ', false, null)');
  perform pg_temp.ok(m = 'You can make accounts only for your own detachment.', 'one-detachment admin cannot make accounts elsewhere');
  m := pg_temp.try(a_one, 'select public.admin_create_user(''t_x2'', ''X'', ''password123'', ''admin'', 1, true, null)');
  perform pg_temp.ok(m = 'You can make accounts only for your own detachment.', 'one-detachment admin cannot make an all-detachments account');
  m := pg_temp.try(a_one, 'select public.admin_create_user(''t_x3'', ''X'', ''password123'', ''gmc'', 1, false, '' '')');
  perform pg_temp.ok(m is null, 'one-detachment admin makes an account at home');
  m := pg_temp.try(a_all, 'select public.admin_create_user(''t_x4'', ''X'', ''password123'', ''gmc'', ' || det2 || ', false, null)');
  perform pg_temp.ok(m is null, 'all-detachments admin makes an account anywhere');
  m := pg_temp.try(a_one, format('select public.admin_set_password(%L, %L)', a_two, 'password456'));
  perform pg_temp.ok(m = 'That account belongs to another detachment.', 'cannot reset another detachment''s admin');
  m := pg_temp.try(a_one, format('select public.admin_set_password(%L, %L)', a_all, 'password456'));
  perform pg_temp.ok(m = 'That account belongs to another detachment.', 'cannot reset an all-detachments admin');
  m := pg_temp.try(a_one, format('select public.admin_set_password(%L, %L)', gmc, 'password456'));
  perform pg_temp.ok(m is null, 'resets a password at home');
  m := pg_temp.try(a_one, format('select public.admin_delete_user(%L)', a_two));
  perform pg_temp.ok(m = 'That account belongs to another detachment.', 'cannot delete another detachment''s account');
  m := pg_temp.try(poc, format('select public.admin_set_password(%L, %L)', gmc, 'password456'));
  perform pg_temp.ok(m = 'Only an admin can reset passwords.', 'non-admin cannot reset');
  m := pg_temp.try(a_one, format('update public.profiles set display_name = %L where id = %L', 'Renamed', a_two));
  perform pg_temp.ok((select display_name from public.profiles where id = a_two) = 'Admin_two Test', 'cannot rename another detachment''s account');
  m := pg_temp.try(a_one, format('update public.profiles set all_detachments = true where id = %L', a_one));
  perform pg_temp.ok(m like '%row-level security%', 'cannot make themself all-detachments');
  m := pg_temp.try(a_one, format('update public.profiles set detachment_id = %s where id = %L', det2, gmc));
  perform pg_temp.ok(m like '%row-level security%', 'cannot move an account out of their detachment');
  m := pg_temp.try(a_one, format('update public.profiles set display_name = %L where id = %L', 'Gmc Renamed', gmc));
  perform pg_temp.ok((select display_name from public.profiles where id = gmc) = 'Gmc Renamed', 'renames an account at home');
  m := pg_temp.try(a_one, 'update public.det_settings set data = data where detachment_id = ' || det2);
  perform pg_temp.ok(m is null, 'settings update elsewhere runs');
  m := pg_temp.try(a_one, format('insert into public.det_settings (detachment_id, data) values (%s, %L)', det2, '{}'));
  perform pg_temp.ok(m like '%row-level security%', 'cannot write another detachment''s settings');
  m := pg_temp.try(a_one, format('insert into public.det_settings (detachment_id, data) values (1, %L) on conflict (detachment_id) do update set data = excluded.data', '{"pfa_pass": 80}'));
  perform pg_temp.ok(m is null, 'writes own detachment''s settings (' || coalesce(m, 'ok') || ')');
  m := pg_temp.try(a_one, format('update public.detachments set name = %L where id = %s', 'Hijacked', det2));
  perform pg_temp.ok((select name from public.detachments where id = det2) = 'Test Det Two', 'cannot rename another detachment');
  m := pg_temp.try(a_one, 'insert into public.detachments (code, name) values (''T3'', ''Three'')');
  perform pg_temp.ok(m like '%row-level security%', 'one-detachment admin cannot add detachments');
  -- the last active admin stays one (set the others aside first)
  update public.profiles set active = false where role = 'admin' and id <> a_all;
  m := pg_temp.try(a_all, format('update public.profiles set role = %L where id = %L', 'cadre', a_all));
  perform pg_temp.ok(m = 'There has to be at least one active admin, so this account stays one.', 'the last admin cannot demote themself');
  m := pg_temp.try(a_all, format('update public.profiles set active = false where id = %L', a_all));
  perform pg_temp.ok(m = 'There has to be at least one active admin, so this account stays one.', 'the last admin cannot turn themself off');
  m := pg_temp.try(a_all, format('update public.profiles set display_name = %L where id = %L', 'Still Admin', a_all));
  perform pg_temp.ok(m is null, 'the last admin can still edit their name');
  update public.profiles set active = true where role = 'admin';
  m := pg_temp.try(a_all, format('update public.profiles set role = %L where id = %L', 'admin', a_one));
  perform pg_temp.ok(m is null, 'with other admins about, roles change as before');

  -- 3. Pending accounts
  perform pg_temp.ok(pg_temp.val(pend, 'select array_length(app.my_tokens(), 1)') is null, 'a pending account has no tokens');
  perform pg_temp.ok(pg_temp.val(pend, 'select app.my_cadet()') is null, 'a pending account has no roster row');
  perform pg_temp.ok(pg_temp.val(gmc, 'select app.my_cadet()') = '00000000-0000-0000-0000-0000000000a1', 'a GMC account keeps its roster row');
  perform pg_temp.ok(pg_temp.val(pend, 'select count(*) from public.tasks') = '0', 'a pending account sees no posts');
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.tasks where title = ''Hi2''') = '1', 'a GMC account sees posts to all');

  -- 5. Staff to-dos
  insert into public.tasks (detachment_id, kind, title, audience) values (1, 'todo', 'Staff only', '{all}') returning id into t_todo;
  insert into public.tasks (detachment_id, kind, title, audience) values (1, 'suspense', 'Everyone', '{all}') returning id into t_sus;
  perform pg_temp.ok(pg_temp.val(gmc, format('select count(*) from public.tasks where id in (%L, %L)', t_todo, t_sus)) = '1', 'a cadet sees the suspense, not the staff to-do');
  perform pg_temp.ok(pg_temp.val(poc, format('select count(*) from public.tasks where id in (%L, %L)', t_todo, t_sus)) = '2', 'staff see both');
  m := pg_temp.try(gmc, format('insert into public.task_done (task_id) values (%L)', t_todo));
  perform pg_temp.ok(m like '%row-level security%', 'a cadet cannot tick a staff to-do');
  m := pg_temp.try(gmc, format('insert into public.task_done (task_id) values (%L)', t_sus));
  perform pg_temp.ok(m is null, 'a cadet ticks a suspense');
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.tasks where title = ''Mine''') = '1', 'a cadet sees their own post');

  -- 4. Rankings
  insert into public.ranking_cycles (detachment_id, name, population, rankers, show_individual, status)
    values (1, 'Hidden', 'GMC', 'staff', false, 'open') returning id into cy_open;
  insert into public.ranking_cycles (detachment_id, name, population, rankers, show_individual, status)
    values (1, 'Old', 'GMC', 'staff', true, 'open') returning id into cy_closed;
  m := pg_temp.try(cadre, format('insert into public.ranking_submissions (cycle_id, ranker_id, ranker_label, group_label, status, submitted_at) values (%L, %L, %L, %L, %L, now())', cy_open, cadre, 'x', 'x', 'submitted'));
  perform pg_temp.ok(m is null, 'cadre submits (' || coalesce(m, 'ok') || ')');
  s_cadre := (select id from public.ranking_submissions where ranker_id = cadre and cycle_id = cy_open);
  perform pg_temp.ok((select ranker_label || '|' || group_label from public.ranking_submissions where id = s_cadre) = 'Cadre Test|Cadre', 'list labels come from the account (cadre)');
  m := pg_temp.try(poc, format('insert into public.ranking_submissions (cycle_id, ranker_id, ranker_label, group_label, status, submitted_at) values (%L, %L, %L, %L, %L, now())', cy_open, poc, 'Fake', 'Z', 'submitted'));
  s_poc := (select id from public.ranking_submissions where ranker_id = poc and cycle_id = cy_open);
  perform pg_temp.ok((select ranker_label || '|' || group_label from public.ranking_submissions where id = s_poc) = 'Poc Test|A3/A1', 'a POC cannot pick their own name or group');
  m := pg_temp.try(cadre, format('insert into public.ranking_entries (submission_id, cadet_id, position, note) values (%L, %L, 1, %L)', s_cadre, '00000000-0000-0000-0000-0000000000a1', 'cadre note'));
  perform pg_temp.ok(m is null, 'cadre ranks');
  m := pg_temp.try(poc, format('insert into public.ranking_entries (submission_id, cadet_id, position, note) values (%L, %L, 1, %L)', s_poc, '00000000-0000-0000-0000-0000000000a1', 'poc note'));
  perform pg_temp.ok(m is null, 'POC ranks');
  perform pg_temp.ok(pg_temp.val(poc, format('select count(*) from public.cycle_results(%L) where submission_id = %L', cy_open, s_cadre)) = '0', 'hidden: POC does not get the real id of cadre''s list');
  perform pg_temp.ok(pg_temp.val(poc, format('select string_agg(ranker_label || ''/'' || coalesce(note, ''-''), '','' order by is_me) from public.cycle_results(%L)', cy_open)) ~ '^Ranker [12]/-,Poc Test/poc note$', 'hidden: POC sees Ranker n without the note, and their own list in full');
  perform pg_temp.ok(pg_temp.val(poc, format('select count(*) from public.cycle_results(%L) where submission_id = %L', cy_open, s_poc)) = '1', 'POC''s own list keeps its id');
  perform pg_temp.ok(pg_temp.val(cadre, format('select string_agg(ranker_label || ''/'' || coalesce(note, ''-''), '','' order by ranker_label) from public.cycle_results(%L)', cy_open)) = 'Cadre Test/cadre note,Poc Test/poc note', 'cadre see every list in full');
  perform pg_temp.ok(pg_temp.val(poc, format('select count(distinct submission_id) from public.cycle_results(%L)', cy_open)) = '2', 'two lists come back');
  -- closed cycles stay closed
  m := pg_temp.try(poc, format('insert into public.ranking_submissions (cycle_id, ranker_id, ranker_label, group_label) values (%L, %L, %L, %L)', cy_closed, poc, 'a', 'b'));
  s_poc2 := (select id from public.ranking_submissions where ranker_id = poc and cycle_id = cy_closed);
  update public.ranking_cycles set status = 'closed' where id = cy_closed;
  m := pg_temp.try(poc, format('update public.ranking_submissions set status = %L where id = %L', 'submitted', s_poc2));
  perform pg_temp.ok((select status from public.ranking_submissions where id = s_poc2) = 'draft', 'a list in a closed cycle cannot change');
  m := pg_temp.try(poc, format('delete from public.ranking_submissions where id = %L', s_poc2));
  perform pg_temp.ok(exists (select 1 from public.ranking_submissions where id = s_poc2), 'a list in a closed cycle cannot be deleted');
  m := pg_temp.try(poc, format('update public.ranking_submissions set cycle_id = %L where id = %L', cy_closed, s_poc));
  perform pg_temp.ok(m like '%row-level security%', 'a list cannot move into a closed cycle');
  m := pg_temp.try(poc, format('update public.ranking_submissions set status = %L where id = %L', 'draft', s_poc));
  perform pg_temp.ok(m is null and (select status from public.ranking_submissions where id = s_poc) = 'draft', 'a list in an open cycle still changes');
  m := pg_temp.try(poc, format('delete from public.ranking_submissions where id = %L', s_poc));
  perform pg_temp.ok(not exists (select 1 from public.ranking_submissions where id = s_poc), 'a list in an open cycle can be deleted');

  -- 6. Taskings
  insert into public.org_positions (detachment_id, title, holders) values (1, 'CW/CC', jsonb_build_array(jsonb_build_object('cadet_id', '00000000-0000-0000-0000-0000000000a2', 'label', 'C/Tpoc')));
  perform pg_temp.become(gone);
  insert into public.taskings (detachment_id, kind, title, assignees, route)
    values (1, 'task', 'Orphan', jsonb_build_array(jsonb_build_object('cadet_id', '00000000-0000-0000-0000-0000000000a1', 'label', 'C/Tgmc')), '[]')
    returning id into tk;
  perform pg_temp.unbecome();
  delete from auth.users where id = gone;
  perform pg_temp.ok((select from_profile from public.taskings where id = tk) is null, 'deleting the sender''s account works, and clears it from the tasking');
  perform pg_temp.ok((select count(*) from public.tasking_log where tasking_id = tk and action = 'edited') = 0, 'without logging an edit');
  m := pg_temp.try(gmc, format('select public.tasking_act(%L, %L)', tk, 'cancel'));
  perform pg_temp.ok(m = 'Only whoever sent it, or cadre, can cancel it.', 'an assignee cannot cancel an orphaned tasking');
  m := pg_temp.try(poc, format('select public.tasking_act(%L, %L)', tk, 'cancel'));
  perform pg_temp.ok(m = 'Only whoever sent it, or cadre, can cancel it.', 'POC cannot cancel an orphaned tasking');
  m := pg_temp.try(cadre, format('select public.tasking_act(%L, %L)', tk, 'cancel'));
  perform pg_temp.ok(m is null, 'cadre can');
  -- an edit can't drop the step it's waiting on
  perform pg_temp.become(poc);
  insert into public.taskings (detachment_id, kind, title, assignees, route)
    values (1, 'task', 'Two steps', jsonb_build_array(jsonb_build_object('cadet_id', '00000000-0000-0000-0000-0000000000a1', 'label', 'C/Tgmc')),
            jsonb_build_array(jsonb_build_object('label', 'A', 'profile_id', cadre::text), jsonb_build_object('label', 'B', 'profile_id', a_all::text)))
    returning id into tk2;
  perform pg_temp.unbecome();
  m := pg_temp.try(gmc, format('select public.tasking_act(%L, %L, null, %L)', tk2, 'submit', 'https://example.com'));
  m := pg_temp.try(cadre, format('select public.tasking_act(%L, %L)', tk2, 'approve'));
  perform pg_temp.ok((select status || step from public.taskings where id = tk2) = 'in_review1', 'waiting on the second greenlight');
  m := pg_temp.try(poc, format('update public.taskings set route = jsonb_build_array(route -> 0) where id = %L', tk2));
  perform pg_temp.ok(m like 'It''s waiting on greenlight 2, so keep at least 2 steps.%', 'an edit cannot drop the step it''s waiting on');
  m := pg_temp.try(poc, format('update public.taskings set route = jsonb_build_array(route -> 0, jsonb_build_object(%L, %L, %L, %L)) where id = %L', 'label', 'C', 'profile_id', a_all::text, tk2));
  perform pg_temp.ok(m is null and (select route -> 1 ->> 'label' from public.taskings where id = tk2) = 'C', 'it can swap that step for another');
  m := pg_temp.try(poc, format('update public.taskings set title = %L where id = %L', 'Two steps, renamed', tk2));
  perform pg_temp.ok(m is null, 'a plain edit in review still works');
  m := pg_temp.try(a_all, format('select public.tasking_act(%L, %L)', tk2, 'approve'));
  perform pg_temp.ok((select status from public.taskings where id = tk2) = 'approved', 'the last greenlight approves it');

  -- 7. Sign-up caps
  insert into public.opords (detachment_id, number, week_start, published) values (1, 99, '2030-01-07', true) returning id into op;
  insert into public.opord_events (opord_id, name, signup, signup_cap) values (op, 'Extra drill', true, 1) returning id into oe;
  m := pg_temp.try(gmc, format('insert into public.signups (opord_event_id) values (%L)', oe));
  perform pg_temp.ok(m is null and (select name from public.signups where opord_event_id = oe) = 'Gmc Renamed', 'signs up, under their account name');
  m := pg_temp.try(poc, format('insert into public.signups (opord_event_id) values (%L)', oe));
  perform pg_temp.ok(m = 'This event is full.', 'the cap holds');

  -- 8. Reads
  insert into public.events (id, detachment_id, name, kind, event_date) values ('00000000-0000-0000-0000-0000000000e1', 1, 'PT', 'PT', current_date);
  insert into public.events (id, detachment_id, name, kind, event_date) values ('00000000-0000-0000-0000-0000000000e2', det2, 'PT', 'PT', current_date);
  insert into public.attendance (event_id, cadet_id, status) values
    ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1', 'present'),
    ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a2', 'present'),
    ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a4', 'present');
  perform pg_temp.ok(pg_temp.val(poc, 'select count(*) from public.attendance where cadet_id::text like ''00000000-0000-0000-0000-0000000000a%''') = '2', 'POC reads attendance for their detachment only');
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.attendance where cadet_id::text like ''00000000-0000-0000-0000-0000000000a%''') = '1', 'a cadet reads only their own attendance');
  perform pg_temp.ok(pg_temp.val(a_all, 'select count(*) from public.attendance where cadet_id::text like ''00000000-0000-0000-0000-0000000000a%''') = '3', 'an all-detachments admin reads all of it');
  insert into public.discipline (cadet_id, reason, action) values ('00000000-0000-0000-0000-0000000000a5', 'poc r', 'a');
  perform pg_temp.ok(pg_temp.val(poc, 'select count(*) from public.discipline where reason = ''poc r''') = '0', 'POC cannot read discipline on other POC cadets');
  perform pg_temp.ok(pg_temp.val(cadre, 'select count(*) from public.discipline where reason = ''poc r''') = '1', 'cadre can');
  insert into public.discipline (cadet_id, reason, action) values ('00000000-0000-0000-0000-0000000000a2', 'own r', 'a');
  perform pg_temp.ok(pg_temp.val(poc, 'select count(*) from public.discipline where reason = ''own r''') = '1', 'a POC cadet reads their own discipline');
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.discipline') = (select count(*)::text from public.discipline where cadet_id = '00000000-0000-0000-0000-0000000000a1'), 'a cadet reads only their own discipline');
  perform pg_temp.ok(pg_temp.val(poc, 'select count(*) from public.evaluations where evaluator_label = ''P''') = '1', 'POC reads GMC evaluations');
  -- Own evaluations: a1 is the GMC account's cadet, a2 the POC account's, a3 the pending account's.
  insert into public.evaluations (cadet_id, evaluator_id, evaluator_label, eval_date, scores, did_well) values
    ('00000000-0000-0000-0000-0000000000a3', cadre, 'E3', current_date, '{"7.1":"green"}', 'kept'),
    ('00000000-0000-0000-0000-0000000000a2', cadre, 'E2', current_date, '{}', 'kept'),
    ('00000000-0000-0000-0000-0000000000a5', cadre, 'E5', current_date, '{}', 'kept');
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.evaluations') = (select count(*)::text from public.evaluations where cadet_id = '00000000-0000-0000-0000-0000000000a1')
    and pg_temp.val(gmc, 'select count(*) from public.evaluations') <> '0', 'a cadet reads their own evaluations and no one else''s');
  perform pg_temp.ok(pg_temp.val(poc, 'select count(*) from public.evaluations where evaluator_label in (''E2'', ''E5'')') = '1', 'a POC cadet reads their own evaluation, not another POC''s');
  perform pg_temp.ok(pg_temp.val(pend, 'select count(*) from public.evaluations') = '0', 'a pending account reads no evaluations, even about its roster row');
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.eval_items') = (select count(*)::text from public.eval_items)
    and (select count(*) from public.eval_items) > 0, 'a cadet reads the SOB and trait names');
  perform pg_temp.ok(pg_temp.val(pend, 'select count(*) from public.eval_items') = '0', 'a pending account does not');
  m := pg_temp.try(gmc, 'update public.evaluations set did_well = ''changed'', overall = ''green''');
  m := pg_temp.try(gmc, 'delete from public.evaluations');
  perform pg_temp.ok((select count(*) from public.evaluations where did_well = 'changed') = 0
    and exists (select 1 from public.evaluations where cadet_id = '00000000-0000-0000-0000-0000000000a1'), 'a cadet cannot change or delete their own evaluations');
  m := pg_temp.try(gmc, format('insert into public.evaluations (cadet_id, evaluator_id, evaluator_label, eval_date) values (%L, %L, %L, current_date)', '00000000-0000-0000-0000-0000000000a1', gmc, 'Self'));
  perform pg_temp.ok(m like '%row-level security%', 'or write one');
  m := pg_temp.try(gmc, 'update public.eval_items set label = ''x''');
  perform pg_temp.ok(not exists (select 1 from public.eval_items where label = 'x'), 'or rename an SOB');
  perform pg_temp.ok(pg_temp.val(poc, format('select count(*) from public.tasking_log where tasking_id = %L', tk2)) = (select count(*)::text from public.tasking_log where tasking_id = tk2), 'the log follows its tasking (staff)');
  perform pg_temp.ok(pg_temp.val(pend, format('select count(*) from public.tasking_log where tasking_id = %L', tk2)) = '0', 'and hides it from a pending account');
  perform pg_temp.ok(pg_temp.val(gmc, format('select count(*) from public.tasking_log where tasking_id = %L', tk2)) <> '0', 'an assignee reads its log');

  -- 9. OPORD approvals. op (section 7) is published; the CW/CC box (section 6) holds the POC account's cadet.
  m := pg_temp.try(gmc, format('select public.opord_sign(%L, %L)', op, 'cwcc'));
  perform pg_temp.ok(m = 'You can''t sign this OPORD.', 'a GMC cadet cannot sign an OPORD');
  m := pg_temp.try(a_one, format('select public.opord_sign(%L, %L)', op, 'cwcc'));
  perform pg_temp.ok(m = 'Only the CW/CC on the org chart can sign here.', 'only the CW/CC signs the CW/CC line');
  m := pg_temp.try(poc, format('select public.opord_sign(%L, %L, false)', op, 'cwcc'));
  perform pg_temp.ok(m is null and (select name || '|' || approved || '|' || profile_id from public.opord_signatures where opord_id = op and slot = 'cwcc') = 'Bo Tpoc|true|' || poc,
    'the CW/CC signs, under the name on the roster');
  m := pg_temp.try(poc, format('select public.opord_sign(%L, %L)', op, 'ofc'));
  perform pg_temp.ok(m = 'Only cadre can approve as the OFC.', 'a POC cannot approve as the OFC');
  m := pg_temp.try(cadre, format('select public.opord_sign(%L, %L, false)', op, 'ofc'));
  perform pg_temp.ok(m is null and (select not approved from public.opord_signatures where opord_id = op and slot = 'ofc'), 'cadre disapprove as the OFC');
  m := pg_temp.try(cadre, format('select public.opord_sign(%L, %L)', op, 'ofc'));
  perform pg_temp.ok(m is null and (select name || '|' || approved from public.opord_signatures where opord_id = op and slot = 'ofc') = 'Cadre Test|true',
    'then approve, which replaces it, under their account name');
  m := pg_temp.try(cadre, format('select public.opord_sign(%L, %L)', op, 'xo'));
  perform pg_temp.ok(m = 'There''s no xo signature line.', 'there are only the two lines');
  m := pg_temp.try(a_two, format('select public.opord_sign(%L, %L)', op, 'ofc'));
  perform pg_temp.ok(m = 'You can''t sign this OPORD.', 'an admin of another detachment cannot sign it');
  m := pg_temp.try(cadre, format('insert into public.opord_signatures (opord_id, slot, name) values (%L, %L, %L)', op, 'cwcc', 'Forged'));
  perform pg_temp.ok(m like 'permission denied%', 'nobody writes a signature by hand');
  m := pg_temp.try(poc, format('update public.opord_signatures set name = %L', 'Forged'));
  perform pg_temp.ok(m like 'permission denied%', 'or changes one');
  perform pg_temp.ok(pg_temp.val(gmc, format('select count(*) from public.opord_signatures where opord_id = %L', op)) = '2', 'cadets read the signatures on a published OPORD');
  perform pg_temp.ok(pg_temp.val(pend, format('select count(*) from public.opord_signatures where opord_id = %L', op)) = '0', 'a pending account does not');
  update public.opords set published = false where id = op;
  perform pg_temp.ok(pg_temp.val(gmc, format('select count(*) from public.opord_signatures where opord_id = %L', op)) = '0'
    and pg_temp.val(poc, format('select count(*) from public.opord_signatures where opord_id = %L', op)) = '2', 'a draft keeps its signatures, and only staff read them');
  -- taking signatures off
  m := pg_temp.try(poc, format('select public.opord_unsign(%L, %L)', op, 'ofc'));
  perform pg_temp.ok(m = 'You can''t take that signature off.', 'a POC cannot take the OFC''s signature off');
  m := pg_temp.try(gmc, format('select public.opord_unsign(%L, %L)', op, 'cwcc'));
  perform pg_temp.ok(m = 'You can''t take that signature off.', 'a cadet cannot take the CW/CC''s off');
  m := pg_temp.try(a_two, format('select public.opord_unsign(%L, %L)', op, 'ofc'));
  perform pg_temp.ok(m = 'You can''t take that signature off.', 'nor can an admin of another detachment');
  m := pg_temp.try(poc, format('select public.opord_unsign(%L, %L)', op, 'cwcc'));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id = op and slot = 'cwcc'), 'the CW/CC takes their own signature off');
  m := pg_temp.try(poc, format('select public.opord_sign(%L, %L)', op, 'cwcc'));
  m := pg_temp.try(cadre, format('select public.opord_unsign(%L, %L)', op, 'cwcc'));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id = op and slot = 'cwcc'), 'cadre can take it off too');
  -- a signature covers the OPORD as it reads (signing directly here, so a failed signature stops the run)
  perform pg_temp.become(poc); perform public.opord_sign(op, 'cwcc'); perform pg_temp.unbecome();
  m := pg_temp.try(poc, format('update public.opords set published = true, published_at = now() where id = %L', op));
  m := coalesce(m, pg_temp.try(poc, format('update public.opord_events set sort = 3, event_id = %L where id = %L', '00000000-0000-0000-0000-0000000000e1', oe)));
  m := coalesce(m, pg_temp.try(poc, format('update public.opord_events set details = details, name = name where id = %L', oe)));
  perform pg_temp.ok(m is null and (select count(*) from public.opord_signatures where opord_id = op) = 2
    and (select event_id from public.opord_events where id = oe) = '00000000-0000-0000-0000-0000000000e1',
    'publishing, linking attendance, reordering and saving an event unchanged keep the signatures');
  m := pg_temp.try(poc, format('update public.opord_events set details = details || %L where id = %L', '{"wx": "Sunny"}', oe));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id = op), 'changing an event takes both signatures off');
  perform pg_temp.become(poc); perform public.opord_sign(op, 'cwcc'); perform pg_temp.unbecome();
  m := pg_temp.try(cadre, format('update public.opords set title = %L where id = %L', 'Renamed', op));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id = op), 'so does changing the OPORD itself');
  perform pg_temp.become(poc); perform public.opord_sign(op, 'cwcc'); perform pg_temp.unbecome();
  m := pg_temp.try(poc, format('insert into public.opord_events (opord_id, name, kind) values (%L, %L, %L)', op, 'Drill', 'Extra Drill'));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id = op), 'and adding an event, here an Extra Drill');
  m := pg_temp.try(poc, format('insert into public.opord_events (opord_id, name, kind) values (%L, %L, %L)', op, 'Bad', 'Bogus'));
  perform pg_temp.ok(m like '%opord_events_kind_check%', 'an event is PT, LLAB, Extra Drill or Other');
  perform pg_temp.become(poc); perform public.opord_sign(op, 'cwcc'); perform pg_temp.unbecome();
  m := pg_temp.try(poc, format('delete from public.opord_events where opord_id = %L and name = %L', op, 'Drill'));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id = op), 'and removing one');
  insert into public.opords (detachment_id, number, week_start) values (1, 98, '2030-01-14') returning id into op2;
  perform pg_temp.become(poc); perform public.opord_sign(op, 'cwcc'); perform public.opord_sign(op2, 'cwcc'); perform pg_temp.unbecome();
  m := pg_temp.try(poc, format('update public.opord_events set opord_id = %L where id = %L', op2, oe));
  perform pg_temp.ok(m is null and not exists (select 1 from public.opord_signatures where opord_id in (op, op2)), 'moving an event to another OPORD takes both OPORDs'' signatures off');
  perform pg_temp.ok(not has_table_privilege('anon', 'public.opord_signatures', 'select')
    and not has_function_privilege('anon', 'public.opord_sign(uuid, text, boolean)', 'execute'), 'signed-out visitors cannot read or sign');

  -- 10. Flight attendance. a1 (the GMC account's cadet) and a6 are in Bravo; a5 is in Alpha; a4 is in det 2's Bravo.
  -- e1 (section 8) is today, e2 today in det 2, e3 last week, e4 this Sunday.
  perform pg_temp.ok(app.takes_attendance(p) = want, p || case when want then ' takes attendance' else ' does not take attendance' end)
    from (values ('ACCO', true), ('DACCO', true), ('Flt/CC', true), ('GMC Flt/CC', true), ('Flt/CD', true), ('Deputy Flt/CC', true),
      ('Flt/PTL', true), ('PTL', true), ('AO', false), ('Guidon Bearer', false), ('STANDO', false), ('Lead STANDO', false),
      ('CHANT-O', false), ('Flt/CCX', false)) x(p, want);
  insert into public.cadets (id, detachment_id, last_name, first_name, as_level, tier, flight) values (a6, 1, 'Tmate', 'Flo', 'AS200', 'GMC', 'Bravo');
  update public.cadets set flight = 'Bravo' where id in (a1, a4);
  update public.cadets set flight = 'Alpha' where id = a5;
  insert into public.events (id, detachment_id, name, kind, event_date) values (e3, 1, 'Old PT', 'PT', ws - 7), (e4, 1, 'Sunday PT', 'PT', ws + 6);
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e1, a6, 'present'));
  perform pg_temp.ok(m like '%row-level security%', 'a cadet with no position this week cannot take attendance');
  insert into public.flight_roles (detachment_id, week_start, flight, position, cadet_id) values (1, ws, 'Bravo', 'STANDO', a1);
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e1, a6, 'present'));
  perform pg_temp.ok(m like '%row-level security%' and pg_temp.val(gmc, 'select count(*) from public.my_attendance_duty()') = '0', 'nor can this week''s STANDO');
  insert into public.flight_roles (detachment_id, week_start, flight, position, cadet_id) values (1, ws, 'Bravo', 'ACCO', a1);
  perform pg_temp.ok(pg_temp.val(gmc, 'select flight || ''|'' || week_start || ''|'' || array_to_string(positions, '','') from public.my_attendance_duty()') = 'Bravo|' || ws || '|ACCO',
    'this week''s ACCO takes Bravo''s attendance');
  perform pg_temp.ok(pg_temp.val(gmc, 'select string_agg(last_name, '','' order by last_name) from public.duty_roster()') = 'Tgmc,Tmate',
    'and reads Bravo''s roster, not another flight''s or another detachment''s Bravo');
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status, updated_by) values (%L, %L, %L, %L)', e1, a6, 'present', cadre));
  perform pg_temp.ok(m is null and (select status || '|' || updated_by from public.attendance where event_id = e1 and cadet_id = a6) = 'present|' || gmc,
    'marks a flight mate, filed under their own account (' || coalesce(m, 'ok') || ')');
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L) on conflict (event_id, cadet_id) do update set status = excluded.status', e1, a6, 'late'));
  m := coalesce(m, pg_temp.try(gmc, format('update public.attendance set note = %L where event_id = %L and cadet_id = %L', 'traffic', e1, a6)));
  perform pg_temp.ok(m is null and (select status || '|' || note from public.attendance where event_id = e1 and cadet_id = a6) = 'late|traffic',
    'changes a mark the way the page saves one, and adds a note');
  perform pg_temp.ok(pg_temp.val(gmc, format('select string_agg(cadet_id::text, '','' order by cadet_id) from public.attendance where event_id = %L', e1)) = a1 || ',' || a6,
    'reads their flight''s marks and no one else''s');
  perform pg_temp.ok(pg_temp.val(poc, format('select count(*) from public.attendance where event_id = %L', e1)) = '3', 'staff still read every mark');
  m := pg_temp.try(poc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L), (%L, %L, %L)', e3, a5, 'present', e4, a1, 'excused'));
  perform pg_temp.ok(m is null and (select count(*) from public.attendance where (event_id, cadet_id) in ((e3, a5), (e4, a1))) = 2,
    'a POC with no position still marks any flight, any week (' || coalesce(m, 'ok') || ')');
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e1, a5, 'present'));
  perform pg_temp.ok(m like '%row-level security%', 'cannot mark another flight');
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e2, a4, 'present'));
  perform pg_temp.ok(m like '%row-level security%', 'or another detachment''s flight of the same name');
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e3, a6, 'present'));
  perform pg_temp.ok(m like '%row-level security%', 'or last week''s events');
  m := pg_temp.try(gmc, format('update public.attendance set event_id = %L where event_id = %L and cadet_id = %L', e3, e1, a6));
  perform pg_temp.ok(m like '%row-level security%', 'or move a mark there');
  m := pg_temp.try(gmc, format('update public.attendance set status = %L where event_id = %L and cadet_id = %L', 'unexcused', e1, a2));
  m := coalesce(m, pg_temp.try(gmc, format('delete from public.attendance where event_id = %L and cadet_id = %L', e1, a2)));
  perform pg_temp.ok(m is null and (select status from public.attendance where event_id = e1 and cadet_id = a2) = 'present', 'or change or clear a mark outside their flight');
  m := pg_temp.try(gmc, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e4, a6, 'excused'));
  m := coalesce(m, pg_temp.try(gmc, format('delete from public.attendance where event_id = %L and cadet_id = %L', e4, a6)));
  perform pg_temp.ok(m is null and not exists (select 1 from public.attendance where event_id = e4 and cadet_id = a6), 'marks and clears any event this week, through Sunday');
  m := pg_temp.try(gmc, format('insert into public.events (detachment_id, name, kind, event_date) values (1, %L, %L, current_date)', 'Fake PT', 'PT'));
  perform pg_temp.ok(m like '%row-level security%', 'cannot add events');
  insert into public.flight_roles (detachment_id, week_start, flight, position, cadet_id) values (1, ws - 14, 'Alpha', 'Flt/PTL', a1), (1, ws + 7, 'Alpha', 'Flt/PTL', a1);
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.duty_roster() where flight = ''Alpha''') = '0', 'a position two weeks ago, or next week, gives nothing now');
  insert into public.flight_roles (detachment_id, week_start, flight, position, cadet_id) values (1, ws - 7, 'Charlie', 'DACCO', a1);
  perform pg_temp.ok((pg_temp.val(gmc, 'select count(*) from public.my_attendance_duty() where flight = ''Charlie''') = '1') = (current_date = ws), 'last week''s position lasts through Monday');
  insert into public.flight_roles (detachment_id, week_start, flight, position, cadet_id) values (1, ws, 'Bravo', 'DACCO', '00000000-0000-0000-0000-0000000000a3');
  perform pg_temp.ok(pg_temp.val(pend, 'select count(*) from public.duty_roster()') = '0', 'an account still waiting for access gets nothing from its position');
  update public.profiles set active = false where id = gmc;
  perform pg_temp.ok(pg_temp.val(gmc, 'select count(*) from public.duty_roster()') = '0'
    and pg_temp.val(gmc, format('select count(*) from public.attendance where cadet_id = %L', a6)) = '0', 'nor does a turned-off account');
  update public.profiles set active = true where id = gmc;
  perform pg_temp.ok(not has_function_privilege('anon', 'public.duty_roster()', 'execute')
    and not has_function_privilege('anon', 'public.my_attendance_duty()', 'execute'), 'signed-out visitors cannot read a flight''s roster');

  -- 11. Directorates
  update public.cadets set directorate = repeat('x', 80) where id = '00000000-0000-0000-0000-0000000000a1';
  perform pg_temp.ok(true, 'an 80-character directorate saves');
  -- deleting a roster cadet who sent an approved tasking works too
  update public.taskings set from_cadet = '00000000-0000-0000-0000-0000000000a2' where id = tk2;
  delete from public.cadets where id = '00000000-0000-0000-0000-0000000000a2';
  perform pg_temp.ok((select from_cadet is null and status = 'approved' from public.taskings where id = tk2), 'deleting a cadet who sent an approved tasking works');
  -- Signed-out visitors don't see these tables at all
  perform pg_temp.ok(not has_table_privilege('anon', 'public.' || t, 'select'), 'anon has no access to ' || t)
    from unnest(array['inspections', 'org_positions', 'taskings', 'tasking_log']) t;

  -- 12. Form 2s. Det 1's OPORD op3 has LLAB 9 (oe3), which made attendance event e5; det 2's op4 has its own
  -- LLAB 9 (oe4, e6). e3 (section 10) is on no OPORD. a1 is the GMC account's cadet, a3 the pending account's,
  -- a5 a POC cadet, a6 another GMC. poc_b is a second det 1 POC, poc_two a det 2 POC.
  poc_b := app.create_login('t_poc_b', 'password123');
  poc_two := app.create_login('t_poc_two', 'password123');
  insert into public.profiles (id, username, display_name, role, detachment_id) values
    (poc_b, 't_poc_b', 'Poc_b Test', 'poc', 1), (poc_two, 't_poc_two', 'Poc_two Test', 'poc', det2);
  insert into public.events (id, detachment_id, name, kind, event_date) values
    (e5, 1, 'LLAB 9', 'LLAB', '2030-01-23'), (e6, det2, 'LLAB 9', 'LLAB', '2030-01-23');
  insert into public.opords (detachment_id, number, week_start, published) values (1, 97, '2030-01-21', true) returning id into op3;
  insert into public.opords (detachment_id, number, week_start, published) values (det2, 97, '2030-01-21', true) returning id into op4;
  insert into public.opord_events (opord_id, name, kind, event_date, event_id) values (op3, 'LLAB 9', 'LLAB', '2030-01-23', e5) returning id into oe3;
  insert into public.opord_events (opord_id, name, kind, event_date, event_id) values (op4, 'LLAB 9', 'LLAB', '2030-01-23', e6) returning id into oe4;
  -- setting up an event's Form 2s
  m := pg_temp.try(poc, format('insert into public.form2_plans (opord_event_id, required) values (%L, %L)', oe3, '{P1}'));
  perform pg_temp.ok(m like '%row-level security%', 'a POC who isn''t a setter cannot set up an event''s Form 2s');
  m := pg_temp.try(poc, format('insert into public.form2_setters (detachment_id, profile_id) values (1, %L)', poc));
  perform pg_temp.ok(m like '%row-level security%', 'or make themself a setter');
  m := pg_temp.try(cadre, format('insert into public.form2_setters (detachment_id, profile_id) values (%s, %L)', det2, poc_two));
  perform pg_temp.ok(m like '%row-level security%', 'cadre cannot pick setters in another detachment');
  m := pg_temp.try(cadre, format('insert into public.form2_setters (detachment_id, profile_id) values (1, %L)', poc));
  perform pg_temp.ok(m is null and (select added_by from public.form2_setters where detachment_id = 1 and profile_id = poc) = cadre, 'cadre pick a POC as a setter');
  m := pg_temp.try(poc, format('insert into public.form2_plans (opord_event_id, required, situation) values (%L, %L, %L)', oe3, '{C3,P1,P1}', 'Lead the flight through the obstacle course.'));
  perform pg_temp.ok(m is null and (select array_to_string(required, ',') || '|' || updated_by from public.form2_plans where opord_event_id = oe3) = 'P1,C3|' || poc,
    'the setter sets up LLAB 9: each competency once, in form order (' || coalesce(m, 'ok') || ')');
  m := pg_temp.try(poc, format('update public.form2_plans set required = %L where opord_event_id = %L', '{P1,Z9}', oe3));
  perform pg_temp.ok(m = 'Z9 is not a Form 2 competency.', 'a code that isn''t one of the 25 is refused');
  m := pg_temp.try(cadre, format('insert into public.form2_plans (opord_event_id, required, situation) values (%L, %L, %L) on conflict (opord_event_id) do update set required = excluded.required, situation = excluded.situation',
    oe3, '{C3,P1}', 'Brief the flight, then lead it through the obstacle course.'));
  perform pg_temp.ok(m is null and (select array_to_string(required, ',') || '|' || updated_by from public.form2_plans where opord_event_id = oe3) = 'P1,C3|' || cadre,
    'cadre can set up an event too, saved the way the page saves it (' || coalesce(m, 'ok') || ')');
  insert into public.form2_setters (detachment_id, profile_id) values (det2, poc_two);
  m := pg_temp.try(poc_two, format('insert into public.form2_plans (opord_event_id, required) values (%L, %L)', oe4, '{W1}'));
  perform pg_temp.ok(m is null, 'a det 2 setter sets up det 2''s LLAB 9 (' || coalesce(m, 'ok') || ')');
  m := pg_temp.try(poc_two, format('insert into public.form2_plans (opord_event_id, required) values (%L, %L)', oe3, '{W2}'));
  perform pg_temp.ok(m like '%row-level security%', 'but not det 1''s');
  m := pg_temp.try(poc_two, format('update public.form2_plans set required = %L where opord_event_id = %L', '{W2}', oe3));
  m := coalesce(m, pg_temp.try(poc_two, format('delete from public.form2_plans where opord_event_id = %L', oe3)));
  perform pg_temp.ok(m is null and (select array_to_string(required, ',') from public.form2_plans where opord_event_id = oe3) = 'P1,C3', 'nor change or delete it');
  perform pg_temp.ok(pg_temp.val(poc_b, format('select string_agg(opord_event_id::text, '','') from public.form2_plans where opord_event_id in (%L, %L)', oe3, oe4)) = oe3::text
    and pg_temp.val(gmc, 'select count(*) from public.form2_plans') = '0', 'staff read their own detachment''s setups, setters or not; cadets read none');
  -- filing Form 2s
  f1 := pg_temp.val(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, event_label, assessor_label, required, marks, comments, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L, %L, %L, %L) returning id',
    a1, e5, ' ', 'C/Lt Col Roe, Alex', '{W5}', '{"P1": 1, "P2": 1, "C3": -1, "W1": 0}', '{"C3": "  Talked over the team.  ", "W4": "Not marked."}', '{"live": "P", "lift": "P", "elevate": "F"}'))::uuid;
  perform pg_temp.ok((select score from public.form2s where id = f1) = 0, 'a POC files a Form 2 on a GMC: two +1s in Professionalism and a -1 in Communication score 0');
  perform pg_temp.ok((select array_to_string(required, ',') from public.form2s where id = f1) = 'P1,C3', 'what it has to score comes from the event''s setup, whatever the page sends');
  perform pg_temp.ok((select marks = '{"P1": 1, "P2": 1, "C3": -1}' and comments = '{"C3": "Talked over the team."}' from public.form2s where id = f1),
    'blank marks are dropped, and comments kept only on marked competencies, trimmed');
  perform pg_temp.ok((select event_label || '|' || assess_date || '|' || assessor_id || '|' || (loc ->> 'elevate') from public.form2s where id = f1) = 'LLAB 9|2030-01-23|' || poc || '|F',
    'the event''s name and date fill in, and it''s filed under the POC');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a6, e5, 'X', '{"W1": 1}'));
  perform pg_temp.ok(m = 'Score P1 and C3: required at this event.', 'leaving out what the event requires is refused');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, comments) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": -1, "W2": -1}', '{"C3": "   "}'));
  perform pg_temp.ok(m = 'Say why for the -1 on C3 and W2.', 'so is a -1 without a comment');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": 1, "Q9": 1}'));
  perform pg_temp.ok(m = 'Q9 is not a Form 2 competency.', 'so is a competency the form doesn''t have');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 2, "C3": 1}'));
  perform pg_temp.ok(m = 'Mark P1 as +1 or -1, or leave it blank.', 'and a mark of 2');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": 1}', '{"live": "X"}'));
  perform pg_temp.ok(m = 'Mark Leader of Character P (pass) or F (fail).', 'Leader of Character takes P or F');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": 1}', '{"honor": "P"}'));
  perform pg_temp.ok(m = 'Leader of Character is marked on Live Honorably, Lift Others and Elevate Performance only.', 'on its three lines only');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": 1}'));
  perform pg_temp.ok(m = 'Mark Leader of character pass or fail: Live Honorably, Lift Others and Elevate Performance.', 'Leader of Character is required');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": 1}', '{"live": "F", "lift": "", "elevate": null}'));
  perform pg_temp.ok(m = 'Mark Leader of character pass or fail: Lift Others and Elevate Performance.', 'on all three lines: a blank one is refused');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, assessor_label, event_label, assess_date) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, current_date)', a6, 'X', 'LLAB 9'));
  perform pg_temp.ok(m = 'Pick the OPORD event this Form 2 is for.', 'a Form 2 needs an event');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a6, e3, 'X', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m like '%row-level security%', 'an event that isn''t on an OPORD cannot have Form 2s');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a1, e6, 'X', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m like '%row-level security%', 'nor can another detachment''s event');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a4, e6, 'X', '{"W1": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m like '%row-level security%', 'and a POC cannot file on another detachment''s cadet');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a5, e5, 'X', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m like '%row-level security%', 'a POC cannot file a Form 2 on a POC cadet');
  f2 := pg_temp.val(cadre, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L) returning id', a5, e5, 'Maj Cadre', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'))::uuid;
  perform pg_temp.ok((select score from public.form2s where id = f2) = 2, 'cadre can');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L), (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)',
    a6, e5, 'C/Lt Col Roe, Alex', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}', '00000000-0000-0000-0000-0000000000a3', e5, '', '{"P1": -1, "C3": -1, "M2": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m = 'Say why for the -1 on P1 and C3.', 'every row is checked');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L), (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)',
    a6, e5, 'C/Lt Col Roe, Alex', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}', '00000000-0000-0000-0000-0000000000a3', e5, '', '{"P1": 1, "C3": 1, "M2": -1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m = 'Say why for the -1 on M2.', 'including ones the event doesn''t require');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L), (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)',
    a6, e5, 'C/Lt Col Roe, Alex', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}', '00000000-0000-0000-0000-0000000000a3', e5, '', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  f3 := (select id from public.form2s where cadet_id = a6);
  perform pg_temp.ok(m is null and f3 is not null and (select assessor_label from public.form2s where cadet_id = '00000000-0000-0000-0000-0000000000a3') = 'Poc Test',
    'a blank assessor name fills in from the account (' || coalesce(m, 'ok') || ')');
  -- Part A: every box filled in, from the site (the instructions: all sections in part A and B are completed)
  m := pg_temp.try(poc, format('insert into public.form2s (cadet_id, event_id, assessor_label, marks, loc) values (%L, %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m = 'Fill in Part A: Flight Instructor Name, Class Number/Flight Number, USAF or USSF, BC or BCL and Situation.', 'Part A left empty is refused');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (%L, %L, %L, %L, %L, %L, %L, %L, %L, %L)',
    '  ', 'AS100 / Alpha', 'USSF', 'Lower', 'Drill.', a6, e5, 'X', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m = 'Fill in Part A: Flight Instructor Name and BC or BCL.', 'a blank name is empty, and the class is BC or BCL now (Lower and Upper were the old form''s)');
  m := pg_temp.try(poc, format('update public.form2s set situation = %L where id = %L', ' ', f1));
  perform pg_temp.ok(m = 'Fill in Part A: Situation.', 'an edit cannot empty a Part A box');
  insert into public.form2s (cadet_id, event_id, assessor_label, class_level, marks, loc) values (a6, e5, 'Old form', 'Upper', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}');
  perform pg_temp.ok((select class_level || '|' || coalesce(situation, 'none') from public.form2s where assessor_label = 'Old form') = 'Upper|none',
    'the SQL Editor isn''t held to Part A, and an older Form 2 keeps its Lower or Upper');
  delete from public.form2s where assessor_label = 'Old form';
  -- who reads them
  perform pg_temp.ok(pg_temp.val(gmc, 'select string_agg(id::text, '','') from public.form2s') = f1::text, 'a GMC cadet reads their own Form 2 and no one else''s');
  perform pg_temp.ok(pg_temp.val(pend, 'select count(*) from public.form2s') = '0', 'a pending account reads none, even about its roster row');
  perform pg_temp.ok(pg_temp.val(poc_b, format('select count(*) from public.form2s where id in (%L, %L, %L)', f1, f2, f3)) = '2'
    and pg_temp.val(cadre, format('select count(*) from public.form2s where id in (%L, %L, %L)', f1, f2, f3)) = '3', 'POC read GMC cadets'' Form 2s; cadre read POC cadets'' too');
  perform pg_temp.ok(pg_temp.val(poc_two, 'select count(*) from public.form2s') = '0', 'another detachment''s staff read none');
  m := pg_temp.try(gmc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks, loc) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L, %L)', a1, e5, 'Me', '{"P1": 1, "C3": 1}', '{"live": "P", "lift": "P", "elevate": "P"}'));
  perform pg_temp.ok(m like '%row-level security%', 'a GMC cadet cannot file one');
  m := pg_temp.try(gmc, format('update public.form2s set execution = %L, marks = %L', 'changed', '{"P1": 1, "C3": 1}'));
  m := coalesce(m, pg_temp.try(gmc, 'delete from public.form2s'));
  perform pg_temp.ok(m is null and not exists (select 1 from public.form2s where execution = 'changed') and (select score from public.form2s where id = f1) = 0,
    'or change or delete their own');
  -- who changes them
  m := pg_temp.try(poc_b, format('update public.form2s set execution = %L where id = %L', 'Not mine.', f1));
  m := coalesce(m, pg_temp.try(poc_b, format('delete from public.form2s where id = %L', f1)));
  perform pg_temp.ok(m is null and (select execution is null from public.form2s where id = f1), 'another POC cannot change or delete it');
  m := pg_temp.try(poc, format('update public.form2s set cadet_id = %L, event_id = %L, required = %L, created_at = %L, assessor_id = %L, marks = %L, comments = %L where id = %L',
    a6, e1, '{W1}', '2001-01-01', cadre, '{"P1": 1, "C1": 1, "C3": 1, "W1": 1, "L1": 1, "L2": -1, "M1": -1}', '{"L2": "Froze at the wall.", "M1": "Lost the map."}', f1));
  perform pg_temp.ok(m is null and (select cadet_id = a1 and event_id = e5 and required = '{P1,C3}' and created_at > '2001-01-02' and assessor_id = poc from public.form2s where id = f1),
    'the assessor''s edit cannot move it to another cadet or event, change what it had to score, or hand it to someone else (' || coalesce(m, 'ok') || ')');
  perform pg_temp.ok((select score from public.form2s where id = f1) = 2, 'the score is worked out again: +1, +1, +1, 0 for a +1 and a -1, and -1 make 2');
  m := pg_temp.try(poc, format('update public.form2s set marks = marks - %L where id = %L', 'C3', f1));
  perform pg_temp.ok(m = 'Score C3: required at this event.', 'an edit still has to score what the event required');
  m := pg_temp.try(poc, format('update public.form2s set loc = loc - %L where id = %L', 'lift', f1));
  perform pg_temp.ok(m = 'Mark Leader of character pass or fail: Lift Others.', 'or leave a Leader of Character line blank');
  m := pg_temp.try(cadre, format('update public.form2s set execution = %L, assessor_id = %L where id = %L', 'Strong brief.', poc_b, f3));
  m := coalesce(m, pg_temp.try(poc_b, format('update public.form2s set other = %L where id = %L', 'Day 2', f3)));
  perform pg_temp.ok(m is null and (select execution || '|' || assessor_id || '|' || other from public.form2s where id = f3) = 'Strong brief.|' || poc_b || '|Day 2',
    'cadre can change it, and hand it to another assessor, who can then change it');
  m := pg_temp.try(cadre, format('delete from public.form2s where id = %L', f2));
  perform pg_temp.ok(m is null and not exists (select 1 from public.form2s where id = f2), 'cadre can delete one');
  -- the setup changes, the Form 2s already filed don't
  m := pg_temp.try(poc, format('update public.form2_plans set required = %L where opord_event_id = %L', '{W1}', oe3));
  perform pg_temp.ok(m is null and (select array_to_string(required, ',') from public.form2s where id = f1) = 'P1,C3', 'changing the setup later doesn''t change Form 2s already filed');
  m := pg_temp.try(poc, format('insert into public.form2s (instructor_label, class_flight, service, class_level, situation, cadet_id, event_id, assessor_label, marks) values (''Capt Flt, Ann'', ''AS100 / Alpha'', ''USAF'', ''BC'', ''Reaction course, station 3.'', %L, %L, %L, %L)', a6, e5, 'X', '{"P1": 1}'));
  perform pg_temp.ok(m = 'Score W1: required at this event.', 'new ones follow the new setup');
  m := pg_temp.try(poc, format('delete from public.form2_setters where detachment_id = 1 and profile_id = %L', poc));
  perform pg_temp.ok(m is null and exists (select 1 from public.form2_setters where detachment_id = 1 and profile_id = poc), 'a setter cannot take themself off the list');
  m := pg_temp.try(cadre, format('delete from public.form2_setters where detachment_id = 1 and profile_id = %L', poc));
  m := coalesce(m, pg_temp.try(poc, format('update public.form2_plans set required = %L where opord_event_id = %L', '{M5}', oe3)));
  perform pg_temp.ok(m is null and (select array_to_string(required, ',') from public.form2_plans where opord_event_id = oe3) = 'W1', 'once cadre take them off, they cannot change the setup');
  -- evaluations, and deleting the attendance event
  m := pg_temp.try(poc, format('insert into public.evaluations (cadet_id, evaluator_label, eval_date, event_id, event_label) values (%L, %L, %L, %L, %L)', a1, 'Ev9', '2030-01-23', e5, 'LLAB 9'));
  perform pg_temp.ok(m is null and (select event_id from public.evaluations where evaluator_label = 'Ev9') = e5, 'an evaluation can be tied to an event (' || coalesce(m, 'ok') || ')');
  m := pg_temp.try(cadre, format('delete from public.events where id = %L', e5));
  perform pg_temp.ok(m is null and (select event_id is null and event_label = 'LLAB 9' and score = 2 from public.form2s where id = f1)
    and (select event_id is null from public.evaluations where evaluator_label = 'Ev9'),
    'deleting the attendance event keeps its Form 2s, under the event''s name, and its evaluations (' || coalesce(m, 'ok') || ')');
  perform pg_temp.ok(not has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete'), 'anon has no access to ' || t)
    from unnest(array['form2_setters', 'form2_plans', 'form2s']) t;
  -- deleting a semester and everything dated in it (Det T2: Fall 2030, Spring 2031, Fall 2031)
  declare j jsonb; sp_ev uuid := gen_random_uuid(); f_ev uuid := gen_random_uuid(); fl_ev uuid := gen_random_uuid(); begin
    insert into public.det_settings (detachment_id, data) values (det2, '{"terms": [{"name": "Fall 2030", "start": "2030-08-20"}, {"name": "Spring 2031", "start": "2031-01-10"}, {"name": "Fall 2031", "start": "2031-08-20"}], "pfa_pass": 70}')
      on conflict (detachment_id) do update set data = excluded.data;
    insert into public.events (id, detachment_id, event_date, name) values (sp_ev, det2, '2031-01-10', 'Spring PT'), (f_ev, det2, '2031-01-09', 'Fall PT'), (fl_ev, det2, '2031-08-20', 'Next fall PT');
    insert into public.attendance (event_id, cadet_id, status) values (sp_ev, a4, 'present'), (f_ev, a4, 'present');
    insert into public.events (detachment_id, event_date, name) values (1, '2031-02-01', 'Other det, same dates');
    insert into public.schedule_items (detachment_id, event_date, name) values (det2, '2031-03-01', 'Spring item'), (det2, null, 'Undated item');
    insert into public.opords (detachment_id, week_start, number) values (det2, '2031-02-03', 4), (det2, '2030-09-01', 1);
    insert into public.evaluations (cadet_id, eval_date, evaluator_label) values (a4, '2031-02-02', 'SemEv'), (a4, '2030-10-02', 'SemEvFall');
    insert into public.inspections (cadet_id, inspection_date, uniform, score, passed, inspector_label) values (a4, '2031-04-01', 'ocp', 90, true, 'Insp');
    insert into public.discipline (cadet_id, incident_date, reason, action) values (a4, '2031-05-01', 'Late', 'LOC');
    insert into public.pfa_tests (detachment_id, test_date, name) values (det2, '2031-03-15', 'Spring PFRA');
    insert into public.tasks (detachment_id, title, due) values (det2, 'Spring suspense', '2031-02-10'), (det2, 'Undated', null);
    insert into public.ranking_cycles (detachment_id, name, term, population) values (det2, 'Spring ranks', ' spring 2031', 'GMC'), (det2, 'Fall ranks', 'Fall 2030', 'GMC');
    m := pg_temp.try(a_one, format('select public.delete_semester(%s, %L, false)', det2, '2031-01-10'));
    perform pg_temp.ok(m = 'Only an admin can delete a semester.', 'an admin of another detachment cannot delete a semester');
    m := pg_temp.try(cadre, format('select public.delete_semester(%s, %L, true)', 1, '2031-01-10'));
    perform pg_temp.ok(m = 'Only an admin can delete a semester.', 'cadre cannot, even to count');
    m := pg_temp.try(a_two, format('select public.delete_semester(%s, %L, true)', det2, '2031-01-11'));
    perform pg_temp.ok(m = 'That semester isn''t on the list any more. Reload the page.', 'a start that isn''t a semester is refused');
    j := pg_temp.val(a_two, format('select public.delete_semester(%s, %L, true)', det2, '2031-01-10'))::jsonb;
    perform pg_temp.ok(j @> '{"events": 1, "attendance": 1, "opords": 1, "schedule_items": 1, "evaluations": 1, "inspections": 1, "discipline": 1, "pfa_tests": 1, "tasks": 1, "ranking_cycles": 1, "name": "Spring 2031", "from": "2031-01-10", "to": "2031-08-20"}'
      and exists (select 1 from public.events where id = sp_ev), 'a dry run counts what is dated in the semester, and deletes nothing (' || j::text || ')');
    j := pg_temp.val(a_two, format('select public.delete_semester(%s, %L, false)', det2, '2031-01-10'))::jsonb;
    perform pg_temp.ok(j ->> 'events' = '1' and not exists (select 1 from public.events where id = sp_ev) and not exists (select 1 from public.attendance where event_id = sp_ev)
      and not exists (select 1 from public.schedule_items where name = 'Spring item') and not exists (select 1 from public.opords where detachment_id = det2 and number = 4)
      and not exists (select 1 from public.evaluations where evaluator_label = 'SemEv') and not exists (select 1 from public.inspections where inspector_label = 'Insp')
      and not exists (select 1 from public.discipline where cadet_id = a4) and not exists (select 1 from public.pfa_tests where name = 'Spring PFRA')
      and not exists (select 1 from public.tasks where title = 'Spring suspense') and not exists (select 1 from public.ranking_cycles where name = 'Spring ranks'),
      'deleting it removes everything dated in it');
    perform pg_temp.ok(exists (select 1 from public.events where id = f_ev) and exists (select 1 from public.attendance where event_id = f_ev) and exists (select 1 from public.events where id = fl_ev)
      and exists (select 1 from public.events where name = 'Other det, same dates') and exists (select 1 from public.schedule_items where name = 'Undated item')
      and exists (select 1 from public.opords where detachment_id = det2 and number = 1) and exists (select 1 from public.evaluations where evaluator_label = 'SemEvFall')
      and exists (select 1 from public.tasks where title = 'Undated') and exists (select 1 from public.ranking_cycles where name = 'Fall ranks')
      and exists (select 1 from public.cadets where id = a4),
      'and keeps the semesters either side, undated items, cadets and the other detachment');
    perform pg_temp.ok((select string_agg(t ->> 'name', ',') from public.det_settings, jsonb_array_elements(data -> 'terms') t where detachment_id = det2) = 'Fall 2030,Fall 2031'
      and (select data ->> 'pfa_pass' from public.det_settings where detachment_id = det2) = '70', 'it comes off the semester list, and the other settings stay');
    j := pg_temp.val(a_all, format('select public.delete_semester(%s, null, true)', det2))::jsonb;
    perform pg_temp.ok(j ->> 'to' = '2030-08-20' and j ->> 'from' = '-infinity' and j ->> 'name' is null, 'the unnamed semester before the first one runs up to its first day (' || j::text || ')');
    j := pg_temp.val(a_all, format('select public.delete_semester(%s, %L, false)', det2, '2030-08-20'))::jsonb;
    perform pg_temp.ok(j ->> 'events' = '1' and j ->> 'opords' = '1' and j ->> 'ranking_cycles' = '1' and exists (select 1 from public.events where id = fl_ev), 'an admin over every detachment can delete one too (' || j::text || ')');
    perform pg_temp.ok(not has_function_privilege('anon', 'public.delete_semester(int, date, boolean)', 'execute'), 'anon cannot call delete_semester');
  end;
  -- who can change attendance: the attendance office picked on Admin > Settings, and the offices above it
  declare poc_c uuid := app.create_login('t_poc_c', 'password123'); cw uuid; a13 uuid; a11 uuid; a47 uuid; begin
    insert into public.cadets (id, detachment_id, last_name, first_name, as_level, tier) values ('00000000-0000-0000-0000-0000000000a7', 1, 'Tside', 'Fay', 'AS300', 'POC');
    insert into public.profiles (id, username, display_name, role, detachment_id, cadet_id) values (poc_c, 't_poc_c', 'Poc_c Test', 'poc', 1, a5);
    update public.profiles set cadet_id = '00000000-0000-0000-0000-0000000000a7' where id = poc_b;
    insert into public.cadets (id, detachment_id, last_name, first_name, as_level, tier) values ('00000000-0000-0000-0000-0000000000a8', 1, 'Tcc', 'Gus', 'AS400', 'POC');
    update public.profiles set cadet_id = '00000000-0000-0000-0000-0000000000a8' where id = poc;
    insert into public.org_positions (detachment_id, title, holders) values (1, 'Cadet Wing CC', jsonb_build_array(jsonb_build_object('cadet_id', '00000000-0000-0000-0000-0000000000a8', 'label', 'C/Tcc'))) returning id into cw;
    insert into public.org_positions (detachment_id, parent_id, title, holders) values (1, cw, 'A1/3 Operations', '[]') returning id into a13;
    insert into public.org_positions (detachment_id, parent_id, title, holders) values (1, a13, 'A11 Attendance', jsonb_build_array(jsonb_build_object('cadet_id', a5::text, 'label', 'C/Tpoc2'))) returning id into a11;
    insert into public.org_positions (detachment_id, parent_id, title, holders) values (1, cw, 'A4/7 Support', jsonb_build_array(jsonb_build_object('cadet_id', '00000000-0000-0000-0000-0000000000a7', 'label', 'C/Tside'))) returning id into a47;
    delete from public.attendance where event_id = e1 and cadet_id = a1;
    m := pg_temp.try(poc_b, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e1, a1, 'present'));
    perform pg_temp.ok(m is null, 'while no attendance office is picked, any POC can take attendance (' || coalesce(m, 'ok') || ')');
    update public.det_settings set data = data || jsonb_build_object('attendance_office', jsonb_build_object('box', a11::text, 'title', 'A11 Attendance')) where detachment_id = 1;
    insert into public.det_settings (detachment_id, data) select 1, jsonb_build_object('attendance_office', jsonb_build_object('box', a11::text, 'title', 'A11 Attendance'))
      where not exists (select 1 from public.det_settings where detachment_id = 1);
    m := pg_temp.try(poc_b, format('update public.attendance set status = %L where event_id = %L and cadet_id = %L', 'unexcused', e1, a1));
    perform pg_temp.ok((select status::text from public.attendance where event_id = e1 and cadet_id = a1) = 'present', 'with an office picked, a POC outside its chain can''t change a mark');
    m := pg_temp.try(poc_b, format('update public.attendance set note = %L where event_id = %L and cadet_id = %L', 'x', e1, a1));
    m := coalesce(m, pg_temp.try(poc_b, format('delete from public.attendance where event_id = %L and cadet_id = %L', e1, a1)));
    perform pg_temp.ok((select note is null from public.attendance where event_id = e1 and cadet_id = a1), 'or its note, or delete it');
    m := pg_temp.try(poc_b, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e1, '00000000-0000-0000-0000-0000000000a7', 'present'));
    perform pg_temp.ok(m like '%row-level security%', 'or add one (' || coalesce(m, 'ok') || ')');
    m := pg_temp.try(poc_c, format('update public.attendance set status = %L, note = %L where event_id = %L and cadet_id = %L', 'late', 'Arrived 0612', e1, a1));
    perform pg_temp.ok(m is null and (select status::text || note from public.attendance where event_id = e1 and cadet_id = a1) = 'lateArrived 0612', 'the POC in the attendance office can');
    m := pg_temp.try(poc, format('update public.attendance set status = %L where event_id = %L and cadet_id = %L', 'excused', e1, a1));
    perform pg_temp.ok(m is null and (select status::text from public.attendance where event_id = e1 and cadet_id = a1) = 'excused', 'so can a POC above it in the chain (CW/CC, two levels up)');
    m := pg_temp.try(cadre, format('update public.attendance set status = %L where event_id = %L and cadet_id = %L', 'present', e1, a1));
    m := coalesce(m, pg_temp.try(a_one, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L)', e1, '00000000-0000-0000-0000-0000000000a7', 'present')));
    perform pg_temp.ok(m is null and (select status::text from public.attendance where event_id = e1 and cadet_id = a1) = 'present' and exists (select 1 from public.attendance where event_id = e1 and cadet_id = '00000000-0000-0000-0000-0000000000a7'), 'cadre and admins always can');
    perform pg_temp.ok(pg_temp.val(poc_b, 'select app.attendance_ok(1)::text') = 'false' and pg_temp.val(poc_c, 'select app.attendance_ok(1)::text') = 'true'
      and pg_temp.val(gmc, 'select app.attendance_ok(1)::text') = 'false', 'app.attendance_ok answers the same for the page to show');
    perform pg_temp.ok(pg_temp.val(poc_b, format('select count(*) from public.attendance where event_id = %L', e1))::int >= 2, 'a POC outside the chain can still see attendance');
    -- with an office picked, flight commanders keep their own flight, and the week's flight attendance takers theirs
    insert into public.flights (detachment_id, name, commander_id) values (1, 'Bravo', poc_b) on conflict (detachment_id, name) do update set commander_id = excluded.commander_id;
    m := pg_temp.try(poc_b, format('update public.attendance set status = %L where event_id = %L and cadet_id = %L', 'late', e1, a1));
    perform pg_temp.ok(m is null and (select status::text from public.attendance where event_id = e1 and cadet_id = a1) = 'late', 'a POC flight commander outside the chain still changes their own flight''s marks (' || coalesce(m, 'ok') || ')');
    m := pg_temp.try(poc_b, format('insert into public.attendance (event_id, cadet_id, status) values (%L, %L, %L) on conflict (event_id, cadet_id) do update set status = excluded.status', e1, a5, 'unexcused'));
    perform pg_temp.ok(m like '%row-level security%' and (select status::text from public.attendance where event_id = e1 and cadet_id = a5) is distinct from 'unexcused', 'but not another flight''s (' || coalesce(m, 'ok') || ')');
    m := pg_temp.try(gmc, format('update public.attendance set status = %L where event_id = %L and cadet_id = %L', 'present', e1, a6));
    perform pg_temp.ok(m is null and (select status::text from public.attendance where event_id = e1 and cadet_id = a6) = 'present', 'this week''s GMC ACCO still marks their flight (' || coalesce(m, 'ok') || ')');
    -- the chart rebuilt with new ids: the office is found by its name
    update public.det_settings set data = jsonb_set(data, '{attendance_office,box}', to_jsonb(gen_random_uuid()::text)) where detachment_id = 1;
    perform pg_temp.ok(pg_temp.val(poc_c, 'select app.attendance_ok(1)::text') = 'true' and pg_temp.val(poc_b, 'select app.attendance_ok(1)::text') = 'false', 'an office saved before the chart was rebuilt is found by its name');
    update public.det_settings set data = jsonb_set(data, '{attendance_office,title}', '"No such office"') where detachment_id = 1;
    perform pg_temp.ok(pg_temp.val(poc, 'select app.attendance_ok(1)::text') = 'false' and pg_temp.val(cadre, 'select app.attendance_ok(1)::text') = 'true', 'an office that''s gone from the chart leaves it to cadre and admins');
    m := pg_temp.try(poc, format('update public.det_settings set data = data - %L where detachment_id = 1', 'attendance_office'));
    perform pg_temp.ok((select data ? 'attendance_office' from public.det_settings where detachment_id = 1), 'a POC can''t change who the attendance office is');
    update public.det_settings set data = data - 'attendance_office' where detachment_id = 1;
    perform pg_temp.ok(pg_temp.val(poc_b, 'select app.attendance_ok(1)::text') = 'true', 'clearing it gives every POC attendance again');
  end;
  raise notice 'ALL TESTS PASSED';
end $$;

rollback;
