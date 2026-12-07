-- =====================================================================
-- Tiger HQ: database schema, access rules and admin functions.
--
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- It runs as one transaction: if anything fails, nothing is kept.
--
-- Who sees what (enforced here, by the database, not by the web page):
--   admin  : everything, plus account management and settings.
--   cadre  : everything about every cadet in their detachment(s).
--   poc    : roster, attendance and PFRA for everyone in their detachment(s);
--            rankings, evaluations, notes and discipline for GMC only.
--   gmc    : reserved for a later "my own profile" view. Sees nothing yet.
--   pending: sees nothing.
-- POC ranking cycles can only be ranked and viewed by cadre.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Helper functions live in their own schema, which the web API does not expose.
create schema if not exists app;
grant usage on schema app to anon, authenticated;

create type public.app_role as enum ('pending', 'gmc', 'poc', 'cadre', 'admin');
create type public.att_status as enum
  ('present', 'alt_pt', 'excused', 'made_up', 'unexcused', 'pending', 'not_required');

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table public.detachments (
  id         serial primary key,
  code       text not null unique,
  name       text not null,
  nickname   text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  username        text not null unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  display_name    text not null check (length(display_name) between 1 and 80),
  role            public.app_role not null default 'pending',
  detachment_id   int references public.detachments (id),
  all_detachments boolean not null default false,
  staff_group     text,              -- e.g. A3/A1, A2/A5, Cadre. Used for "each group equal".
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);

create table public.cadets (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id),
  last_name     text not null check (length(last_name) between 1 and 60),
  first_name    text not null default '',
  as_level      text,                -- AS100, AS200, AS250, AS300, AS400, AS500, AS700, AS800
  tier          text not null default 'GMC' check (tier in ('GMC', 'POC')),
  school        text,
  flight        text,
  squadron      text,
  status        text not null default 'active' check (status in ('active', 'dropped', 'inactive')),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index cadets_det_idx on public.cadets (detachment_id);

create table public.det_settings (
  detachment_id int primary key references public.detachments (id) on delete cascade,
  data          jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null default now()
);

-- Attendance ----------------------------------------------------------
create table public.events (
  id              uuid primary key default gen_random_uuid(),
  detachment_id   int not null references public.detachments (id),
  name            text not null check (length(name) between 1 and 80),
  kind            text not null default 'PT' check (kind in ('PT', 'LLAB', 'Other')),
  event_date      date not null,
  required_levels text[] not null default '{}',  -- empty = everyone
  counts          boolean not null default true,  -- false = shown but left out of percentages
  created_at      timestamptz not null default now()
);
create index events_det_date_idx on public.events (detachment_id, event_date);

create table public.attendance (
  event_id   uuid not null references public.events (id) on delete cascade,
  cadet_id   uuid not null references public.cadets (id) on delete cascade,
  status     public.att_status not null,
  note       text,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (event_id, cadet_id)
);
create index attendance_cadet_idx on public.attendance (cadet_id);

-- PFRA ----------------------------------------------------------------
create table public.pfa_tests (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id),
  name          text not null check (length(name) between 1 and 60),
  test_date     date,
  official      boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.pfa_results (
  test_id    uuid not null references public.pfa_tests (id) on delete cascade,
  cadet_id   uuid not null references public.cadets (id) on delete cascade,
  status     text not null default 'Complete',
  pushups    int,
  situps     int,
  run_time   text,
  waist_pts  numeric,
  pushup_pts numeric,
  situp_pts  numeric,
  run_pts    numeric,
  total      numeric,
  note       text,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (test_id, cadet_id)
);
create index pfa_results_cadet_idx on public.pfa_results (cadet_id);

-- LLAB evaluations ----------------------------------------------------
create table public.eval_items (
  id     serial primary key,
  code   text not null unique,
  label  text not null,
  kind   text not null check (kind in ('sob', 'trait')),
  sort   int not null default 0,
  active boolean not null default true
);

