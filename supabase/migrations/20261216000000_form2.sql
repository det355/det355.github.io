-- Tiger HQ update: Form 2s, the Leadership Attribute Assessment. Run once in the Supabase SQL Editor.
-- Safe to run again.
--
-- A POC fills out a Form 2 on a GMC cadet at an event on the OPORD, an LLAB mostly. Each of the 25 officer
-- leadership attributes gets +1, -1 (and a comment saying why) or nothing, which means not observed, and each
-- Leader of Character line gets P or F. The score is worked out when the Form 2 is saved, by the same rule as
-- the page (js/lib/form2.js): each of the five areas counts -1, 0 or +1, and the five are added up.
--
-- Before an event, its setter picks the competencies every Form 2 there has to score. Cadre and admins set up
-- any event in the detachments they cover, and pick who else may (the A5/8 Director, say). A Form 2 keeps the
-- list its event had when it was filed, so changing the setup later doesn't change Form 2s already filed.
--
-- Who can do what:
--   Setters       staff read the list. Cadre and admins add people to it and take them off.
--   Event setups  staff read them. Setters, cadre and admins write them for their detachment's OPORDs, drafts too.
--   Form 2s       read like evaluations: cadre see every cadet's, POC see GMC cadets', and each cadet reads their
--                 own on My record. Filed only at events on the cadet's detachment's OPORDs, under the account
--                 that files it (cadre may file for others). The assessor or cadre can change or delete one, but
--                 an edit can't move it to another cadet or event, or change what it had to score.
-- LLAB evaluations can be tied to an attendance event too (evaluations.event_id).

-- ---------------------------------------------------------------------
-- 1. The 25 competencies
-- ---------------------------------------------------------------------
-- In form order: Professionalism, Communication, Warfighting, Leadership, Mission Execution.
-- A code's first letter is its area.
create or replace function app.form2_codes() returns text[]
language sql immutable set search_path = '' as $$
  select array['P1', 'P2', 'P3', 'P4', 'P5', 'C1', 'C2', 'C3', 'C4', 'C5', 'W1', 'W2', 'W3', 'W4', 'W5',
               'L1', 'L2', 'L3', 'L4', 'L5', 'M1', 'M2', 'M3', 'M4', 'M5']
$$;

-- "P1", "P1 and C3", "P1, C3 and W2": codes in a sentence, the way the page writes them.
create or replace function app.form2_list(a text[]) returns text
language sql immutable set search_path = '' as $$
  select case when cardinality(a) < 2 then array_to_string(a, '')
              else array_to_string(a[1:cardinality(a) - 1], ', ') || ' and ' || a[cardinality(a)] end
$$;

-- ---------------------------------------------------------------------
-- 2. Who sets up an event's Form 2s
-- ---------------------------------------------------------------------
-- The people cadre picked in each detachment. Cadre and admins always may, so they aren't listed.
create table if not exists public.form2_setters (
  detachment_id int not null references public.detachments (id) on delete cascade,
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  added_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (detachment_id, profile_id)
);

-- May the signed-in account set up Form 2s in this detachment? Staff who cover it and are cadre, an admin
-- or on its list.
create or replace function app.form2_setter(det int) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_staff() and app.in_scope(det) and (app.is_cadre() or exists (
    select 1 from public.form2_setters s where s.detachment_id = det and s.profile_id = auth.uid()))
$$;

-- ---------------------------------------------------------------------
-- 3. Each event's setup
-- ---------------------------------------------------------------------
-- One per OPORD event: the competencies every Form 2 there has to score, and the situation each one starts
-- with. It hangs off the OPORD event, not the attendance event, so it can be set while the OPORD is a draft.
create table if not exists public.form2_plans (
  opord_event_id uuid primary key references public.opord_events (id) on delete cascade,
  required       text[] not null default '{}',
  situation      text check (length(situation) <= 2000),
  updated_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at     timestamptz not null default now()
);

-- The detachment an OPORD event belongs to.
create or replace function app.opord_event_det(oe uuid) returns int
language sql stable security definer set search_path = '' as $$
  select o.detachment_id from public.opord_events e join public.opords o on o.id = e.opord_id where e.id = oe
$$;

-- Each competency is kept once, in form order, and a code that isn't one of the 25 is refused.
-- The setup is filed under whoever saved it last.
create or replace function app.form2_plan_check() returns trigger
language plpgsql set search_path = '' as $$
declare
  bad text;
