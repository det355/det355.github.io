-- Tiger HQ update: delete a semester together with everything dated in it (Admin > Settings > Semesters).
-- Run once in the Supabase SQL Editor, after the earlier updates. Safe to run again.
--
-- public.delete_semester(det, start, dry_run) works on one detachment. The semester runs from its first day
-- (start; null = the unnamed semester before the first recorded one) up to the day before the next semester
-- starts, or on with no end if it's the last one. With dry_run it only counts; otherwise it deletes, takes the
-- semester off the list in det_settings and returns the same counts. Admins only, in their own detachment(s).
--
-- Deleted when dated in the semester: events (and their attendance), OPORDs (their events, sign-ups, Form 2 plans
-- and signatures), schedule items, evaluations, Form 2s, inspections, discipline, PFRA tests (and results), flight
-- rotations, weekly reports, To-do items and taskings (and their logs), and ranking cycles whose Term is the
-- semester's name. Cadets, accounts, the org chart, resources and notes on cadets aren't dated, so they stay.

create or replace function public.delete_semester(p_det int, p_start date, p_dry boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  terms jsonb;
  lo date;
  hi date;
  nm text;
  n jsonb := '{}'::jsonb;
  k int;
begin
  if not (app.is_admin() and app.in_scope(p_det)) then
    raise exception 'Only an admin can delete a semester.';
  end if;
  select coalesce(s.data -> 'terms', '[]'::jsonb) into terms from public.det_settings s where s.detachment_id = p_det;
  terms := coalesce(terms, '[]'::jsonb);
  if p_start is null then
    lo := '-infinity';
    select min((t ->> 'start')::date) into hi from jsonb_array_elements(terms) t where coalesce(t ->> 'start', '') <> '';
  else
    select t ->> 'name' into nm from jsonb_array_elements(terms) t where t ->> 'start' = p_start::text limit 1;
    if not found then
      raise exception 'That semester isn''t on the list any more. Reload the page.';
    end if;
    lo := p_start;
    select min((t ->> 'start')::date) into hi from jsonb_array_elements(terms) t
      where coalesce(t ->> 'start', '') <> '' and (t ->> 'start')::date > p_start;
  end if;
  hi := coalesce(hi, 'infinity');

  -- Counted first, so a dry run and the real thing report the same numbers.
  select count(*) into k from public.events where detachment_id = p_det and event_date >= lo and event_date < hi;
  n := n || jsonb_build_object('events', k);
  select count(*) into k from public.attendance a join public.events e on e.id = a.event_id
    where e.detachment_id = p_det and e.event_date >= lo and e.event_date < hi;
  n := n || jsonb_build_object('attendance', k);
  select count(*) into k from public.opords where detachment_id = p_det and week_start >= lo and week_start < hi;
  n := n || jsonb_build_object('opords', k);
  select count(*) into k from public.schedule_items where detachment_id = p_det and event_date >= lo and event_date < hi;
  n := n || jsonb_build_object('schedule_items', k);
  select count(*) into k from public.evaluations x join public.cadets c on c.id = x.cadet_id
    where c.detachment_id = p_det and x.eval_date >= lo and x.eval_date < hi;
  n := n || jsonb_build_object('evaluations', k);
  select count(*) into k from public.form2s x join public.cadets c on c.id = x.cadet_id
    where c.detachment_id = p_det and x.assess_date >= lo and x.assess_date < hi;
  n := n || jsonb_build_object('form2s', k);
  select count(*) into k from public.inspections x join public.cadets c on c.id = x.cadet_id
    where c.detachment_id = p_det and x.inspection_date >= lo and x.inspection_date < hi;
  n := n || jsonb_build_object('inspections', k);
  select count(*) into k from public.discipline x join public.cadets c on c.id = x.cadet_id
    where c.detachment_id = p_det and x.incident_date >= lo and x.incident_date < hi;
  n := n || jsonb_build_object('discipline', k);
  select count(*) into k from public.pfa_tests where detachment_id = p_det and test_date >= lo and test_date < hi;
  n := n || jsonb_build_object('pfa_tests', k);
  select count(*) into k from public.flight_roles where detachment_id = p_det and week_start >= lo and week_start < hi;
  n := n || jsonb_build_object('flight_roles', k);
  select count(*) into k from public.weekly_reports where detachment_id = p_det and week_start >= lo and week_start < hi;
  n := n || jsonb_build_object('weekly_reports', k);
  select count(*) into k from public.tasks where detachment_id = p_det and due >= lo and due < hi;
  n := n || jsonb_build_object('tasks', k);
  select count(*) into k from public.taskings where detachment_id = p_det and due >= lo and due < hi;
  n := n || jsonb_build_object('taskings', k);
  select count(*) into k from public.ranking_cycles where nm is not null and detachment_id = p_det and lower(btrim(term)) = lower(btrim(nm));
  n := n || jsonb_build_object('ranking_cycles', k);

  if p_dry then
    return n || jsonb_build_object('name', nm, 'from', lo, 'to', hi);
  end if;

  delete from public.opords where detachment_id = p_det and week_start >= lo and week_start < hi;
  delete from public.events where detachment_id = p_det and event_date >= lo and event_date < hi;
  delete from public.schedule_items where detachment_id = p_det and event_date >= lo and event_date < hi;
  delete from public.evaluations x using public.cadets c where c.id = x.cadet_id and c.detachment_id = p_det and x.eval_date >= lo and x.eval_date < hi;
  delete from public.form2s x using public.cadets c where c.id = x.cadet_id and c.detachment_id = p_det and x.assess_date >= lo and x.assess_date < hi;
  delete from public.inspections x using public.cadets c where c.id = x.cadet_id and c.detachment_id = p_det and x.inspection_date >= lo and x.inspection_date < hi;
  delete from public.discipline x using public.cadets c where c.id = x.cadet_id and c.detachment_id = p_det and x.incident_date >= lo and x.incident_date < hi;
  delete from public.pfa_tests where detachment_id = p_det and test_date >= lo and test_date < hi;
  delete from public.flight_roles where detachment_id = p_det and week_start >= lo and week_start < hi;
  delete from public.weekly_reports where detachment_id = p_det and week_start >= lo and week_start < hi;
  delete from public.tasks where detachment_id = p_det and due >= lo and due < hi;
  delete from public.taskings where detachment_id = p_det and due >= lo and due < hi;
  delete from public.ranking_cycles where nm is not null and detachment_id = p_det and lower(btrim(term)) = lower(btrim(nm));
  if p_start is not null then
    update public.det_settings set data = jsonb_set(data, '{terms}',
      coalesce((select jsonb_agg(t) from jsonb_array_elements(terms) t where t ->> 'start' is distinct from p_start::text), '[]'::jsonb))
      where detachment_id = p_det;
  end if;
  return n || jsonb_build_object('name', nm, 'from', lo, 'to', hi);
end $$;

revoke execute on function public.delete_semester(int, date, boolean) from public, anon;
grant execute on function public.delete_semester(int, date, boolean) to authenticated;