create table public.evaluations (
  id              uuid primary key default gen_random_uuid(),
  cadet_id        uuid not null references public.cadets (id) on delete cascade,
  evaluator_id    uuid default auth.uid() references public.profiles (id) on delete set null,
  evaluator_label text not null,
  eval_date       date not null,
  event_label     text,
  squadron        text,
  sob_focus       text,
  scores          jsonb not null default '{}'::jsonb,  -- {"7.1":"green","Leadership":"yellow",...}
  comments        jsonb not null default '{}'::jsonb,  -- {"Leadership":"text",...}
  did_well        text,
  focus_area      text,
  follow_up       text not null default 'none' check (follow_up in ('none', 'developmental', 'significant')),
  overall         text check (overall in ('green', 'yellow', 'red')),
  additional      text,
  created_at      timestamptz not null default now()
);
create index evaluations_cadet_idx on public.evaluations (cadet_id);

-- Notes and discipline -------------------------------------------------
create table public.cadet_notes (
  id         uuid primary key default gen_random_uuid(),
  cadet_id   uuid not null references public.cadets (id) on delete cascade,
  author_id  uuid default auth.uid() references public.profiles (id) on delete set null,
  source     text not null,            -- e.g. "A33 observations" or the author's name
  body       text not null,
  created_at timestamptz not null default now()
);
create index cadet_notes_cadet_idx on public.cadet_notes (cadet_id);

create table public.discipline (
  id            uuid primary key default gen_random_uuid(),
  cadet_id      uuid not null references public.cadets (id) on delete cascade,
  incident_date date not null default current_date,
  opord         text,
  reason        text not null,
  action        text not null,
  entered_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index discipline_cadet_idx on public.discipline (cadet_id);

-- Weekly staff meeting text (strengths, weaknesses, upcoming week, ...)
create table public.weekly_reports (
  detachment_id int not null references public.detachments (id) on delete cascade,
  week_start    date not null,
  title         text,
  data          jsonb not null default '{}'::jsonb,
  updated_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at    timestamptz not null default now(),
  primary key (detachment_id, week_start)
);

-- Rankings -------------------------------------------------------------
create table public.ranking_cycles (
  id              uuid primary key default gen_random_uuid(),
  detachment_id   int references public.detachments (id),   -- null = every detachment
  name            text not null check (length(name) between 1 and 80),
  term            text,
  population      text not null check (population in ('GMC', 'POC')),
  as_levels       text[] not null default '{}',             -- empty = every AS level in the population
  rankers         text not null default 'staff' check (rankers in ('staff', 'cadre')),
  show_individual boolean not null default true,            -- POC may see who ranked whom where
  status          text not null default 'open' check (status in ('open', 'closed')),
  created_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint poc_cycles_are_cadre_only check (population = 'GMC' or rankers = 'cadre')
);

create table public.ranking_submissions (
  id           uuid primary key default gen_random_uuid(),
  cycle_id     uuid not null references public.ranking_cycles (id) on delete cascade,
  ranker_id    uuid references public.profiles (id) on delete cascade,  -- null = imported list
  ranker_label text not null,
  group_label  text not null,
  status       text not null default 'draft' check (status in ('draft', 'submitted')),
  updated_at   timestamptz not null default now(),
  submitted_at timestamptz,
  unique (cycle_id, ranker_id)
);

create table public.ranking_entries (
  submission_id uuid not null references public.ranking_submissions (id) on delete cascade,
  cadet_id      uuid not null references public.cadets (id) on delete cascade,
  position      numeric,      -- 1 = top. null = a note without a rank.
  note          text,
  primary key (submission_id, cadet_id)
);

-- ---------------------------------------------------------------------
-- Helper functions (security definer so policies never recurse)
-- ---------------------------------------------------------------------

create function app.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.role from public.profiles p where p.id = auth.uid() and p.active),
    'pending'::public.app_role)
$$;

create function app.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_role() in ('poc', 'cadre', 'admin')
$$;

create function app.is_cadre() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_role() in ('cadre', 'admin')
$$;

create function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_role() = 'admin'
$$;

-- Is this detachment one the current user covers?
create function app.in_scope(det int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.active
      and (p.all_detachments or p.detachment_id = det))
$$;

