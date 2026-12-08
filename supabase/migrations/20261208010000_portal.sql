-- Tiger HQ update: the whole detachment signs in.
-- GMC accounts linked to their roster row, squadrons / flights / directorates, weekly OPORDs,
-- tasks (suspenses, announcements, to-dos) aimed at groups, resources, event sign-ups, flight roles,
-- and a "late" attendance status.
-- Run once in the Supabase SQL Editor. Safe to run again.

alter type public.att_status add value if not exists 'late';

-- ---------------------------------------------------------------------
-- Members, and the roster row behind each account
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists cadet_id uuid references public.cadets (id) on delete set null;
create unique index if not exists profiles_cadet_idx on public.profiles (cadet_id) where cadet_id is not null;
alter table public.cadets add column if not exists directorate text check (length(directorate) <= 40);

-- People can edit their own profile (name, password), but only an admin can link it to a roster row:
-- otherwise someone could point their account at another cadet and read that cadet's record.
create or replace function app.profiles_guard() returns trigger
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
     or new.active is distinct from old.active
     or new.cadet_id is distinct from old.cadet_id then
    raise exception 'Only an admin can change that.';
  end if;
  return new;
end $$;

-- Anyone with an active account that isn't waiting for access.
create or replace function app.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_role()::text <> 'pending'
$$;

create or replace function app.my_cadet() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.cadet_id from public.profiles p where p.id = auth.uid() and p.active
$$;

-- Groups I belong to. Posts and links are aimed at these:
-- all, gmc, poc, cadre, as:AS100, sq:<squadron>, flt:<flight>, dir:<directorate>, user:<account id>.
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
    where p.id = auth.uid() and p.active), '{}'::text[])
$$;

-- What members (GMC included) can read beyond the staff rules: their own attendance and PFRA scores,
-- plus the detachment's events, tests, schedule and settings. Their own roster row comes from my_cadet_row(),
-- which leaves out the staff notes on it.
drop policy if exists cadets_self on public.cadets;
create or replace function public.my_cadet_row()
returns table (id uuid, detachment_id int, last_name text, first_name text, as_level text, tier text, school text,
  flight text, squadron text, directorate text, status text, away_reason text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.detachment_id, c.last_name, c.first_name, c.as_level, c.tier, c.school, c.flight, c.squadron,
    c.directorate, c.status, c.away_reason
  from public.cadets c where c.id = app.my_cadet()
$$;
revoke execute on function public.my_cadet_row() from public, anon;
grant execute on function public.my_cadet_row() to authenticated;
drop policy if exists att_self on public.attendance;
create policy att_self on public.attendance for select to authenticated
  using (cadet_id = (select app.my_cadet()));
drop policy if exists pfar_self on public.pfa_results;
create policy pfar_self on public.pfa_results for select to authenticated
  using (cadet_id = (select app.my_cadet()));
drop policy if exists pfat_member on public.pfa_tests;
create policy pfat_member on public.pfa_tests for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));
drop policy if exists events_member on public.events;
create policy events_member on public.events for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));
drop policy if exists settings_member on public.det_settings;
create policy settings_member on public.det_settings for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));
drop policy if exists sched_member on public.schedule_items;
create policy sched_member on public.schedule_items for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));

-- ---------------------------------------------------------------------
-- Weekly OPORDs: typed on the site, published to everyone
-- ---------------------------------------------------------------------
create table if not exists public.opords (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  number        int not null check (number between 0 and 99),
  week_start    date not null,
  title         text check (length(title) <= 120),
  notes         text check (length(notes) <= 4000),        -- announcements / intent for the week
  quote         text check (length(quote) <= 300),
  quote_by      text check (length(quote_by) <= 80),
  refs          jsonb not null default '[]'::jsonb,        -- [{ "title": "...", "url": "..." }]
  published     boolean not null default false,
  published_at  timestamptz,
  updated_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (detachment_id, week_start)
);
create table if not exists public.opord_events (
  id          uuid primary key default gen_random_uuid(),
  opord_id    uuid not null references public.opords (id) on delete cascade,
  sort        int not null default 0,
  name        text not null default '' check (length(name) <= 80),
  kind        text not null default 'Other' check (kind in ('PT', 'LLAB', 'Other')),
  event_date  date,
  time_text   text check (length(time_text) <= 40),
  location    text check (length(location) <= 120),
  address     text check (length(address) <= 160),
  uod         text check (length(uod) <= 80),
  mandatory   boolean not null default true,
  signup      boolean not null default false,
  signup_cap  int check (signup_cap > 0),
  details     jsonb not null default '{}'::jsonb,          -- background, refs, admin, contacts, sob
  event_id    uuid references public.events (id) on delete set null,  -- attendance event made from it
  created_at  timestamptz not null default now()
);
create index if not exists opord_events_opord_idx on public.opord_events (opord_id);

