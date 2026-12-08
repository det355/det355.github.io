-- Tiger HQ update: master schedule, and why a cadet is away this semester.
-- Run once in the Supabase SQL Editor. Safe to run again.

-- Master schedule: the semester's events with dates and OPORD numbers (planning only;
-- attendance events stay in public.events).
create table if not exists public.schedule_items (
  id            uuid primary key default gen_random_uuid(),
  detachment_id int not null references public.detachments (id) on delete cascade,
  opord         int check (opord between 0 and 99),
  name          text not null default '' check (length(name) <= 120),
  event_date    date,
  updated_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists schedule_items_det_date_idx on public.schedule_items (detachment_id, event_date);

drop trigger if exists schedule_items_touch on public.schedule_items;
create trigger schedule_items_touch before update on public.schedule_items
  for each row execute function app.touch_updated_at();

alter table public.schedule_items enable row level security;
drop policy if exists sched_read on public.schedule_items;
drop policy if exists sched_insert on public.schedule_items;
drop policy if exists sched_update on public.schedule_items;
drop policy if exists sched_delete on public.schedule_items;
create policy sched_read on public.schedule_items for select to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));
create policy sched_insert on public.schedule_items for insert to authenticated
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy sched_update on public.schedule_items for update to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id))
  with check ((select app.is_staff()) and app.in_scope(detachment_id));
create policy sched_delete on public.schedule_items for delete to authenticated
  using ((select app.is_staff()) and app.in_scope(detachment_id));

-- Hosted Supabase doesn't grant new tables to signed-in users by default.
revoke all on public.schedule_items from anon;
grant select, insert, update, delete on public.schedule_items to authenticated;

-- Cadets marked inactive are away for the semester (study abroad, co-op, ...): say why.
alter table public.cadets add column if not exists away_reason text check (length(away_reason) <= 80);