-- Staff in the cadet's detachment may see the cadet.
create function app.cadet_visible(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_staff() and exists (
    select 1 from public.cadets x where x.id = c and app.in_scope(x.detachment_id))
$$;

-- Rankings, evaluations, notes and discipline: cadre for anyone, POC for GMC only.
create function app.cadet_sensitive_ok(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_staff() and exists (
    select 1 from public.cadets x
    where x.id = c and app.in_scope(x.detachment_id)
      and (app.is_cadre() or x.tier = 'GMC'))
$$;

create function app.cycle_visible(cy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ranking_cycles r
    where r.id = cy
      and (r.detachment_id is null or app.in_scope(r.detachment_id))
      and case when r.rankers = 'cadre' then app.is_cadre() else app.is_staff() end)
$$;

create function app.cycle_open_for_me(cy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.cycle_visible(cy) and exists (
    select 1 from public.ranking_cycles r where r.id = cy and r.status = 'open')
$$;

create function app.submission_owner(s uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select ranker_id from public.ranking_submissions where id = s
$$;

create function app.submission_cycle(s uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select cycle_id from public.ranking_submissions where id = s
$$;

grant execute on all functions in schema app to authenticated;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

create function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger cadets_touch before update on public.cadets
  for each row execute function app.touch_updated_at();
create trigger attendance_touch before update on public.attendance
  for each row execute function app.touch_updated_at();
create trigger pfa_results_touch before update on public.pfa_results
  for each row execute function app.touch_updated_at();
create trigger weekly_reports_touch before update on public.weekly_reports
  for each row execute function app.touch_updated_at();
create trigger det_settings_touch before update on public.det_settings
  for each row execute function app.touch_updated_at();
create trigger ranking_submissions_touch before update on public.ranking_submissions
  for each row execute function app.touch_updated_at();

-- Only an admin may change roles, detachments, groups, usernames or active status.
-- (Statements from the SQL Editor and from the admin functions below are allowed.)
create function app.profiles_guard() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') or app.is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.detachment_id is distinct from old.detachment_id
     or new.all_detachments is distinct from old.all_detachments
     or new.staff_group is distinct from old.staff_group
     or new.username is distinct from old.username
     or new.active is distinct from old.active then
    raise exception 'Only an admin can change that.';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function app.profiles_guard();

-- POC may not move a cadet into or out of the POC tier (that would change who can see them).
create function app.cadets_guard() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') or app.is_cadre() then
    return new;
  end if;
  if new.tier <> 'GMC' or (tg_op = 'UPDATE' and old.tier <> 'GMC') then
    raise exception 'Only cadre can add or change POC cadets.';
  end if;
  return new;
end $$;

create trigger cadets_guard before insert or update on public.cadets
  for each row execute function app.cadets_guard();

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------

alter table public.detachments         enable row level security;
alter table public.profiles            enable row level security;
alter table public.cadets              enable row level security;
alter table public.det_settings        enable row level security;
alter table public.events              enable row level security;
alter table public.attendance          enable row level security;
alter table public.pfa_tests           enable row level security;
alter table public.pfa_results         enable row level security;
alter table public.eval_items          enable row level security;
alter table public.evaluations         enable row level security;
alter table public.cadet_notes         enable row level security;
alter table public.discipline          enable row level security;
alter table public.weekly_reports      enable row level security;
alter table public.ranking_cycles      enable row level security;
alter table public.ranking_submissions enable row level security;
alter table public.ranking_entries     enable row level security;

-- Nobody signed out reads anything.
revoke all on all tables in schema public from anon;
-- Signed-in users need table privileges; row-level security still decides which rows.
-- (New Supabase projects no longer grant these automatically.)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Detachments: names are readable by anyone signed in.
create policy det_read on public.detachments for select to authenticated using (true);
create policy det_admin on public.detachments for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- Profiles
create policy prof_read on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select app.is_admin())
  or ((select app.is_staff()) and (all_detachments or detachment_id is null or app.in_scope(detachment_id))));
create policy prof_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy prof_admin on public.profiles for update to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- Cadets
create policy cadets_read on public.cadets for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy cadets_insert on public.cadets for insert to authenticated
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy cadets_update on public.cadets for update to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy cadets_delete on public.cadets for delete to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id));

-- Settings
create policy settings_read on public.det_settings for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy settings_write on public.det_settings for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- Events and attendance
create policy events_read on public.events for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy events_insert on public.events for insert to authenticated
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy events_update on public.events for update to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy events_delete on public.events for delete to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id));

