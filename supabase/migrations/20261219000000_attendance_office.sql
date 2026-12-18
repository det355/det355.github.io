-- Tiger HQ update: who can change attendance. Run once in the Supabase SQL Editor. Safe to run again.
--
-- An admin picks the attendance office on Admin > Settings (det_settings.data.attendance_office =
-- {"box": org chart box id, "title": its name}). Then only these can take or change attendance and its notes:
--   - cadre and admins,
--   - the POC holding that office on the org chart,
--   - the POC holding any office above it in the chain (up to the top of the chart),
--   - each flight's commander (the account in its Flight/CC box, flights.commander_id) for their own flight's cadets,
--   - and, as before, each week's flight attendance takers (ACCO, DACCO, GMC Flt/CC, Flt/CD, Flt/PTL) for their
--     own flight at that week's events (20261215000000; those policies are unchanged).
-- While no office is picked, every POC can, as before. If the picked office is gone from the chart (and no box
-- has its name), only cadre and admins can until an admin picks another.

create or replace function app.attendance_ok(det int) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive pick as (
    select s.data -> 'attendance_office' as o from public.det_settings s where s.detachment_id = det
  ), start as (
    -- the office by its id, or by its name if the chart was rebuilt without it
    select p.id, p.parent_id from public.org_positions p, pick
    where p.detachment_id = det and coalesce(pick.o ->> 'box', '') <> ''
      and (p.id::text = pick.o ->> 'box'
        or (not exists (select 1 from public.org_positions q where q.detachment_id = det and q.id::text = pick.o ->> 'box')
            and lower(btrim(p.title)) = lower(btrim(pick.o ->> 'title'))))
  ), chain as (
    select id, parent_id, 1 as depth from start
    union all
    select p.id, p.parent_id, c.depth + 1 from public.org_positions p join chain c on p.id = c.parent_id where c.depth < 40
  )
  select app.is_cadre() or (app.is_staff() and (
    coalesce((select pick.o ->> 'box' from pick), '') = ''
    or exists (select 1 from chain c join public.org_positions p on p.id = c.id
               where p.holders @> jsonb_build_array(jsonb_build_object('cadet_id', app.my_cadet()::text)))))
$$;

-- For one cadet's mark: staff who can see the cadet, and may change attendance in the cadet's detachment or
-- command the cadet's flight.
create or replace function app.attendance_ok_for(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.cadet_visible(c) and exists (select 1 from public.cadets x where x.id = c
    and (app.attendance_ok(x.detachment_id) or (x.flight is not null and app.commands_flight(x.detachment_id, x.flight))))
$$;

drop policy if exists att_insert on public.attendance;
drop policy if exists att_update on public.attendance;
drop policy if exists att_delete on public.attendance;
create policy att_insert on public.attendance for insert to authenticated
  with check (app.attendance_ok_for(cadet_id));
create policy att_update on public.attendance for update to authenticated
  using (app.attendance_ok_for(cadet_id)) with check (app.attendance_ok_for(cadet_id));
create policy att_delete on public.attendance for delete to authenticated
  using (app.attendance_ok_for(cadet_id));

revoke execute on function app.attendance_ok(int) from public, anon;
grant execute on function app.attendance_ok(int) to authenticated;
revoke execute on function app.attendance_ok_for(uuid) from public, anon;
grant execute on function app.attendance_ok_for(uuid) to authenticated;

select 'attendance office ready' as status;