create or replace function app.opord_visible(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.opords x where x.id = o and app.in_scope(x.detachment_id)
    and (app.is_staff() or (app.is_member() and x.published)))
$$;
create or replace function app.opord_editable(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_staff() and exists (select 1 from public.opords x where x.id = o and app.in_scope(x.detachment_id))
$$;

-- ---------------------------------------------------------------------
-- Sign-ups for voluntary events (Extra Drill, PLT, ...)
-- ---------------------------------------------------------------------
create table if not exists public.signups (
  opord_event_id uuid not null references public.opord_events (id) on delete cascade,
  profile_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name           text not null default '',
  created_at     timestamptz not null default now(),
  primary key (opord_event_id, profile_id)
);
create or replace function app.signup_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cap int; open boolean; n int;
begin
  select e.signup_cap, e.signup into cap, open from public.opord_events e where e.id = new.opord_event_id;
  if not coalesce(open, false) then raise exception 'Sign-ups are not open for this event.'; end if;
  if cap is not null then
    select count(*) into n from public.signups s where s.opord_event_id = new.opord_event_id;
    if n >= cap then raise exception 'This event is full.'; end if;
  end if;
  select p.display_name into new.name from public.profiles p where p.id = new.profile_id;
  return new;
end $$;
drop trigger if exists signups_check on public.signups;
create trigger signups_check before insert on public.signups for each row execute function app.signup_check();

-- Spots taken per event, for everyone who can see the OPORD (names stay staff-only).
create or replace function public.signup_counts(p_opord uuid)
returns table (opord_event_id uuid, n int, mine boolean)
language sql stable security definer set search_path = '' as $$
  select s.opord_event_id, count(*)::int, bool_or(s.profile_id = auth.uid())
  from public.signups s join public.opord_events e on e.id = s.opord_event_id
  where e.opord_id = p_opord and app.opord_visible(p_opord)
  group by s.opord_event_id
$$;
revoke execute on function public.signup_counts(uuid) from public, anon;
grant execute on function public.signup_counts(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Tasks: suspenses (checked off), announcements, staff to-dos. Aimed at groups.
-- ---------------------------------------------------------------------
create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  kind          text not null default 'suspense' check (kind in ('suspense', 'announcement', 'todo')),
  title         text not null check (length(title) between 1 and 140),
  body          text check (length(body) <= 4000),
  link          text check (length(link) <= 1000),
  due           date,
  priority      text check (priority in ('low', 'normal', 'high')),
  audience      text[] not null default '{all}',
  author_name   text check (length(author_name) <= 80),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists tasks_det_due_idx on public.tasks (detachment_id, due);
create table if not exists public.task_done (
  task_id    uuid not null references public.tasks (id) on delete cascade,
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  done_at    timestamptz not null default now(),
  primary key (task_id, profile_id)
);
create or replace function app.task_visible(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and app.in_scope(x.detachment_id)
    and (app.is_staff() or x.audience && app.my_tokens()))
$$;

-- ---------------------------------------------------------------------
-- Resources: links staff curate, aimed at groups like tasks
-- ---------------------------------------------------------------------
create table if not exists public.resources (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  category      text not null default 'General' check (length(category) <= 60),
  title         text not null check (length(title) between 1 and 120),
  url           text not null check (url ~* '^https?://' and length(url) <= 1000),
  note          text check (length(note) <= 300),
  audience      text[] not null default '{all}',
  sort          int not null default 0,
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Flight roles: the weekly position rotation (Flt/PTL, Flt/CC, AO, Guidon, ...)
-- ---------------------------------------------------------------------
create table if not exists public.flight_roles (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  week_start    date not null,
  flight        text not null check (length(flight) <= 60),
  position      text not null check (length(position) <= 60),
  slot          int not null default 1,
  cadet_id      uuid references public.cadets (id) on delete cascade,
  name          text,
  unique (detachment_id, week_start, flight, position, slot)
);
-- Cadets can't read the roster, so store the name they see.
create or replace function app.flight_role_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.name := (select 'C/' || c.last_name from public.cadets c where c.id = new.cadet_id);
  return new;
end $$;
drop trigger if exists flight_roles_name on public.flight_roles;
create trigger flight_roles_name before insert or update on public.flight_roles
  for each row execute function app.flight_role_name();

-- ---------------------------------------------------------------------
-- updated_at, row level security, grants
-- ---------------------------------------------------------------------
drop trigger if exists opords_touch on public.opords;
create trigger opords_touch before update on public.opords for each row execute function app.touch_updated_at();
drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks for each row execute function app.touch_updated_at();

alter table public.opords       enable row level security;
alter table public.opord_events enable row level security;
alter table public.signups      enable row level security;
alter table public.tasks        enable row level security;
alter table public.task_done    enable row level security;
alter table public.resources    enable row level security;
alter table public.flight_roles enable row level security;

drop policy if exists opords_read on public.opords;
drop policy if exists opords_write on public.opords;
create policy opords_read on public.opords for select to authenticated
  using (app.in_scope(detachment_id) and ((select app.is_staff()) or ((select app.is_member()) and published)));
create policy opords_write on public.opords for all to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));

drop policy if exists oev_read on public.opord_events;
drop policy if exists oev_write on public.opord_events;
create policy oev_read on public.opord_events for select to authenticated using (app.opord_visible(opord_id));
create policy oev_write on public.opord_events for all to authenticated
  using (app.opord_editable(opord_id)) with check (app.opord_editable(opord_id));

drop policy if exists su_read on public.signups;
drop policy if exists su_insert on public.signups;
drop policy if exists su_delete on public.signups;
create policy su_read on public.signups for select to authenticated using (
  profile_id = (select auth.uid())
  or exists (select 1 from public.opord_events e where e.id = opord_event_id and app.opord_editable(e.opord_id)));
create policy su_insert on public.signups for insert to authenticated with check (
  profile_id = (select auth.uid())
  and exists (select 1 from public.opord_events e where e.id = opord_event_id and app.opord_visible(e.opord_id)));
create policy su_delete on public.signups for delete to authenticated using (
  profile_id = (select auth.uid())
  or exists (select 1 from public.opord_events e where e.id = opord_event_id and app.opord_editable(e.opord_id)));

drop policy if exists tasks_read on public.tasks;
drop policy if exists tasks_write on public.tasks;
create policy tasks_read on public.tasks for select to authenticated using (app.task_visible(id));
create policy tasks_write on public.tasks for all to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));