create policy att_read on public.attendance for select to authenticated
  using (app.cadet_visible(cadet_id));
create policy att_insert on public.attendance for insert to authenticated
  with check (app.cadet_visible(cadet_id));
create policy att_update on public.attendance for update to authenticated
  using (app.cadet_visible(cadet_id)) with check (app.cadet_visible(cadet_id));
create policy att_delete on public.attendance for delete to authenticated
  using (app.cadet_visible(cadet_id));

-- PFRA
create policy pfat_read on public.pfa_tests for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy pfat_insert on public.pfa_tests for insert to authenticated
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy pfat_update on public.pfa_tests for update to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy pfat_delete on public.pfa_tests for delete to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id));

create policy pfar_read on public.pfa_results for select to authenticated
  using (app.cadet_visible(cadet_id));
create policy pfar_insert on public.pfa_results for insert to authenticated
  with check (app.cadet_visible(cadet_id));
create policy pfar_update on public.pfa_results for update to authenticated
  using (app.cadet_visible(cadet_id)) with check (app.cadet_visible(cadet_id));
create policy pfar_delete on public.pfa_results for delete to authenticated
  using (app.cadet_visible(cadet_id));

-- Evaluation items: staff read, admin edits.
create policy items_read on public.eval_items for select to authenticated
  using ((select app.is_staff()));
create policy items_admin on public.eval_items for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- Evaluations, notes, discipline: the "sensitive" rule.
create policy evals_read on public.evaluations for select to authenticated
  using (app.cadet_sensitive_ok(cadet_id));
create policy evals_insert on public.evaluations for insert to authenticated
  with check (app.cadet_sensitive_ok(cadet_id)
              and (evaluator_id = (select auth.uid()) or (select app.is_cadre())));
create policy evals_update on public.evaluations for update to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (evaluator_id = (select auth.uid()) or (select app.is_cadre())))
  with check (app.cadet_sensitive_ok(cadet_id));
create policy evals_delete on public.evaluations for delete to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (evaluator_id = (select auth.uid()) or (select app.is_cadre())));

create policy notes_read on public.cadet_notes for select to authenticated
  using (app.cadet_sensitive_ok(cadet_id));
create policy notes_insert on public.cadet_notes for insert to authenticated
  with check (app.cadet_sensitive_ok(cadet_id)
              and (author_id = (select auth.uid()) or (select app.is_cadre())));
create policy notes_update on public.cadet_notes for update to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (author_id = (select auth.uid()) or (select app.is_cadre())))
  with check (app.cadet_sensitive_ok(cadet_id));
create policy notes_delete on public.cadet_notes for delete to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (author_id = (select auth.uid()) or (select app.is_cadre())));

create policy disc_read on public.discipline for select to authenticated
  using (app.cadet_sensitive_ok(cadet_id));
create policy disc_insert on public.discipline for insert to authenticated
  with check (app.cadet_sensitive_ok(cadet_id));
create policy disc_update on public.discipline for update to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (entered_by = (select auth.uid()) or (select app.is_cadre())))
  with check (app.cadet_sensitive_ok(cadet_id));
create policy disc_delete on public.discipline for delete to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (entered_by = (select auth.uid()) or (select app.is_cadre())));

-- Weekly reports
create policy wr_read on public.weekly_reports for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy wr_write on public.weekly_reports for insert to authenticated
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy wr_update on public.weekly_reports for update to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy wr_delete on public.weekly_reports for delete to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id));

