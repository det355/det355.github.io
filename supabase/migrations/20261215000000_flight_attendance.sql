-- Tiger HQ update: flight attendance.
--
-- A cadet who holds ACCO, DACCO, Flt/CC (the GMC flight commander), Flt/CD (the deputy) or Flt/PTL in their
-- flight's rotation takes that flight's attendance for that week's events. They read and mark their own flight's
-- cadets at those events and no one else, and only while the week runs: from its Monday through the Monday after,
-- so a weekend event can still be marked.
-- POC, cadre and admin accounts keep taking attendance for everyone, any week, as before.
--
-- Run once in the Supabase SQL Editor, after 20261208010000_portal.sql (it reads the flight rotation).
-- Safe to run again.

-- ---------------------------------------------------------------------
-- 1. The positions that take attendance
-- ---------------------------------------------------------------------
-- Matched as whole words, so "Flt/PTL", "PTL", "GMC Flt/CC" and "Deputy Flt/CC" count,
-- and "AO", "Guidon Bearer", "STANDO", "Lead STANDO" and "CHANT-O" don't.
create or replace function app.takes_attendance(pos text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(pos ~* '\m(d?acco|ptl|flt/c[cd])\M', false)
$$;

-- ---------------------------------------------------------------------
-- 2. Whose attendance the signed-in cadet takes
-- ---------------------------------------------------------------------
-- One row per position they hold that gives it to them right now.
create or replace function app.attendance_duty()
returns table (detachment_id int, flight text, week_start date, pos text)
language sql stable security definer set search_path = '' as $$
  select r.detachment_id, r.flight, r.week_start, r.position
  from public.flight_roles r
  where r.cadet_id = (select app.my_cadet()) and app.in_scope(r.detachment_id)
    and current_date between r.week_start and r.week_start + 7
    and app.takes_attendance(r.position)
$$;

-- Every mark that covers: their flight's cadets, at the events in that week.
create or replace function app.attendance_duty_marks()
returns table (event_id uuid, cadet_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct e.id, c.id
  from app.attendance_duty() d
  join public.events e on e.detachment_id = d.detachment_id and e.event_date between d.week_start and d.week_start + 6
  join public.cadets c on c.detachment_id = d.detachment_id and c.flight = d.flight
$$;

-- ---------------------------------------------------------------------
-- 3. Reading, marking, changing and clearing those marks
-- ---------------------------------------------------------------------
-- (The list is worked out once per request, so staff reading the whole tracker pay nothing for it.)
drop policy if exists att_duty_read on public.attendance;
drop policy if exists att_duty_insert on public.attendance;
drop policy if exists att_duty_update on public.attendance;
drop policy if exists att_duty_delete on public.attendance;
create policy att_duty_read on public.attendance for select to authenticated
  using ((event_id, cadet_id) in (select m.event_id, m.cadet_id from app.attendance_duty_marks() m));
create policy att_duty_insert on public.attendance for insert to authenticated
  with check ((event_id, cadet_id) in (select m.event_id, m.cadet_id from app.attendance_duty_marks() m));
create policy att_duty_update on public.attendance for update to authenticated
  using ((event_id, cadet_id) in (select m.event_id, m.cadet_id from app.attendance_duty_marks() m))
  with check ((event_id, cadet_id) in (select m.event_id, m.cadet_id from app.attendance_duty_marks() m));
create policy att_duty_delete on public.attendance for delete to authenticated
  using ((event_id, cadet_id) in (select m.event_id, m.cadet_id from app.attendance_duty_marks() m));

-- A mark is filed under whoever made it, whatever the page sends.
create or replace function app.attendance_who() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then new.updated_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists attendance_who on public.attendance;
create trigger attendance_who before insert or update on public.attendance
  for each row execute function app.attendance_who();

-- ---------------------------------------------------------------------
-- 4. What the page reads
-- ---------------------------------------------------------------------
-- The flights and weeks I take attendance for, and the positions that give it to me.
create or replace function public.my_attendance_duty()
returns table (detachment_id int, flight text, week_start date, positions text[])
language sql stable security definer set search_path = '' as $$
  select d.detachment_id, d.flight, d.week_start, array_agg(distinct d.pos order by d.pos)
  from app.attendance_duty() d
  group by d.detachment_id, d.flight, d.week_start
  order by d.week_start, d.flight
$$;
-- Their roster. Cadets can't read the roster table, so this gives the columns the attendance sheet shows,
-- for the cadets in those flights, and nothing more (no staff notes).
create or replace function public.duty_roster()
returns table (id uuid, detachment_id int, last_name text, first_name text, as_level text, tier text, school text,
  flight text, status text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.detachment_id, c.last_name, c.first_name, c.as_level, c.tier, c.school, c.flight, c.status
  from public.cadets c
  where exists (select 1 from app.attendance_duty() d where d.detachment_id = c.detachment_id and d.flight = c.flight)
  order by c.last_name, c.first_name, c.id
$$;
revoke execute on function public.my_attendance_duty(), public.duty_roster() from public, anon;
grant execute on function public.my_attendance_duty(), public.duty_roster() to authenticated;

select 'flight attendance ready' as status,
  (select count(*) from public.flight_roles where app.takes_attendance(position)) as attendance_positions_filled;
