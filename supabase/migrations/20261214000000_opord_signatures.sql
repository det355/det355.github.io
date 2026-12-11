-- Tiger HQ update: OPORD approvals, and Extra Drill as its own event type.
--
-- The CW/CC and the OFC sign an OPORD on the site, and their signatures fill the approval block of the
-- OPORD document. The CW/CC is whoever holds the CW/CC box on the org chart. Any cadre account can approve
-- or disapprove as the OFC. The page can't write a signature itself: opord_sign() checks who you are and
-- stamps your name and the time. Changing what an OPORD says takes its signatures off, so a signature
-- always covers the OPORD as it reads now.
--
-- Run once in the Supabase SQL Editor, after 20261211000000_jobs.sql (it reads the org chart).
-- Safe to run again.

-- ---------------------------------------------------------------------
-- Event types: PT, LLAB, Extra Drill, Other. (Attendance events stay PT, LLAB or Other.)
-- ---------------------------------------------------------------------
alter table public.opord_events drop constraint if exists opord_events_kind_check;
alter table public.opord_events add constraint opord_events_kind_check
  check (kind in ('PT', 'LLAB', 'Extra Drill', 'Other'));

-- ---------------------------------------------------------------------
-- Signatures: one CW/CC line and one OFC line per OPORD
-- ---------------------------------------------------------------------
create table if not exists public.opord_signatures (
  opord_id   uuid not null references public.opords (id) on delete cascade,
  slot       text not null check (slot in ('cwcc', 'ofc')),
  approved   boolean not null default true,       -- the OFC can disapprove; the CW/CC only signs
  profile_id uuid references public.profiles (id) on delete set null,
  name       text not null check (length(name) <= 120),
  signed_at  timestamptz not null default now(),
  primary key (opord_id, slot)
);
alter table public.opord_signatures enable row level security;
drop policy if exists osig_read on public.opord_signatures;
create policy osig_read on public.opord_signatures for select to authenticated
  using (app.opord_visible(opord_id));
-- Read only: signing goes through opord_sign() and opord_unsign() below.
revoke all on public.opord_signatures from public, anon, authenticated;
grant select on public.opord_signatures to authenticated;

-- Does the signed-in cadet hold the CW/CC box on this detachment's org chart?
create or replace function app.is_cwcc(det int) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_cadet() is not null and exists (
    select 1 from public.org_positions p
    where p.detachment_id = det
      and (p.title ~* '(^|[^a-z])cw\s*/\s*cc([^a-z]|$)' or p.title ~* '^\s*(cadet\s+)?wing\s+commander\s*$')
      and p.holders @> jsonb_build_array(jsonb_build_object('cadet_id', app.my_cadet()::text)))
$$;

-- Sign as the CW/CC (p_slot 'cwcc') or approve / disapprove as the OFC ('ofc').
-- Signing again replaces your earlier signature on that line.
create or replace function public.opord_sign(p_opord uuid, p_slot text, p_approved boolean default true)
returns void
language plpgsql security definer set search_path = '' as $$
declare det int; who text;
begin
  select o.detachment_id into det from public.opords o where o.id = p_opord and app.in_scope(o.detachment_id);
  if det is null or not app.is_staff() then
    raise exception 'You can''t sign this OPORD.';
  end if;
  if p_slot = 'cwcc' then
    if not app.is_cwcc(det) then
      raise exception 'Only the CW/CC on the org chart can sign here.';
    end if;
    p_approved := true;
  elsif p_slot = 'ofc' then
    if not app.is_cadre() then
      raise exception 'Only cadre can approve as the OFC.';
    end if;
  else
    raise exception 'There''s no % signature line.', p_slot;
  end if;
  -- A cadet signs with the name on the roster; cadre with their account name.
  select coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), p.display_name) into who
  from public.profiles p left join public.cadets c on c.id = p.cadet_id
  where p.id = auth.uid() and p.active;
  if who is null then
    raise exception 'You can''t sign this OPORD.';
  end if;
  insert into public.opord_signatures (opord_id, slot, approved, profile_id, name, signed_at)
  values (p_opord, p_slot, coalesce(p_approved, true), auth.uid(), left(who, 120), now())
  on conflict (opord_id, slot) do update
    set approved = excluded.approved, profile_id = excluded.profile_id, name = excluded.name, signed_at = excluded.signed_at;
end $$;

-- Take a signature off: the person who signed it, or cadre.
create or replace function public.opord_unsign(p_opord uuid, p_slot text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.opord_signatures s
  using public.opords o
  where s.opord_id = p_opord and s.slot = p_slot and o.id = s.opord_id and app.in_scope(o.detachment_id)
    and (s.profile_id = auth.uid() or app.is_cadre());
  if not found then
    raise exception 'You can''t take that signature off.';
  end if;
end $$;

revoke execute on function public.opord_sign(uuid, text, boolean), public.opord_unsign(uuid, text) from public, anon;
grant execute on function public.opord_sign(uuid, text, boolean), public.opord_unsign(uuid, text) to authenticated;

-- Changing what an OPORD says takes its signatures off. Publishing it, and linking its events to attendance
-- events, don't change what it says.
create or replace function app.opord_unsign_on_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'opords' then
    if (new.number, new.week_start, new.title, new.notes, new.quote, new.quote_by, new.refs)
       is distinct from (old.number, old.week_start, old.title, old.notes, old.quote, old.quote_by, old.refs) then
      delete from public.opord_signatures where opord_id = new.id;
    end if;
  elsif tg_op <> 'UPDATE'
     or (new.opord_id, new.name, new.kind, new.event_date, new.time_text, new.location, new.address, new.uod,
         new.mandatory, new.signup, new.signup_cap, new.details)
        is distinct from (old.opord_id, old.name, old.kind, old.event_date, old.time_text, old.location, old.address, old.uod,
         old.mandatory, old.signup, old.signup_cap, old.details) then
    -- An added event has no old row and a removed one no new row; an event moved to another OPORD changes both.
    delete from public.opord_signatures where opord_id in (old.opord_id, new.opord_id);
  end if;
  return null;
end $$;

drop trigger if exists opords_unsign on public.opords;
create trigger opords_unsign after update on public.opords
  for each row execute function app.opord_unsign_on_edit();
drop trigger if exists opord_events_unsign on public.opord_events;
create trigger opord_events_unsign after insert or update or delete on public.opord_events
  for each row execute function app.opord_unsign_on_edit();