-- Ranking cycles: visible per cycle_visible; cadre create and manage them.
-- (Checks the row's own columns, so a cycle can be read back the moment it is created.)
create policy cyc_read on public.ranking_cycles for select to authenticated
  using ((detachment_id is null or app.in_scope(detachment_id))
         and case when rankers = 'cadre' then (select app.is_cadre()) else (select app.is_staff()) end);
create policy cyc_insert on public.ranking_cycles for insert to authenticated
  with check ((select app.is_cadre())
              and (detachment_id is null or app.in_scope(detachment_id)));
create policy cyc_update on public.ranking_cycles for update to authenticated
  using ((select app.is_cadre()) and (detachment_id is null or app.in_scope(detachment_id)))
  with check ((select app.is_cadre()) and (detachment_id is null or app.in_scope(detachment_id)));
create policy cyc_delete on public.ranking_cycles for delete to authenticated
  using ((select app.is_cadre()) and (detachment_id is null or app.in_scope(detachment_id)));

-- Submissions: everyone who can see a cycle sees who has submitted (not the lists).
create policy sub_read on public.ranking_submissions for select to authenticated
  using (ranker_id = (select auth.uid()) or app.cycle_visible(cycle_id));
create policy sub_insert on public.ranking_submissions for insert to authenticated
  with check (app.cycle_open_for_me(cycle_id)
              and (ranker_id = (select auth.uid())
                   or (ranker_id is null and (select app.is_cadre()))));
create policy sub_update on public.ranking_submissions for update to authenticated
  using ((ranker_id = (select auth.uid()) and app.cycle_open_for_me(cycle_id))
         or (ranker_id is null and (select app.is_cadre()) and app.cycle_visible(cycle_id))
         or (select app.is_admin()))
  with check (ranker_id = (select auth.uid())
              or (ranker_id is null and (select app.is_cadre()))
              or (select app.is_admin()));
create policy sub_delete on public.ranking_submissions for delete to authenticated
  using (ranker_id = (select auth.uid())
         or (ranker_id is null and (select app.is_cadre()) and app.cycle_visible(cycle_id))
         or (select app.is_admin()));

-- Entries: you read and write your own list. Everyone else's arrives through cycle_results().
create policy ent_read on public.ranking_entries for select to authenticated
  using (app.submission_owner(submission_id) = (select auth.uid())
         or ((select app.is_cadre()) and app.cycle_visible(app.submission_cycle(submission_id))));
create policy ent_insert on public.ranking_entries for insert to authenticated
  with check (app.cadet_sensitive_ok(cadet_id) and (
    (app.submission_owner(submission_id) = (select auth.uid())
       and app.cycle_open_for_me(app.submission_cycle(submission_id)))
    or (app.submission_owner(submission_id) is null and (select app.is_cadre()))));
create policy ent_update on public.ranking_entries for update to authenticated
  using ((app.submission_owner(submission_id) = (select auth.uid())
            and app.cycle_open_for_me(app.submission_cycle(submission_id)))
         or (app.submission_owner(submission_id) is null and (select app.is_cadre())))
  with check (app.cadet_sensitive_ok(cadet_id));
create policy ent_delete on public.ranking_entries for delete to authenticated
  using ((app.submission_owner(submission_id) = (select auth.uid())
            and app.cycle_open_for_me(app.submission_cycle(submission_id)))
         or (app.submission_owner(submission_id) is null and (select app.is_cadre()))
         or (select app.is_admin()));

-- ---------------------------------------------------------------------
-- Functions the web page calls
-- ---------------------------------------------------------------------

-- Every submitted list in a cycle (plus your own draft), for the combined ranking.
-- When a cycle hides individual lists from POC, ranker names come back as "Ranker 1", "Ranker 2"...
create function public.cycle_results(p_cycle uuid)
returns table (
  submission_id uuid, ranker_label text, group_label text, is_me boolean,
  status text, cadet_id uuid, "position" numeric, note text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reveal boolean;
begin
  if not app.cycle_visible(p_cycle) then
    raise exception 'You do not have access to this ranking cycle.';
  end if;
  select app.is_cadre() or r.show_individual into reveal
    from public.ranking_cycles r where r.id = p_cycle;
  return query
    with subs as (
      select s.*, dense_rank() over (order by s.submitted_at nulls last, s.id) as n
      from public.ranking_submissions s
      where s.cycle_id = p_cycle
        and (s.status = 'submitted' or s.ranker_id = auth.uid()))
    select s.id,
           case when reveal or s.ranker_id = auth.uid() then s.ranker_label
                else 'Ranker ' || s.n end,
           s.group_label,
           coalesce(s.ranker_id = auth.uid(), false),
           s.status,
           e.cadet_id, e.position, e.note
    from subs s
    join public.ranking_entries e on e.submission_id = s.id
    where app.cadet_sensitive_ok(e.cadet_id);
end $$;
revoke execute on function public.cycle_results(uuid) from public, anon;
grant execute on function public.cycle_results(uuid) to authenticated;

-- Accounts. Logins are usernames: the page signs in as <username>@accounts.invalid,
-- an address that can never receive mail, so no email is ever needed or sent.
create function app.create_login(p_username text, p_password text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := gen_random_uuid();
  em  text := lower(p_username) || '@accounts.invalid';
begin
  if p_username !~ '^[a-z0-9._-]{3,32}$' then
    raise exception 'Usernames are 3 to 32 characters: lowercase letters, numbers, dot, dash or underscore.';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Passwords must be at least 8 characters.';
  end if;
  if exists (select 1 from auth.users where email = em) then
    raise exception 'That username is taken.';
  end if;
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('username', p_username), now(), now(),
    '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true),
          'email', now(), now(), now());
  return uid;
end $$;
revoke execute on function app.create_login(text, text) from public, anon, authenticated;

create function public.admin_create_user(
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
  uid := app.create_login(lower(trim(p_username)), p_password);
  insert into public.profiles (id, username, display_name, role, detachment_id, all_detachments, staff_group)
  values (uid, lower(trim(p_username)), trim(p_display_name), p_role, p_detachment,
          coalesce(p_all_detachments, false), nullif(trim(p_group), ''));
  return uid;
end $$;
revoke execute on function public.admin_create_user(text, text, text, public.app_role, int, boolean, text) from public, anon;
grant execute on function public.admin_create_user(text, text, text, public.app_role, int, boolean, text) to authenticated;

create function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Only an admin can reset passwords.';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Passwords must be at least 8 characters.';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
end $$;
revoke execute on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;

create function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Only an admin can delete accounts.';
  end if;
  if p_user = auth.uid() then
    raise exception 'You cannot delete your own account.';
  end if;
  delete from auth.users where id = p_user;
end $$;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- First admin. Run once in the SQL Editor (it cannot be called from the web page):
--   select public.bootstrap_admin('yourusername', 'Your Name', 'a-long-password');
create function public.bootstrap_admin(p_username text, p_display_name text, p_password text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'An admin already exists. Create more accounts from the Admin page.';
  end if;
  uid := app.create_login(lower(trim(p_username)), p_password);
  insert into public.profiles (id, username, display_name, role, detachment_id, all_detachments, staff_group)
  values (uid, lower(trim(p_username)), trim(p_display_name), 'admin',
          (select min(id) from public.detachments), true, null);
  return uid;
end $$;
revoke execute on function public.bootstrap_admin(text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Starting data
-- ---------------------------------------------------------------------

insert into public.detachments (code, name, nickname)
values ('355', 'AFROTC Detachment 355', 'The Flying Tigers');

insert into public.eval_items (code, label, kind, sort) values
  ('4.1', 'Recall proper DAF customs and courtesies expected of cadets to peers, superiors, and subordinates', 'sob', 10),
  ('4.2', 'Practice proper forms of saluting and recognize who and when to salute', 'sob', 20),
  ('4.3', 'Practice reporting in/reporting out procedures', 'sob', 30),
  ('4.4', 'Utilize proper courtesies displayed during informal and formal activities', 'sob', 40),
  ('6.1', 'List when it is inappropriate to wear the uniform', 'sob', 50),
  ('6.2', 'Demonstrate proper DAF grooming standards', 'sob', 60),
  ('6.3', 'Demonstrate proper AFROTC and DAF dress and appearance standards', 'sob', 70),
  ('7.1', 'Demonstrate drill fundamentals', 'sob', 80),
  ('7.2', 'Demonstrate individual drill instruction', 'sob', 90),
  ('7.3', 'Demonstrate basic drill of the flight', 'sob', 100),
  ('7.4', 'Demonstrate intermediate drill of the flight', 'sob', 110),
  ('7.5', 'Demonstrate advanced drill of the flight', 'sob', 120),
  ('7.6', 'Demonstrate proper guidon positioning, commands, and movements', 'sob', 130),
  ('7.7', 'Demonstrate detail marching', 'sob', 140),
  ('Leadership', 'Leadership', 'trait', 200),
  ('Followership', 'Followership', 'trait', 210),
  ('Military Bearing', 'Military Bearing', 'trait', 220);
