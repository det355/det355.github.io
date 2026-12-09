-- Tiger HQ update: Jobs. The org chart, and taskings that move up the chain for approval (RFFs included).
--
--   org_positions  one row per box on the org chart. holders = the people in it, as
--                  [{"cadet_id": "...", "label": "C/Maj Sheridan"}], or just a label for an open slot ("C/3C").
--                  Everyone signed in can read it. Only an admin changes it, through save_org_chart().
--   taskings       work one person gives others: "Write the FTX CONOP", or an RFF (request for forces).
--                  assignees  the people doing it: [{"cadet_id", "label", "accepted_at", "sig"}]
--                  route      who greenlights it, in order: [{"label": "CW/CD", "people": [{"cadet_id", "label"}],
--                             "profile_id" (a cadre account), "due", "state": pending|approved|returned, "at", "by", "note"}]
--                  rff        RFFs only: {"week", "opord", "mission", "events": [{"name", "time", "rows": [...]}]}
--   tasking_log    who did what, and the notes.
--
-- Who sees what: staff (POC, cadre, admin) and any cadet with a job on the org chart see every tasking and
-- POAM. Anyone named on a tasking sees that one. A draft RFF is its author's alone until it's sent. Accepting, submitting, greenlighting and sending back all go
-- through tasking_act(), which checks it's really that person's turn; editing a tasking can't fake an approval.
-- Run once in the Supabase SQL Editor. Safe to run again.

-- ---------------------------------------------------------------------
-- The org chart
-- ---------------------------------------------------------------------
create table if not exists public.org_positions (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  parent_id     uuid references public.org_positions (id) on delete cascade,
  sort          int not null default 0,
  title         text not null check (length(title) between 1 and 80),
  holders       jsonb not null default '[]'::jsonb check (jsonb_typeof(holders) = 'array'),
  line          text not null default 'solid' check (line in ('solid', 'opcon')),
  color         text check (length(color) <= 20),
  flight        text check (length(flight) <= 40),
  created_at    timestamptz not null default now()
);
create index if not exists org_positions_det_idx on public.org_positions (detachment_id);
-- Communication lines to other boxes (ids), drawn dotted: offices that task each other across the chain.
alter table public.org_positions add column if not exists links jsonb not null default '[]'::jsonb
  check (jsonb_typeof(links) = 'array');

-- Does the signed-in cadet hold a box on this detachment's org chart?
create or replace function app.has_job(det int) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_cadet() is not null and exists (
    select 1 from public.org_positions p
    where p.detachment_id = det
      and p.holders @> jsonb_build_array(jsonb_build_object('cadet_id', app.my_cadet()::text)))
$$;

-- Who sees everyone's taskings and POAMs: staff, and cadets with a job on the org chart.
create or replace function app.jobs_member(det int) returns boolean
language sql stable security definer set search_path = '' as $$
  select (app.is_staff() and app.in_scope(det)) or app.has_job(det)
$$;

-- An admin replaces the whole chart in one go: nothing changes unless all of it saves.
create or replace function public.save_org_chart(p_det int, p_title text, p_nodes jsonb)
returns int language plpgsql security definer set search_path = '' as $$
begin
  if not (app.is_admin() and app.in_scope(p_det)) then
    raise exception 'Only an admin can change the org chart.';
  end if;
  if jsonb_typeof(p_nodes) is distinct from 'array' then
    raise exception 'The chart didn''t come through. Try again.';
  end if;
  delete from public.org_positions where detachment_id = p_det;
  insert into public.org_positions (id, detachment_id, sort, title, holders, line, color, flight, links)
  select (x->>'id')::uuid, p_det, coalesce((x->>'sort')::int, 0), left(trim(x->>'title'), 80),
    coalesce(x->'holders', '[]'::jsonb), coalesce(nullif(x->>'line', ''), 'solid'),
    nullif(x->>'color', ''), nullif(x->>'flight', ''),
    case when jsonb_typeof(x->'links') = 'array' then x->'links' else '[]'::jsonb end
  from jsonb_array_elements(p_nodes) x;
  -- Parents second, so a box can point at one that comes later in the list.
  update public.org_positions p set parent_id = (x->>'parent_id')::uuid
  from jsonb_array_elements(p_nodes) x
  where p.id = (x->>'id')::uuid and nullif(x->>'parent_id', '') is not null;
  insert into public.det_settings (detachment_id, data)
  values (p_det, jsonb_build_object('org_title', coalesce(p_title, '')))
  on conflict (detachment_id) do update
    set data = public.det_settings.data || jsonb_build_object('org_title', coalesce(p_title, ''));
  return (select count(*)::int from public.org_positions where detachment_id = p_det);
end $$;

-- ---------------------------------------------------------------------
-- Taskings
-- ---------------------------------------------------------------------
create table if not exists public.taskings (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  kind          text not null default 'task' check (kind in ('task', 'rff')),
  title         text not null check (length(title) between 1 and 160),
  details       text check (length(details) <= 6000),
  link          text check (link is null or (link ~* '^https?://' and length(link) <= 1000)),
  due           date,
  status        text not null default 'assigned' check (status in
                  ('draft', 'assigned', 'in_progress', 'in_review', 'returned', 'approved', 'declined', 'cancelled')),
  step          int not null default 0,
  assignees     jsonb not null default '[]'::jsonb check (jsonb_typeof(assignees) = 'array'),
  route         jsonb not null default '[]'::jsonb check (jsonb_typeof(route) = 'array'),
  rff           jsonb,
  from_profile  uuid default auth.uid() references public.profiles (id) on delete set null,
  from_cadet    uuid references public.cadets (id) on delete set null,
  from_name     text check (length(from_name) <= 80),
  from_title    text check (length(from_title) <= 80),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  closed_at     timestamptz
);
create index if not exists taskings_det_idx on public.taskings (detachment_id, status);

