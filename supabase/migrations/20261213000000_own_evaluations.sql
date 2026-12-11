-- Tiger HQ update: cadets see their own evaluations on My record. Run once in the Supabase SQL Editor.
-- Safe to run again.
--
-- A cadet reads the evaluations written about them: every rating, comment, the follow-up recommendation
-- and who wrote it. They still can't read anyone else's, and they can't change or delete their own.
-- Staff keep the rule they have: cadre see every cadet's evaluations, POC see GMC cadets'.
-- Accounts still waiting for access see none.
--
-- The SOB and trait names on the evaluation form were staff only. Every member can read them now, so
-- a cadet's page can name what they were rated on. Only admins change them, as before.

drop policy if exists evals_self on public.evaluations;
create policy evals_self on public.evaluations for select to authenticated
  using (cadet_id = (select app.my_cadet()));

alter policy items_read on public.eval_items using ((select app.is_member()));

select 'own evaluations ready' as status, count(*) as evaluations from public.evaluations;
