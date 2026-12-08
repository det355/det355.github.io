-- Tiger HQ: flight commanders and cadet posts. Safe to run more than once.
--
-- 1. Every cadet account (GMC included) can post suspenses and announcements to any audience
--    (the wing, GMC, POC, an AS year, a squadron, a flight...). They can edit and delete only their
--    own posts. Staff to-dos stay staff-only. The author name on a cadet's post is always their own.
-- 2. public.flights: one row per flight with its commander and its own list of positions.
--    Only that flight's commander (or cadre/admin) can change the flight's weekly rotation or its
--    positions. An admin picks the commanders under Admin > Units.

-- ---------------------------------------------------------------------
-- 1. Posts by cadets
-- ---------------------------------------------------------------------
-- Authors always see their own posts, whoever they're aimed at.
create or replace function app.task_visible(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks x where x.id = t and app.in_scope(x.detachment_id)
    and (app.is_staff() or x.created_by = auth.uid() or x.audience && app.my_tokens()))
$$;

-- On a cadet's post the author is always the cadet: their account and their display name.
-- (Not security definer: current_user has to be the caller's role for the check below to work.)
create or replace function app.tasks_author() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') or app.is_staff() then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.created_by is distinct from old.created_by then
    raise exception 'You can only edit your own posts.';
  end if;
  new.created_by := auth.uid();
  new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  return new;
end $$;
drop trigger if exists tasks_author on public.tasks;
create trigger tasks_author before insert or update on public.tasks
  for each row execute function app.tasks_author();

drop policy if exists tasks_write on public.tasks;
drop policy if exists tasks_staff on public.tasks;
drop policy if exists tasks_own_insert on public.tasks;
drop policy if exists tasks_own_update on public.tasks;
drop policy if exists tasks_own_delete on public.tasks;
create policy tasks_staff on public.tasks for all to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy tasks_own_insert on public.tasks for insert to authenticated
  with check ((select app.is_member()) and app.in_scope(detachment_id)
    and created_by = (select auth.uid()) and kind in ('suspense', 'announcement'));
create policy tasks_own_update on public.tasks for update to authenticated
  using ((select app.is_member()) and created_by = (select auth.uid()))
  with check ((select app.is_member()) and app.in_scope(detachment_id)
    and created_by = (select auth.uid()) and kind in ('suspense', 'announcement'));
create policy tasks_own_delete on public.tasks for delete to authenticated
  using ((select app.is_member()) and created_by = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 2. Flights, their commanders and their positions
-- ---------------------------------------------------------------------
create table if not exists public.flights (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  name          text not null check (length(name) between 1 and 60),
  commander_id  uuid references public.profiles (id) on delete set null,
  -- [{"name": "Flt/PTL", "slots": 2}, ...]; null means the detachment's default list
  positions     jsonb check (positions is null or jsonb_typeof(positions) = 'array'),
  updated_at    timestamptz not null default now(),
  unique (detachment_id, name)
);

-- True when the signed-in account commands this flight (and still has a staff role).
create or replace function app.commands_flight(det int, flt text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_staff() and exists (select 1 from public.flights f
    where f.detachment_id = det and f.name = flt and f.commander_id = auth.uid())
$$;

-- A commander can change their flight's positions, but only cadre/admin pick commanders or rename flights.
create or replace function app.flights_guard() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') or app.is_cadre() then
    new.updated_at := now();
    return new;
  end if;
  if new.commander_id is distinct from old.commander_id
     or new.name is distinct from old.name
     or new.detachment_id is distinct from old.detachment_id then
    raise exception 'Only cadre or an admin can change a flight''s commander or name.';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists flights_guard on public.flights;
create trigger flights_guard before update on public.flights
  for each row execute function app.flights_guard();

alter table public.flights enable row level security;
drop policy if exists fl_read on public.flights;
drop policy if exists fl_cadre on public.flights;
drop policy if exists fl_commander on public.flights;
create policy fl_read on public.flights for select to authenticated
  using ((select app.is_member()) and app.in_scope(detachment_id));
create policy fl_cadre on public.flights for all to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id))
  with check ((select app.is_cadre()) and app.in_scope(detachment_id));
create policy fl_commander on public.flights for update to authenticated
  using (commander_id = (select auth.uid()) and (select app.is_staff()))
  with check (commander_id = (select auth.uid()) and (select app.is_staff()));

-- The weekly rotation: only the flight's commander, or cadre/admin.
drop policy if exists fr_write on public.flight_roles;
drop policy if exists fr_cadre on public.flight_roles;
drop policy if exists fr_commander on public.flight_roles;
create policy fr_cadre on public.flight_roles for all to authenticated
  using ((select app.is_cadre()) and app.in_scope(detachment_id))
  with check ((select app.is_cadre()) and app.in_scope(detachment_id));
create policy fr_commander on public.flight_roles for all to authenticated
  using (app.commands_flight(detachment_id, flight))
  with check (app.commands_flight(detachment_id, flight));

revoke all on public.flights from anon;
grant select, insert, update, delete on public.flights to authenticated;