create table if not exists public.tasking_log (
  id          uuid primary key default gen_random_uuid(),
  tasking_id  uuid not null references public.taskings (id) on delete cascade,
  at          timestamptz not null default now(),
  profile_id  uuid default auth.uid() references public.profiles (id) on delete set null,
  who         text check (length(who) <= 80),
  action      text not null check (action in
                ('created', 'sent', 'accepted', 'declined', 'submitted', 'approved', 'returned', 'note', 'edited', 'cancelled', 'reopened')),
  step_label  text check (length(step_label) <= 80),
  note        text check (length(note) <= 4000)
);
create index if not exists tasking_log_idx on public.tasking_log (tasking_id, at);

-- Is the signed-in account one of the people on this route step?
create or replace function app.on_step(s jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(s->>'profile_id' = auth.uid()::text, false)
    or (app.my_cadet() is not null
        and coalesce(s->'people', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('cadet_id', app.my_cadet()::text)))
$$;

-- Can the signed-in account see a tasking with these values? A draft (an RFF not sent yet) is its
-- author's alone until it goes out. It takes the row's values, not its id, so the read rule also works on
-- a row that's being inserted (the page asks for the new id back in the same request).
create or replace function app.can_see_tasking(d int, from_p uuid, st text, asg jsonb, rt jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.in_scope(d) and (
    from_p = auth.uid()
    or (st <> 'draft' and (
      app.jobs_member(d)
      or (app.my_cadet() is not null
          and asg @> jsonb_build_array(jsonb_build_object('cadet_id', app.my_cadet()::text)))
      or exists (select 1 from jsonb_array_elements(coalesce(rt, '[]'::jsonb)) s where app.on_step(s)))))
$$;

create or replace function app.tasking_visible(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select app.can_see_tasking(x.detachment_id, x.from_profile, x.status, x.assignees, x.route)
                   from public.taskings x where x.id = t), false)
$$;

create or replace function app.my_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.profiles where id = auth.uid()), 'Someone')
$$;

-- Edits change what a tasking says, never where it is in the workflow: that only moves through tasking_act().
create or replace function app.taskings_guard() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if current_setting('app.tasking_rpc', true) = 'on' then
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
  return new;
end $$;
drop trigger if exists taskings_guard on public.taskings;
create trigger taskings_guard before insert or update on public.taskings
  for each row execute function app.taskings_guard();

-- The log keeps itself: a line when a tasking is made or edited.
create or replace function app.taskings_logger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.tasking_rpc', true) = 'on' then
    return null;
  end if;
  insert into public.tasking_log (tasking_id, profile_id, who, action)
  values (new.id, auth.uid(), app.my_name(), case when tg_op = 'INSERT' then 'created' else 'edited' end);
  return null;
end $$;
drop trigger if exists taskings_logger on public.taskings;
create trigger taskings_logger after insert or update on public.taskings
  for each row execute function app.taskings_logger();

-- Every move in the workflow. Returns the new status.
--   accept / decline   someone it's assigned to (decline needs a note)
--   submit             tasks: the work is done, send it up the route. RFFs: the author sends it out;
--                      once everyone on it has accepted, it goes up the route by itself.
--   approve / return   whoever the current step is waiting on (or cadre). Sending back needs a note.
--                      A resubmit picks up at the step that sent it back.
--   note               anyone who can see it
--   cancel / reopen    whoever sent it, or cadre. Reopening clears the greenlights.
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
  owner := t.from_profile = auth.uid();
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
-- Access
-- ---------------------------------------------------------------------
alter table public.org_positions enable row level security;
alter table public.taskings enable row level security;
alter table public.tasking_log enable row level security;
grant select on public.org_positions to authenticated;
grant select, insert, update, delete on public.taskings to authenticated;
grant select on public.tasking_log to authenticated;
revoke execute on function public.save_org_chart(int, text, jsonb) from public, anon;
grant execute on function public.save_org_chart(int, text, jsonb) to authenticated;
revoke execute on function public.tasking_act(uuid, text, text, text) from public, anon;
grant execute on function public.tasking_act(uuid, text, text, text) to authenticated;

drop policy if exists org_read on public.org_positions;
create policy org_read on public.org_positions for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));

drop policy if exists tk_read on public.taskings;
drop policy if exists tk_insert on public.taskings;
drop policy if exists tk_update on public.taskings;
drop policy if exists tk_delete on public.taskings;
create policy tk_read on public.taskings for select to authenticated
  using (app.can_see_tasking(detachment_id, from_profile, status, assignees, route));
create policy tk_insert on public.taskings for insert to authenticated
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy tk_update on public.taskings for update to authenticated
  using ((from_profile = (select auth.uid()) or (select app.is_cadre())) and app.in_scope(detachment_id))
  with check (app.in_scope(detachment_id));
create policy tk_delete on public.taskings for delete to authenticated
  using ((from_profile = (select auth.uid()) or (select app.is_cadre())) and app.in_scope(detachment_id));

drop policy if exists tkl_read on public.tasking_log;
create policy tkl_read on public.tasking_log for select to authenticated using (app.tasking_visible(tasking_id));

select 'jobs ready' as status,
  (select count(*) from public.org_positions) as org_boxes,
  (select count(*) from public.taskings) as taskings;