begin
  select r.code into bad from unnest(coalesce(new.required, '{}')) r(code)
    where r.code is null or not r.code = any (app.form2_codes()) limit 1;
  if found then
    raise exception '% is not a Form 2 competency.', coalesce(nullif(btrim(bad), ''), 'A blank');
  end if;
  new.required := array(select u.code from unnest(app.form2_codes()) with ordinality u(code, i)
                        where u.code = any (new.required) order by u.i);
  new.updated_at := now();
  if current_user in ('authenticated', 'anon') then
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists form2_plans_check on public.form2_plans;
create trigger form2_plans_check before insert or update on public.form2_plans
  for each row execute function app.form2_plan_check();

-- ---------------------------------------------------------------------
-- 4. Form 2s
-- ---------------------------------------------------------------------
--   required  the competencies the event's setup asked for when this was filed
--   marks     {"P1": 1, "C3": -1}: only the +1s and -1s; a competency left out was not observed (0)
--   comments  {"C3": "why"}: only on marked competencies, and every -1 has one
--   loc       Leader of Character, {"live": "P", "lift": "P", "elevate": "F"}: P or F on all three
--   score     worked out when it's saved, -5 to +5 (+1 or better passes)
create table if not exists public.form2s (
  id               uuid primary key default gen_random_uuid(),
  cadet_id         uuid not null references public.cadets (id) on delete cascade,
  event_id         uuid references public.events (id) on delete set null,
  event_label      text not null check (length(event_label) between 1 and 80),
  assess_date      date not null,
  assessor_id      uuid default auth.uid() references public.profiles (id) on delete set null,
  assessor_label   text not null check (length(assessor_label) between 1 and 80),
  instructor_label text check (length(instructor_label) <= 80),
  class_flight     text check (length(class_flight) <= 80),
  service          text check (service in ('USAF', 'USSF')),
  class_level      text check (class_level in ('Lower', 'Upper')),
  other            text check (length(other) <= 80),
  situation        text check (length(situation) <= 2000),
  required         text[] not null default '{}',
  marks            jsonb not null default '{}'::jsonb check (jsonb_typeof(marks) = 'object'),
  comments         jsonb not null default '{}'::jsonb check (jsonb_typeof(comments) = 'object'),
  execution        text check (length(execution) <= 4000),
  loc              jsonb not null default '{}'::jsonb check (jsonb_typeof(loc) = 'object'),
  score            smallint not null default 0 check (score between -5 and 5),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists form2s_cadet_idx on public.form2s (cadet_id);
create index if not exists form2s_event_idx on public.form2s (event_id);

-- Is this attendance event on one of the cadet's own detachment's OPORDs, and does the signed-in account
-- cover that detachment?
create or replace function app.on_opord(ev uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.cadets x
    join public.events e on e.id = ev and e.detachment_id = x.detachment_id
    join public.opord_events oe on oe.event_id = e.id
    join public.opords o on o.id = oe.opord_id and o.detachment_id = x.detachment_id
    where x.id = c and app.in_scope(x.detachment_id))
$$;

-- Checks and tidies a Form 2 as it's saved, and works out its score. Its messages go to the user as they are.
-- (Not security definer: current_user has to be the caller's role for the edit rule below, and the event and
-- its setup are read as the caller sees them, so someone who can't file here learns nothing from an error.)
create or replace function app.form2_check() returns trigger
language plpgsql set search_path = '' as $$
declare
  codes constant text[] := app.form2_codes();
  k text;
  v jsonb;
  ev_name text;
  ev_date date;
  miss text[];
  bare text[];
begin
  if tg_op = 'INSERT' then
    if new.event_id is null then
      raise exception 'Pick the OPORD event this Form 2 is for.';
    end if;
    -- What it has to score is the setup of the OPORD event that made this attendance event, whatever the page
    -- sends. (Should two of the detachment's OPORD events share one attendance event, both setups count.)
    new.required := array(
      select u.code from unnest(codes) with ordinality u(code, i)
      where exists (
        select 1
        from public.cadets x
        join public.opords o on o.detachment_id = x.detachment_id
        join public.opord_events oe on oe.opord_id = o.id and oe.event_id = new.event_id
        join public.form2_plans p on p.opord_event_id = oe.id
        where x.id = new.cadet_id and u.code = any (p.required))
      order by u.i);
    select e.name, e.event_date into ev_name, ev_date from public.events e where e.id = new.event_id;
    new.event_label := coalesce(nullif(btrim(new.event_label), ''), left(ev_name, 80));
    new.assess_date := coalesce(new.assess_date, ev_date);
    new.assessor_label := coalesce(nullif(btrim(new.assessor_label), ''),
      (select left(p.display_name, 80) from public.profiles p where p.id = new.assessor_id));
  else
    -- An edit keeps who it's about, the event, what it had to score and when it was filed, and only cadre hand
    -- it to another assessor. (The SQL Editor, and the database itself clearing a deleted event or account,
    -- aren't edits.)
    if current_user in ('authenticated', 'anon') then
      new.cadet_id := old.cadet_id;
      new.event_id := old.event_id;
      new.required := old.required;
      new.created_at := old.created_at;
      if not app.is_cadre() then
        new.assessor_id := old.assessor_id;
      end if;
    end if;
    new.event_label := coalesce(nullif(btrim(new.event_label), ''), old.event_label);
    new.assess_date := coalesce(new.assess_date, old.assess_date);
    new.assessor_label := coalesce(nullif(btrim(new.assessor_label), ''), old.assessor_label);
  end if;
  if new.assessor_label is null then
    raise exception 'Fill in the Assessing Instructor Name.';
  end if;
  new.service := nullif(btrim(new.service), '');
  new.class_level := nullif(btrim(new.class_level), '');

  new.marks := coalesce(nullif(new.marks, 'null'), '{}');
  new.comments := coalesce(nullif(new.comments, 'null'), '{}');
  new.loc := coalesce(nullif(new.loc, 'null'), '{}');
  if jsonb_typeof(new.marks) <> 'object' or jsonb_typeof(new.comments) <> 'object' or jsonb_typeof(new.loc) <> 'object' then
    raise exception 'This Form 2 didn''t come through right. Reload the page and try again.';
  end if;

  -- Marks: +1 or -1 on any of the 25. Blank (0) means not observed and isn't kept.
  for k, v in select m.key, m.value from jsonb_each(new.marks) m loop
    if not k = any (codes) then
      raise exception '% is not a Form 2 competency.', coalesce(nullif(btrim(k), ''), 'A blank');
    end if;
    if not (case when jsonb_typeof(v) = 'number' then v::numeric in (-1, 0, 1) else v = 'null' end) then
      raise exception 'Mark % as +1 or -1, or leave it blank.', k;
    end if;
  end loop;
  new.marks := coalesce((select jsonb_object_agg(m.key, m.value::numeric::int) from jsonb_each(new.marks) m
                         where m.value not in ('null', '0')), '{}');

  -- Comments: only on marked competencies, trimmed, up to 1000 characters each.
  new.comments := coalesce((select jsonb_object_agg(c.key, c.txt)
                            from (select m.key, btrim(m.value #>> '{}', E' \t\r\n') as txt from jsonb_each(new.comments) m) c
                            where new.marks ? c.key and c.txt <> ''), '{}');
  select c.key into k from jsonb_each_text(new.comments) c where length(c.value) > 1000
    order by array_position(codes, c.key) limit 1;
  if found then
    raise exception 'Shorten the comment on % to 1000 characters or fewer.', k;
  end if;

  -- Leader of Character: P or F on each of its three lines (a blank one is caught below).
  for k, v in select m.key, m.value from jsonb_each(new.loc) m loop
    if not k = any (array['live', 'lift', 'elevate']) then
      raise exception 'Leader of Character is marked on Live Honorably, Lift Others and Elevate Performance only.';
    end if;
    if v not in ('null', '""', '"P"', '"F"') then
      raise exception 'Mark Leader of Character P (pass) or F (fail).';
    end if;
  end loop;
  new.loc := coalesce((select jsonb_object_agg(m.key, m.value) from jsonb_each(new.loc) m
                       where m.value in ('"P"', '"F"')), '{}');

  -- What stops it saving: a required competency left blank, a -1 nobody explained, or a Leader of Character
  -- line left blank (same words as the page).
  miss := array(select r.code from unnest(new.required) with ordinality r(code, i)
                where not new.marks ? r.code order by r.i);
  if cardinality(miss) > 0 then
    raise exception 'Score %: required at this event.', app.form2_list(miss);
  end if;
  bare := array(select u.code from unnest(codes) with ordinality u(code, i)
                where new.marks -> u.code = '-1' and not new.comments ? u.code order by u.i);
  if cardinality(bare) > 0 then
    raise exception 'Say why for the -1 on %.', app.form2_list(bare);
  end if;
  miss := array(select l.name from (values (1, 'live', 'Live Honorably'), (2, 'lift', 'Lift Others'),
                (3, 'elevate', 'Elevate Performance')) l(i, k, name) where not new.loc ? l.k order by l.i);
  if cardinality(miss) > 0 then
    raise exception 'Mark Leader of character pass or fail: %.', app.form2_list(miss);
  end if;

  -- The score: each area's +1s minus its -1s, held to -1, 0 or +1, added up over the five areas.
  new.score := coalesce((select sum(a.s) from (
      select sign(sum(m.value::int))::int as s from jsonb_each_text(new.marks) m group by left(m.key, 1)) a), 0);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists form2s_check on public.form2s;
create trigger form2s_check before insert or update on public.form2s
  for each row execute function app.form2_check();

-- ---------------------------------------------------------------------
-- 5. LLAB evaluations: tied to the attendance event they were done at
-- ---------------------------------------------------------------------
-- Older evaluations and imports keep only their event name (event_label).
alter table public.evaluations add column if not exists event_id uuid references public.events (id) on delete set null;
create index if not exists evaluations_event_idx on public.evaluations (event_id);

-- ---------------------------------------------------------------------
-- 6. Access
-- ---------------------------------------------------------------------
alter table public.form2_setters enable row level security;
alter table public.form2_plans enable row level security;
alter table public.form2s enable row level security;

-- Setters: staff read their detachment's list; cadre and admins add and remove people. (No edits: remove and add.)
drop policy if exists f2set_read on public.form2_setters;
drop policy if exists f2set_insert on public.form2_setters;
drop policy if exists f2set_delete on public.form2_setters;
create policy f2set_read on public.form2_setters for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy f2set_insert on public.form2_setters for insert to authenticated
  with check ((select app.is_cadre()) and app.in_scope(detachment_id));
create policy f2set_delete on public.form2_setters for delete to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id));

-- Setups: staff read those for their detachment's OPORDs; setters, cadre and admins write them.
drop policy if exists f2p_read on public.form2_plans;
drop policy if exists f2p_insert on public.form2_plans;
drop policy if exists f2p_update on public.form2_plans;
drop policy if exists f2p_delete on public.form2_plans;
create policy f2p_read on public.form2_plans for select to authenticated
  using ((select app.is_staff()) and app.in_scope(app.opord_event_det(opord_event_id)));
create policy f2p_insert on public.form2_plans for insert to authenticated
  with check (app.form2_setter(app.opord_event_det(opord_event_id)));
create policy f2p_update on public.form2_plans for update to authenticated
  using (app.form2_setter(app.opord_event_det(opord_event_id)))
  with check (app.form2_setter(app.opord_event_det(opord_event_id)));
create policy f2p_delete on public.form2_plans for delete to authenticated
  using (app.form2_setter(app.opord_event_det(opord_event_id)));

-- Form 2s: read like evaluations, the cadet list worked out once per request. Each cadet reads their own.
drop policy if exists f2_read on public.form2s;
drop policy if exists f2_self on public.form2s;
drop policy if exists f2_insert on public.form2s;
drop policy if exists f2_update on public.form2s;
drop policy if exists f2_delete on public.form2s;
create policy f2_read on public.form2s for select to authenticated
  using (cadet_id in (select c.id from public.cadets c where (select app.is_cadre()) or c.tier = 'GMC'));
create policy f2_self on public.form2s for select to authenticated
  using (cadet_id = (select app.my_cadet()));
create policy f2_insert on public.form2s for insert to authenticated
  with check (app.cadet_sensitive_ok(cadet_id)
              and (assessor_id = (select auth.uid()) or (select app.is_cadre()))
              and app.on_opord(event_id, cadet_id));
create policy f2_update on public.form2s for update to authenticated
  using (app.cadet_sensitive_ok(cadet_id) and (assessor_id = (select auth.uid()) or (select app.is_cadre())))
  with check (app.cadet_sensitive_ok(cadet_id) and (assessor_id = (select auth.uid()) or (select app.is_cadre())));
create policy f2_delete on public.form2s for delete to authenticated
  using (app.cadet_sensitive_ok(cadet_id) and (assessor_id = (select auth.uid()) or (select app.is_cadre())));

-- Signed-out visitors don't see these tables at all. Hosted Supabase doesn't grant new tables to signed-in
-- users by default.
revoke all on public.form2_setters, public.form2_plans, public.form2s from anon;
grant select, insert, update, delete on public.form2_setters, public.form2_plans, public.form2s to authenticated;

select 'form 2s ready' as status,
  (select count(*) from public.form2_setters) as setters,
  (select count(*) from public.form2_plans) as event_setups,
  (select count(*) from public.form2s) as form2s;
