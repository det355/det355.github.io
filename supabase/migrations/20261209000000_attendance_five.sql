-- Attendance uses five statuses: present, late, excused, pending, unexcused.
-- Alt PT already counted as attended, so it becomes present and no percentage changes.
-- Made up and not required become excused. The old enum values stay in the type
-- (Postgres can't drop enum values), but the check below stops anyone saving them again.

update public.attendance set status = 'present' where status = 'alt_pt';
update public.attendance set status = 'excused' where status in ('made_up', 'not_required');

alter table public.attendance drop constraint if exists attendance_five_statuses;
alter table public.attendance add constraint attendance_five_statuses
  check (status in ('present', 'late', 'excused', 'pending', 'unexcused'));

select status, count(*) from public.attendance group by status order by status;
