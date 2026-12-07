# Tiger HQ

Detachment management for AFROTC Det 355, The Flying Tigers. One place for the roster, weekly PT and LLAB attendance, PFRA scores, LLAB evaluations, cadet rankings and the Cadet Staff Meeting slides, for GMC and POC across both detachments.

Staff sign in with a username and password. What each person sees is enforced by the database:

- **Cadre** see and rank everyone. POC rankings are cadre only.
- **POC** take attendance, enter scores and evaluations, and rank GMC.
- An **all-detachments** account lets the commander view both detachments together.

## What's in it

| Page | What it does |
|---|---|
| **Home** | This week at a glance: attendance, unexcused absences, ladder moves, follow-ups, and what's waiting on you. |
| **Roster** | Every cadet, filterable by tier, AS level, school and status. Click a name for their full profile and a printable packet. |
| **Attendance** | Add a week's PT and LLAB in one click and mark everyone from a phone. Includes the tracker grid by school and the attendance ladder with the current consequence for each cadet. |
| **Evaluations** | The LLAB Performance Evaluation form, on the site. Green/yellow/red board by AS level, heat map by SOB, and evaluator counts. |
| **PFRA** | Score entry, first-to-latest progress chart with pass and top cutoffs, and Excel/CSV export. |
| **Rankings** | Each POC or cadre member drags cadets into their own order. Submitted lists combine into one ranking with the agreement, spread and thirds from the original Detachment Rankings Board. |
| **Discipline** | Incident log that feeds the discipline slide. |
| **Staff meeting** | Builds the Ops / Wing Staff debrief slides from the week's data. Present full screen or print to PDF. |
| **Import** | Brings in the existing attendance tracker, PFA scores, ranking CSVs and the Google Form responses. |
| **Admin** | Accounts (single or bulk), roles, detachments, PFRA cutoffs, ladder wording, evaluation items. |

## How it's built

A static site (plain HTML, CSS and JavaScript modules, no build step) on GitHub Pages, with [Supabase](https://supabase.com) for logins and the Postgres database. Access rules live in the database as row-level security, in [`supabase/migrations/`](supabase/migrations/). This repo holds code only, never cadet data.

To set up a copy, follow [SETUP.md](SETUP.md).

## Working on it locally

You need Docker, the [Supabase CLI](https://supabase.com/docs/guides/local-development) and Node 18 or later.

```bash
supabase start
supabase db reset
python3 -m http.server 8355
```

Point `js/config.js` at `http://127.0.0.1:54321` with the local anon key from `supabase status`, but don't commit that change. The access-rule tests run against the local database only:

```bash
SB_KEY=<local anon key> node tests/rls-test.mjs
```
