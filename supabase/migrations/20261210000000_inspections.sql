-- Uniform inspections: one row each time a cadet is inspected (Comparative dress, Blues or OCPs).
--   marks    the discrepancies found, as "Group: item" (for example "Shirt: Properly tucked")
--   missed   knowledge questions answered wrong: 0, 1 or 2
--   score    out of 100: appearance is 80 points split evenly across the uniform's items,
--            and each of the two knowledge questions is 10
--   passed   both questions wrong, or a score under the pass mark (Admin > Settings), is a fail
-- Score and result are worked out when the inspection is saved, so changing the pass mark later
-- doesn't rewrite old results.
--
-- Who sees what: same rule as discipline. Cadre see everyone, POC see GMC. The inspector or cadre
-- can change or delete an inspection. Cadets see their own inspections and discipline on My record.
-- Safe to run more than once.

create table if not exists public.inspections (
  id              uuid primary key default gen_random_uuid(),
  cadet_id        uuid not null references public.cadets (id) on delete cascade,
  inspection_date date not null default current_date,
  event_id        uuid references public.events (id) on delete set null,
  event_label     text,
  uniform         text not null check (uniform in ('comparative', 'blues', 'ocp')),
  marks           text[] not null default '{}',
  missed          smallint not null default 0 check (missed between 0 and 2),
  score           numeric(5,2) not null check (score between 0 and 100),
  passed          boolean not null,
  comments        text,
  inspector_id    uuid default auth.uid() references public.profiles (id) on delete set null,
  inspector_label text not null,
  created_at      timestamptz not null default now()
);
create index if not exists inspections_cadet_idx on public.inspections (cadet_id);
create index if not exists inspections_event_idx on public.inspections (event_id);
create index if not exists inspections_date_idx on public.inspections (inspection_date);

alter table public.inspections enable row level security;
grant select, insert, update, delete on public.inspections to authenticated;

drop policy if exists insp_read on public.inspections;
create policy insp_read on public.inspections for select to authenticated
  using (app.cadet_sensitive_ok(cadet_id));
drop policy if exists insp_insert on public.inspections;
create policy insp_insert on public.inspections for insert to authenticated
  with check (app.cadet_sensitive_ok(cadet_id));
drop policy if exists insp_update on public.inspections;
create policy insp_update on public.inspections for update to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (inspector_id = (select auth.uid()) or (select app.is_cadre())))
  with check (app.cadet_sensitive_ok(cadet_id));
drop policy if exists insp_delete on public.inspections;
create policy insp_delete on public.inspections for delete to authenticated
  using (app.cadet_sensitive_ok(cadet_id)
         and (inspector_id = (select auth.uid()) or (select app.is_cadre())));

-- A cadet's own record: their inspections and the discipline entries about them.
drop policy if exists insp_self on public.inspections;
create policy insp_self on public.inspections for select to authenticated
  using (cadet_id = (select app.my_cadet()));
drop policy if exists disc_self on public.discipline;
create policy disc_self on public.discipline for select to authenticated
  using (cadet_id = (select app.my_cadet()));

select 'inspections ready' as status, count(*) as inspections from public.inspections;
