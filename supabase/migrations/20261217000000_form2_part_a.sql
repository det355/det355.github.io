-- Tiger HQ update: Form 2s follow the updated paper form (OTS Form 2, AFROTC Modified 23 Aug 24) and its
-- instructions. Run once in the Supabase SQL Editor, after 20261216000000_form2.sql. Safe to run again.
--
--   Class      the form's Class boxes are now BC and BCL (they were Lower and Upper). Older Form 2s keep theirs.
--   Part A     "All sections in part A and B must be completed": a Form 2 saved from the site needs the Flight
--              Instructor Name, Class Number/Flight Number, USAF or USSF, BC or BCL, and the Situation (the
--              Assessing Instructor Name was already required). Same words as the page (js/lib/form2.js). The SQL
--              Editor, and the database itself clearing a deleted event or account, aren't held to it.

alter table public.form2s drop constraint if exists form2s_class_level_check;
alter table public.form2s add constraint form2s_class_level_check check (class_level in ('BC', 'BCL', 'Lower', 'Upper'));

-- Runs after form2s_check (triggers on a table fire in name order), so its message comes after that one's.
create or replace function app.form2_part_a() returns trigger
language plpgsql set search_path = '' as $$
declare
  empty text[];
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  empty := array(select l.name from (values
      (1, 'Flight Instructor Name', coalesce(btrim(new.instructor_label), '') = ''),
      (2, 'Class Number/Flight Number', coalesce(btrim(new.class_flight), '') = ''),
      (3, 'USAF or USSF', coalesce(new.service, '') not in ('USAF', 'USSF')),
      (4, 'BC or BCL', coalesce(new.class_level, '') not in ('BC', 'BCL')),
      (5, 'Situation', coalesce(btrim(new.situation), '') = '')) l(i, name, bad)
    where l.bad order by l.i);
  if cardinality(empty) > 0 then
    raise exception 'Fill in Part A: %.', app.form2_list(empty);
  end if;
  return new;
end $$;
drop trigger if exists form2s_part_a on public.form2s;
create trigger form2s_part_a before insert or update on public.form2s
  for each row execute function app.form2_part_a();
