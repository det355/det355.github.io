# Test harness

Opens the real site as local files in headless Chrome, with the database client swapped for a stub that serves made-up
data. No server, no ports, no Supabase: nothing here talks to the real database. Every name in the data is invented.

The site never loads anything from this folder: browsers only fetch `index.html`, `css/` and the modules under `js/`.

Needs Google Chrome, Python 3 and macOS's JavaScriptCore (`jsc`, for the unit tests and the data generator). Pages load
supabase-js from cdn.jsdelivr.net and fonts from Google, so the network must be up. Run the scripts from this folder
with plain `python3`: they import `cdp.py` from here.

## Sync, then check

```sh
cd tests/harness
python3 sync.py                 # copies ../../js, css and img into site/ and builds site/index.html (prints: synced N modules)
python3 sweep2.py               # every page as each persona: "74 pages, 0 flagged"
python3 inter.py                # the save flows and what each asks the database for: "flagged: 0"
python3 f2check.py              # Form 2s, evaluations and inspections on OPORD events: "flagged: 0"
python3 ovcheck.py              # Staff Overview and To-do: figures, weeks to come, no personal to-do on the overview: "flagged: 0"
python3 stubtest.py             # the stub itself: "stub: 26 checks, 0 failed"
```

`sync.py <folder>` syncs another checkout instead (another worktree, or `git archive` of an older commit).

Before and after a change, compare every page state:

```sh
python3 sync.py <old checkout> && python3 snapshot.py snap/old.json
python3 sync.py && python3 snapshot.py snap/new.json && python3 snapdiff.py snap/old.json snap/new.json
```

A filter narrows a run: a substring of `who:route` for `sweep2.py`, for example `python3 sweep2.py poc:attendance`.

Unit tests and code checks:

```sh
sh unit/setup.sh ../.. && (cd unit && jsc -m test.mjs)      # 115 passed (try TZ=Pacific/Auckland too)
sh tools/syn.sh ../..                                        # syntax of every module
python3 tools/unused.py ../.. ; python3 tools/missing.py ../..   # imports nobody uses; names used but not imported
```

`missing.py` has two known false alarms: `menu` in tours.js (prose) and `T` in weather.js (a regex).
(`jsc` is `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc`.)

## Personas

`pg.go(who, route, extra)` opens `site/index.html?as=<who>&<extra>#/<route>`.

| who | Signed in as |
|---|---|
| `admin` | the local admin account, "Snuffy" |
| `cadre` | Capt Rivera |
| `poc` | C/Maj Quinlan: AS300, Alpha Flight/CC and A34 PFO; sets up Form 2s |
| `gmc` | C/Calloway: AS100, Bravo |
| `out` | signed out |

Extras: `role=cadre|poc|gmc|pending` changes the signed-in account's role; `duty=ACCO` (any position) makes Calloway
this week's Bravo ACCO; `missing=form2s,form2_plans,form2_setters` makes those tables answer as if their SQL hadn't
been run; `tour=1` shows the first-visit tour; `now=<ISO time>` moves the clock for one page.

## Clock

Every page starts at **Thu 10 Dec 2026, 10:00 New York time**. This week is OPORD 14: PT 14.1 Tue 8, LLAB 14 Wed 9,
Extra Drill Thu 10, PT 14.2 Fri 11. OPORD 13 has LLAB 13 on 2 Dec, OPORD 12 has LLAB 12 on 25 Nov.
`HARNESS_NOW=<ISO time>` (or `real`) moves it for every page, `HARNESS_TZ=<zone>` changes the zone, and Python
scripts get the same day from `from cdp import TODAY`.

## The fake data and the stub

- `site/fake-data.js` holds 33 tables. `python3 gen/make_fixtures.py` rebuilds it byte for byte from `gen/`
  (`--no-form2` leaves the Form 2 data out). It reads `supabase/migrations/20261207000000_init.sql` for the SOBs.
- `site/harness.js` acts like PostgREST: filters, `order`, `range`, `single`, upserts with `onConflict`, the Form 2
  triggers, the rpcs the app uses, and PGRST205 for unknown tables. Writes last for that page load only.
- From a script: `window.__q` lists the calls ("select cadets", "upsert attendance"), `window.__qd` the same with
  filters and payloads, and `window.__db` the tables.

## Screenshots

```python
pg = Page(ch, 1280, 900, light=True)          # default 1440x1000 dark; phone: Page(ch, 390, 844, light=True, mobile=True)
pg.shot("shots/x.png")                        # the viewport; full=True for the page, el="css" for one element
```

`python3 readme_shots.py ../.. [name ...]` retakes the README's screenshots into `docs/screenshots` (all of them, or
the names given). `look_flt.py`, `click_flt.py` (flight attendance) and `look_patch.py` (sign-in and the app shell)
take their own shots into `shots/`. `example.py` is a starting point for a new script: open a page, click, type,
read text, take a screenshot and list console errors.

## Files

`cdp.py` drives Chrome (`Chrome`, `Page`: `go`, `settle`, `js`, `shot`, `problems`). `site/clock.js` pins the clock.
Rebuilt files (`site/js`, `site/css`, `site/img`, `site/index.html`, `unit/js`, `gen/out`, `shots/`) are ignored by git.