drop policy if exists td_read on public.task_done;
drop policy if exists td_insert on public.task_done;
drop policy if exists td_delete on public.task_done;
create policy td_read on public.task_done for select to authenticated
  using (profile_id = (select auth.uid()) or ((select app.is_staff()) and app.task_visible(task_id)));
create policy td_insert on public.task_done for insert to authenticated
  with check (app.task_visible(task_id) and (profile_id = (select auth.uid()) or (select app.is_staff())));
create policy td_delete on public.task_done for delete to authenticated
  using (profile_id = (select auth.uid()) or ((select app.is_staff()) and app.task_visible(task_id)));

drop policy if exists res_read on public.resources;
drop policy if exists res_write on public.resources;
create policy res_read on public.resources for select to authenticated
  using (app.in_scope(detachment_id) and ((select app.is_staff()) or audience && (select app.my_tokens())));
create policy res_write on public.resources for all to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));

drop policy if exists fr_read on public.flight_roles;
drop policy if exists fr_write on public.flight_roles;
create policy fr_read on public.flight_roles for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));
create policy fr_write on public.flight_roles for all to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));

revoke all on public.opords, public.opord_events, public.signups, public.tasks, public.task_done,
  public.resources, public.flight_roles from anon;
grant select, insert, update, delete on public.opords, public.opord_events, public.signups, public.tasks,
  public.task_done, public.resources, public.flight_roles to authenticated;
