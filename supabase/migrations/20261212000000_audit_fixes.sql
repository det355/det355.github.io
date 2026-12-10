-- Tiger HQ update: fixes from the December 2026 code audit. Run once in the Supabase SQL Editor. Safe to run again.
--
--   1. Names can't be faked. Only an admin changes an account's name, and the author of a post, discipline
--      entry, inspection, evaluation or note is always the account that saved it (cadre may file for others).
--   2. Admins manage the detachments they cover. A single-detachment admin can't make, reset, delete or edit
--      accounts elsewhere, or make an all-detachments account. The last active admin stays an admin.
--   3. Accounts still waiting for access get no posts, links or records.
--   4. Rankings. A cycle that hides individual lists from POC really hides them: lists come back without their
--      ids or notes, numbered at random. A closed cycle stays closed, and a list's name and group come from
--      the ranker's account.
--   5. Staff to-dos reach staff only.
--   6. Taskings. Deleting an account or cadet who sent one works again. One whose sender's account was
--      deleted can't be cancelled or reopened by just anyone, and an edit can't remove the greenlight it's
--      waiting on.
--   7. An event's sign-up cap holds when two people take the last spot at once.
--   8. Faster reads of attendance, PFRA results, evaluations, notes, discipline, inspections and the tasking log.
--   9. Directorate names up to 80 characters, like the org chart titles they come from.

-- ---------------------------------------------------------------------
-- 1, 2. Accounts and admins
-- ---------------------------------------------------------------------
-- Does the signed-in account cover every detachment?
create or replace function app.all_dets() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.all_detachments from public.profiles p where p.id = auth.uid() and p.active), false)
$$;

-- May the signed-in admin manage this account? Accounts in the detachments they cover; an all-detachments
-- account only when they cover every detachment too.
create or replace function app.can_manage(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_admin() and exists (select 1 from public.profiles p where p.id = p_user
    and (app.all_dets() or (not p.all_detachments and p.detachment_id is not null and app.in_scope(p.detachment_id))))
$$;

-- A display name shows on posts, sign-ups and greenlights, so only an admin sets it (Admin > Accounts).
-- The site never edits its own profile row: passwords change through sign-in, not this table.
drop policy if exists prof_update_self on public.profiles;
alter policy prof_admin on public.profiles
  using ((select app.is_admin()) and ((select app.all_dets()) or (not all_detachments and app.in_scope(detachment_id))))
  with check ((select app.is_admin()) and ((select app.all_dets()) or (not all_detachments and app.in_scope(detachment_id))));

-- Someone has to be able to manage accounts: the last active admin can't be given another role or turned off.
-- (The SQL Editor still can.)
create or replace function app.keep_an_admin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and old.role = 'admin' and old.active
     and (new.role is distinct from old.role or not new.active)
     and not exists (select 1 from public.profiles p where p.role = 'admin' and p.active and p.id <> old.id) then
    raise exception 'There has to be at least one active admin, so this account stays one.';
  end if;
  return new;
end $$;
drop trigger if exists profiles_keep_admin on public.profiles;
create trigger profiles_keep_admin before update on public.profiles
  for each row execute function app.keep_an_admin();

create or replace function public.admin_create_user(
  p_username text, p_display_name text, p_password text, p_role public.app_role,
  p_detachment int, p_all_detachments boolean default false, p_group text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  if not app.is_admin() then
    raise exception 'Only an admin can create accounts.';
  end if;
  if not app.all_dets()
     and (coalesce(p_all_detachments, false) or p_detachment is null or not app.in_scope(p_detachment)) then
    raise exception 'You can make accounts only for your own detachment.';
  end if;
  uid := app.create_login(lower(trim(p_username)), p_password);
  insert into public.profiles (id, username, display_name, role, detachment_id, all_detachments, staff_group)
  values (uid, lower(trim(p_username)), trim(p_display_name), p_role, p_detachment,
          coalesce(p_all_detachments, false), nullif(trim(p_group), ''));
  return uid;
end $$;

create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Only an admin can reset passwords.';
  end if;
  if not app.can_manage(p_user) then
    raise exception 'That account belongs to another detachment.';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Passwords must be at least 8 characters.';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
end $$;

create or replace function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Only an admin can delete accounts.';
  end if;
  if p_user = auth.uid() then
    raise exception 'You cannot delete your own account.';
  end if;
  if not app.can_manage(p_user) then
    raise exception 'That account belongs to another detachment.';
  end if;
  delete from auth.users where id = p_user;
end $$;

-- Settings and detachment names: an admin changes the ones they cover. New detachments: all-detachments admins.
alter policy settings_write on public.det_settings
  using ((select app.is_admin()) and app.in_scope(detachment_id))
  with check ((select app.is_admin()) and app.in_scope(detachment_id));
alter policy det_admin on public.detachments
  using ((select app.is_admin()) and ((select app.all_dets()) or app.in_scope(id)))
  with check ((select app.is_admin()) and ((select app.all_dets()) or app.in_scope(id)));

-- ---------------------------------------------------------------------
-- 3. Accounts waiting for access
-- ---------------------------------------------------------------------
create or replace function app.my_cadet() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.cadet_id from public.profiles p where p.id = auth.uid() and p.active and p.role <> 'pending'
$$;

create or replace function app.my_tokens() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select array_remove(array[
      'all',
      'user:' || p.id::text,
      case when p.role::text in ('cadre', 'admin') then 'cadre' end,
      case when c.id is not null then lower(c.tier) when p.role::text in ('gmc', 'poc') then p.role::text end,
      case when c.as_level is not null then 'as:' || c.as_level end,
      case when c.squadron is not null then 'sq:' || c.squadron end,
      case when c.flight is not null then 'flt:' || c.flight end,
      case when c.directorate is not null then 'dir:' || c.directorate end
    ], null)
    from public.profiles p left join public.cadets c on c.id = p.cadet_id
    where p.id = auth.uid() and p.active and p.role <> 'pending'), '{}'::text[])
