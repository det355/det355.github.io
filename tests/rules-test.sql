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
  raise notice 'ALL TESTS PASSED';
end $$;

rollback;