$$;

-- ---------------------------------------------------------------------
-- 4. Rankings
-- ---------------------------------------------------------------------
-- Every submitted list in a cycle (plus your own draft), for the combined ranking. When a cycle hides
-- individual lists from POC, the lists come back as "Ranker 1", "Ranker 2"... in a fresh random order each
-- time, with stand-in ids and without their notes, so they can't be matched to the people who wrote them.
create or replace function public.cycle_results(p_cycle uuid)
returns table (
  submission_id uuid, ranker_label text, group_label text, is_me boolean,
  status text, cadet_id uuid, "position" numeric, note text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reveal boolean;
  salt text := gen_random_uuid()::text;
begin
  if not app.cycle_visible(p_cycle) then
    raise exception 'You do not have access to this ranking cycle.';
  end if;
  select app.is_cadre() or r.show_individual into reveal
    from public.ranking_cycles r where r.id = p_cycle;
  return query
    with subs as (
      select s.*, reveal or coalesce(s.ranker_id = auth.uid(), false) as shown,
             dense_rank() over (order by md5(s.id::text || salt)) as n
      from public.ranking_submissions s
      where s.cycle_id = p_cycle
        and (s.status = 'submitted' or s.ranker_id = auth.uid()))
    select case when s.shown then s.id else md5(s.id::text || salt)::uuid end,
           case when s.shown then s.ranker_label else 'Ranker ' || s.n end,
           s.group_label,
           coalesce(s.ranker_id = auth.uid(), false),
           s.status,
           e.cadet_id, e.position,
           case when s.shown then e.note end
    from subs s
    join public.ranking_entries e on e.submission_id = s.id
    where app.cadet_sensitive_ok(e.cadet_id);
end $$;

-- A list can't be moved into, or kept changing in, a closed cycle; the same goes for its entries.
alter policy sub_update on public.ranking_submissions
  using ((ranker_id = (select auth.uid()) and app.cycle_open_for_me(cycle_id))
         or (ranker_id is null and (select app.is_cadre()) and app.cycle_visible(cycle_id))
         or (select app.is_admin()))
  with check ((ranker_id = (select auth.uid()) and app.cycle_open_for_me(cycle_id))
              or (ranker_id is null and (select app.is_cadre()) and app.cycle_visible(cycle_id))
              or (select app.is_admin()));
alter policy sub_delete on public.ranking_submissions
  using ((ranker_id = (select auth.uid()) and app.cycle_open_for_me(cycle_id))
         or (ranker_id is null and (select app.is_cadre()) and app.cycle_visible(cycle_id))
         or (select app.is_admin()));
alter policy ent_update on public.ranking_entries
  with check (app.cadet_sensitive_ok(cadet_id) and (
    (app.submission_owner(submission_id) = (select auth.uid())
       and app.cycle_open_for_me(app.submission_cycle(submission_id)))
    or (app.submission_owner(submission_id) is null and (select app.is_cadre()))));

-- A ranker's list is named for them and counted in their group (Admin > Accounts), whatever the page sends:
-- the group decides the weight under "Each group equal". Imported lists (no ranker) keep the names they came with.
create or replace function app.sub_labels() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ranker_id is not null then
    select p.display_name,
           coalesce(nullif(p.staff_group, ''), case when p.role in ('cadre', 'admin') then 'Cadre' else p.display_name end)
      into new.ranker_label, new.group_label
      from public.profiles p where p.id = new.ranker_id;
  end if;
  return new;
end $$;
drop trigger if exists sub_labels on public.ranking_submissions;
create trigger sub_labels before insert or update on public.ranking_submissions
  for each row execute function app.sub_labels();

-- ---------------------------------------------------------------------
-- 1. Who wrote it
-- ---------------------------------------------------------------------
-- Discipline, inspections, evaluations and notes are filed under the account that saves them. Cadre may file
-- or keep them under someone else (an import, or fixing a colleague's entry).
alter policy disc_insert on public.discipline
  with check (app.cadet_sensitive_ok(cadet_id) and (entered_by = (select auth.uid()) or (select app.is_cadre())));
alter policy disc_update on public.discipline
  with check (app.cadet_sensitive_ok(cadet_id) and (entered_by = (select auth.uid()) or (select app.is_cadre())));
alter policy insp_insert on public.inspections
  with check (app.cadet_sensitive_ok(cadet_id) and (inspector_id = (select auth.uid()) or (select app.is_cadre())));
alter policy insp_update on public.inspections
  with check (app.cadet_sensitive_ok(cadet_id) and (inspector_id = (select auth.uid()) or (select app.is_cadre())));
alter policy evals_update on public.evaluations
  with check (app.cadet_sensitive_ok(cadet_id) and (evaluator_id = (select auth.uid()) or (select app.is_cadre())));
alter policy notes_update on public.cadet_notes
  with check (app.cadet_sensitive_ok(cadet_id) and (author_id = (select auth.uid()) or (select app.is_cadre())));

-- A post's author is the account that posted it, staff included, and an edit doesn't change it.
-- (Not security definer: current_user has to be the caller's role for the check below to work.)
create or replace function app.tasks_author() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
    new.author_name := old.author_name;
  else
    new.created_by := auth.uid();
    new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 5. Staff to-dos reach staff only
-- ---------------------------------------------------------------------
create or replace function app.task_visible(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and app.in_scope(x.detachment_id)
    and (app.is_staff() or (x.kind <> 'todo' and (x.created_by = auth.uid() or x.audience && app.my_tokens()))))
$$;
-- The same rule written out, so a page of posts checks the account once rather than once per post.
drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select to authenticated
  using (app.in_scope(detachment_id) and ((select app.is_staff())
    or (kind <> 'todo' and (created_by = (select auth.uid()) or audience && (select app.my_tokens())))));

-- ---------------------------------------------------------------------
-- 6. Taskings
-- ---------------------------------------------------------------------
-- Deleting an account or a roster cadet who sent a tasking used to fail: the database clears them from it,
-- and this guard put them back. Now it leaves the database's own changes alone, and an edit can't remove
-- the step it's waiting on (unchanged apart from the first check and the one at the end).
create or replace function app.taskings_guard() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  -- The SQL Editor, and the database itself clearing a deleted account or cadet, aren't edits.
  if current_setting('app.tasking_rpc', true) = 'on' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.from_profile := auth.uid();
    if new.status not in ('draft', 'assigned') then new.status := 'assigned'; end if;
    new.step := 0;
    new.closed_at := null;
    new.route := (select coalesce(jsonb_agg((s - 'at' - 'by' - 'note') || '{"state":"pending"}'::jsonb order by i), '[]'::jsonb)
                  from jsonb_array_elements(new.route) with ordinality r(s, i));
    new.assignees := (select coalesce(jsonb_agg(a - 'accepted_at' - 'declined_at' order by i), '[]'::jsonb)
                      from jsonb_array_elements(new.assignees) with ordinality x(a, i));
    return new;
  end if;
  if old.status in ('approved', 'cancelled') then
    raise exception 'It''s %. Reopen it to make changes.', old.status;
  end if;
  if old.kind = 'rff' and old.status = 'in_review' then
    raise exception 'It''s out for approval. It can be changed once it''s sent back (or reopened after it''s approved).';
  end if;
  new.status := old.status; new.step := old.step; new.closed_at := old.closed_at; new.kind := old.kind;
  new.from_profile := old.from_profile; new.detachment_id := old.detachment_id; new.created_at := old.created_at;
  -- Steps someone has already greenlit (or sent back) stay exactly as they were, in place.
  if exists (select 1 from jsonb_array_elements(old.route) with ordinality o(s, i)
             where coalesce(o.s->>'state', 'pending') <> 'pending'
               and (new.route -> (o.i::int - 1)) is distinct from o.s) then
    raise exception 'A step that''s already been greenlit or sent back can''t be changed.';
  end if;
  new.route := (select coalesce(jsonb_agg(
      case when (old.route -> (i::int - 1)) = s and coalesce(s->>'state', 'pending') <> 'pending' then s
           else (s - 'at' - 'by' - 'note') || '{"state":"pending"}'::jsonb end order by i), '[]'::jsonb)
    from jsonb_array_elements(new.route) with ordinality r(s, i));
  -- Acceptances carry over for the same person while their part is unchanged (sig).
  new.assignees := (select coalesce(jsonb_agg(
      case when o.a is not null and (o.a->>'sig') is not distinct from (n.a->>'sig')
           then (n.a - 'accepted_at' - 'declined_at')
                || jsonb_strip_nulls(jsonb_build_object('accepted_at', o.a->'accepted_at', 'declined_at', o.a->'declined_at'))
           else n.a - 'accepted_at' - 'declined_at' end order by n.i), '[]'::jsonb)
    from jsonb_array_elements(new.assignees) with ordinality n(a, i)
    left join lateral (select x as a from jsonb_array_elements(old.assignees) x
                       where x->>'cadet_id' = n.a->>'cadet_id' limit 1) o on true);
  -- Out for greenlights, the step it's waiting on has to stay: without it no one could greenlight it.
  if new.status = 'in_review' and coalesce(new.route -> new.step ->> 'state', '') <> 'pending' then
    raise exception 'It''s waiting on greenlight %, so keep at least % steps. To start the greenlights over, cancel it, then reopen it.', new.step + 1, new.step + 1;
  end if;
  return new;
end $$;

create or replace function app.taskings_logger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Nothing to log when nothing it says has changed, like the database clearing a deleted account or cadet from it.
  if current_setting('app.tasking_rpc', true) = 'on'
     or (tg_op = 'UPDATE' and to_jsonb(new) - 'from_profile' - 'from_cadet' - 'updated_at'
                            = to_jsonb(old) - 'from_profile' - 'from_cadet' - 'updated_at') then
    return null;
  end if;
  insert into public.tasking_log (tasking_id, profile_id, who, action)
  values (new.id, auth.uid(), app.my_name(), case when tg_op = 'INSERT' then 'created' else 'edited' end);
  return null;
end $$;

-- A tasking whose sender's account is gone has no owner: only cadre can cancel, reopen or send it
-- (unchanged apart from the owner line).
create or replace function public.tasking_act(p_id uuid, p_action text, p_note text default null, p_link text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t public.taskings%rowtype;
  me uuid := app.my_cadet();
  who text := app.my_name();
  cadre boolean := app.is_cadre();
  owner boolean;
  assignee boolean;
  cur jsonb;
  lbl text;
  nxt int;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  link text := nullif(btrim(coalesce(p_link, '')), '');
  logged text;
begin
  select * into t from public.taskings where id = p_id for update;
  if not found or not app.tasking_visible(p_id) then
    raise exception 'That tasking isn''t there anymore.';
  end if;
  perform set_config('app.tasking_rpc', 'on', true);
  owner := coalesce(t.from_profile = auth.uid(), false);
  assignee := me is not null and t.assignees @> jsonb_build_array(jsonb_build_object('cadet_id', me::text));
  cur := case when t.status = 'in_review' and t.step < jsonb_array_length(t.route) then t.route -> t.step end;
  lbl := cur->>'label';

  if p_action = 'accept' then
    if not assignee or t.status not in ('assigned', 'in_progress', 'returned') then
      raise exception 'There''s nothing here for you to accept.';
    end if;
    t.assignees := (select jsonb_agg(case when a->>'cadet_id' = me::text
        then (a - 'declined_at') || jsonb_build_object('accepted_at', now()) else a end order by i)
      from jsonb_array_elements(t.assignees) with ordinality x(a, i));
    if t.kind = 'task' and t.status = 'assigned' then
      t.status := 'in_progress';
    end if;
    logged := 'accepted';
  elsif p_action = 'decline' then
    if not assignee or t.status not in ('assigned', 'in_progress') then
      raise exception 'There''s nothing here for you to decline.';
    end if;
    if note is null then raise exception 'Say why, so they can sort it out.'; end if;
    t.assignees := (select jsonb_agg(case when a->>'cadet_id' = me::text
        then (a - 'accepted_at') || jsonb_build_object('declined_at', now()) else a end order by i)
      from jsonb_array_elements(t.assignees) with ordinality x(a, i));
    t.status := case when t.kind = 'rff' then 'returned' else 'declined' end;
    logged := 'declined';
  elsif p_action = 'submit' then
    if t.kind = 'task' then
      if not (assignee or cadre) or t.status not in ('assigned', 'in_progress', 'returned') then
        raise exception 'This isn''t yours to submit.';
      end if;
      if assignee then
        t.assignees := (select jsonb_agg(case when a->>'cadet_id' = me::text and a->>'accepted_at' is null
            then (a - 'declined_at') || jsonb_build_object('accepted_at', now()) else a end order by i)
          from jsonb_array_elements(t.assignees) with ordinality x(a, i));
      end if;
      if link is not null then
        if link !~* '^https?://' then raise exception 'Links start with https://'; end if;
        t.link := left(link, 1000);
      end if;
      logged := 'submitted';
    else
      if not (owner or cadre) or t.status not in ('draft', 'returned', 'assigned') then
        raise exception 'Only whoever wrote this RFF can send it.';
      end if;
      if jsonb_array_length(t.assignees) = 0 and jsonb_array_length(t.route) = 0 then
        raise exception 'Add someone to it first.';
      end if;
      logged := 'sent';
    end if;
    -- Steps that sent it back are waiting again.
    t.route := (select coalesce(jsonb_agg(case when s->>'state' = 'returned'
        then (s - 'at' - 'by' - 'note') || '{"state":"pending"}'::jsonb else s end order by i), '[]'::jsonb)
      from jsonb_array_elements(t.route) with ordinality r(s, i));
    if t.kind = 'rff' then
      t.assignees := (select coalesce(jsonb_agg(a - 'declined_at' order by i), '[]'::jsonb)
        from jsonb_array_elements(t.assignees) with ordinality x(a, i));
      t.status := 'assigned';
    else
      t.status := 'in_review';
    end if;
  elsif p_action = 'approve' then
    if cur is null or not (app.on_step(cur) or cadre) then raise exception 'It isn''t waiting on you.'; end if;
    t.route := jsonb_set(t.route, array[t.step::text],
      (cur - 'note') || jsonb_strip_nulls(jsonb_build_object('state', 'approved', 'at', now(), 'by', who, 'note', note)));
    logged := 'approved';
  elsif p_action = 'return' then
    if cur is null or not (app.on_step(cur) or cadre) then raise exception 'It isn''t waiting on you.'; end if;
    if note is null then raise exception 'Add a note saying what to fix.'; end if;
    t.route := jsonb_set(t.route, array[t.step::text],
      cur || jsonb_build_object('state', 'returned', 'at', now(), 'by', who, 'note', note));
    t.status := 'returned';
    logged := 'returned';
  elsif p_action = 'note' then
    if note is null then raise exception 'Write a note first.'; end if;
    logged := 'note';
  elsif p_action = 'cancel' then
    if not (owner or cadre) then raise exception 'Only whoever sent it, or cadre, can cancel it.'; end if;
    if t.status in ('approved', 'cancelled') then raise exception 'It''s already %.', t.status; end if;
    t.status := 'cancelled';
    t.closed_at := now();
    logged := 'cancelled';
  elsif p_action = 'reopen' then
    if not (owner or cadre) or t.status not in ('approved', 'cancelled', 'declined') then
      raise exception 'It can''t be reopened.';
    end if;
    t.route := (select coalesce(jsonb_agg((s - 'at' - 'by' - 'note') || '{"state":"pending"}'::jsonb order by i), '[]'::jsonb)
      from jsonb_array_elements(t.route) with ordinality r(s, i));
    t.step := 0;
    t.closed_at := null;
    t.assignees := (select coalesce(jsonb_agg(a - 'declined_at' order by i), '[]'::jsonb)
      from jsonb_array_elements(t.assignees) with ordinality x(a, i));
    t.status := case when t.kind = 'rff' then 'draft'
      when exists (select 1 from jsonb_array_elements(t.assignees) a where a->>'accepted_at' is not null) then 'in_progress'
      else 'assigned' end;
    logged := 'reopened';
  else
    raise exception 'Unknown action: %', p_action;
  end if;

  -- An RFF out for acceptance goes up the route once everyone on it has accepted.
  if t.kind = 'rff' and t.status = 'assigned'
     and not exists (select 1 from jsonb_array_elements(t.assignees) a where a->>'accepted_at' is null) then
    t.status := 'in_review';
  end if;
  -- In review: find the first step not yet greenlit. Steps the person who just acted is on count as
  -- greenlit by them (a PFO on their own route doesn't approve their own work twice).
  if t.status = 'in_review' then
    loop
      select min(i)::int - 1 into nxt from jsonb_array_elements(t.route) with ordinality r(s, i)
        where coalesce(s->>'state', 'pending') <> 'approved';
      exit when nxt is null or p_action not in ('submit', 'approve') or not app.on_step(t.route -> nxt);
      t.route := jsonb_set(t.route, array[nxt::text],
        (t.route -> nxt) || jsonb_build_object('state', 'approved', 'at', now(), 'by', who));
    end loop;
    if nxt is null then
      t.status := 'approved';
      t.closed_at := now();
    else
      t.step := nxt;
    end if;
  end if;

  update public.taskings
    set status = t.status, step = t.step, route = t.route, assignees = t.assignees, link = t.link, closed_at = t.closed_at
    where id = p_id;
  insert into public.tasking_log (tasking_id, profile_id, who, action, step_label, note)
  values (p_id, auth.uid(), who, logged, case when logged in ('approved', 'returned') then lbl end, note);
  -- Only this function's own update skips the guard: anything after it in the same transaction is checked again.
  perform set_config('app.tasking_rpc', 'off', true);
  return t.status;
end $$;

-- ---------------------------------------------------------------------
-- 7. Sign-up caps: the event row is locked while the spots are counted
-- ---------------------------------------------------------------------
create or replace function app.signup_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cap int; open boolean; n int;
begin
  select e.signup_cap, e.signup into cap, open from public.opord_events e where e.id = new.opord_event_id
    for update;
  if not coalesce(open, false) then raise exception 'Sign-ups are not open for this event.'; end if;
  if cap is not null then
    select count(*) into n from public.signups s where s.opord_event_id = new.opord_event_id;
    if n >= cap then raise exception 'This event is full.'; end if;
  end if;
  select p.display_name into new.name from public.profiles p where p.id = new.profile_id;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 8. Access and speed
-- ---------------------------------------------------------------------
-- Signed-out visitors never had rows here; now they don't see the tables at all.
revoke all on public.inspections, public.org_positions, public.taskings, public.tasking_log from anon;

-- Records follow the cadet's own read rule, checked once per request instead of once per row.
-- (Staff see their detachment's cadets; evaluations, notes, discipline and inspections: cadre any cadet,
-- POC GMC cadets. Cadets still see their own attendance, PFRA, inspections and discipline.)
alter policy att_read on public.attendance using (cadet_id in (select c.id from public.cadets c));
alter policy pfar_read on public.pfa_results using (cadet_id in (select c.id from public.cadets c));
alter policy evals_read on public.evaluations
  using (cadet_id in (select c.id from public.cadets c where (select app.is_cadre()) or c.tier = 'GMC'));
alter policy notes_read on public.cadet_notes
  using (cadet_id in (select c.id from public.cadets c where (select app.is_cadre()) or c.tier = 'GMC'));
alter policy disc_read on public.discipline
  using (cadet_id in (select c.id from public.cadets c where (select app.is_cadre()) or c.tier = 'GMC'));
alter policy insp_read on public.inspections
  using (cadet_id in (select c.id from public.cadets c where (select app.is_cadre()) or c.tier = 'GMC'));
-- The log follows its tasking's read rule.
alter policy tkl_read on public.tasking_log using (tasking_id in (select t.id from public.taskings t));

-- ---------------------------------------------------------------------
-- 9. Directorates are org chart titles, which run to 80 characters
-- ---------------------------------------------------------------------
alter table public.cadets drop constraint if exists cadets_directorate_check;
alter table public.cadets drop constraint if exists cadets_directorate_len;
alter table public.cadets add constraint cadets_directorate_len check (length(directorate) <= 80);

select 'audit fixes ready' as status,
  (select count(*) from public.profiles where role = 'admin' and active) as active_admins;
