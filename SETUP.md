# Setting up Tiger HQ

About 15 minutes. You need a free Supabase account and this GitHub repository.

**How the pieces fit:** GitHub Pages serves the website: the pages, styles and scripts in this repo. It holds no cadet data. Logins and all data (roster, attendance, PFRA, evaluations, rankings) live in a Supabase database. The database checks every request against the rules in `supabase/migrations/`, so what each person can see is decided there, not in the browser.

## Who should own the Supabase project

Whoever owns the Supabase project can read every table, including POC rankings. Have a cadre member (or a detachment account cadre control) create it, and make them the first admin. Invite the cadet who maintains the site as a Supabase team member only if cadre are comfortable with that.

## 1. Create the database

1. Go to [supabase.com](https://supabase.com), sign in, and create a **New project**. Free tier is fine. Pick the East US region and save the database password somewhere safe. You won't need it for the site.
2. When the project is ready, open **SQL Editor** → **New query**.
3. Run every file in [`supabase/migrations/`](supabase/migrations/), oldest first (their names start with the date): open the file in this repo, copy all of it, paste it into the editor, and press **Run**. Start with `20261207000000_init.sql`. Each should finish with "Success", some with a one-line status such as "jobs ready".

## 2. Create the first admin

Still in the SQL Editor, run this with your own values. The username is 3–32 characters: lowercase letters, numbers, dots, dashes or underscores.

```sql
select public.bootstrap_admin('yourusername', 'Your Name', 'a-long-password');
```

This only works while there is no admin yet, and only from the SQL Editor. After it runs, everyone else gets their account from the site's **Admin** page.

## 3. Turn off public sign-ups

**Authentication** → **Sign In / Providers** → turn off **Allow new users to sign up**, then save. Accounts are created by admins on the site, so nothing else needs it. (A stray sign-up would get the "pending" role and see nothing, but there is no reason to leave the door open.)

## 4. Connect the site

1. In Supabase open **Project Settings** → **API Keys** (or **Data API**). Copy the **Project URL** and the **publishable** key (older projects call it the **anon public** key).
2. In this repo, edit [`js/config.js`](js/config.js) and paste them into `SUPABASE_URL` and `SUPABASE_KEY`. Commit.
3. For another detachment's copy, also set `SITE_NAME`, `UNIT_LINE` and `MOTTO` in `js/config.js`. Then replace [`img/unit-patch.png`](img/unit-patch.png) with your unit's patch: a PNG with a transparent background, about 600 pixels tall. It shows on the sign-in page, at the top of the menu and on the OPORD.

The publishable key is designed to be public. **Never** put the `service_role` or secret key in this repo.

## 5. Publish the site

The repo is set to publish with GitHub Pages from the `main` branch. If it isn't: **Settings** → **Pages** → Source **Deploy from a branch**, branch `main`, folder `/ (root)`. The site appears at `https://<github-user>.github.io/<repo-name>/` a minute after each push.

## 6. First week on the site

1. Sign in as the admin. On **Admin** → **Detachments**, add the second detachment if both will use the site.
2. **Admin** → **Accounts**: create accounts. Use **Create several** to paste a list like `Jane Smith, jsmith, poc, Ops` (name, username, role, group). Passwords appear once. Hand them out, and people can change theirs under their name in the top right.
3. **Import**: bring in the attendance tracker workbook first, then the PFA scores (that sets AS levels, which decide GMC or POC), then old ranking lists and the LLAB evaluation form responses.
4. **Admin** → **Settings**: check the PFRA cutoffs and the attendance ladder wording.

## Roles

| Role | Can do |
|---|---|
| **Admin** | Everything cadre can, plus accounts, roles and detachment settings. |
| **Cadre** | Sees and edits everyone, GMC and POC. Only cadre create ranking cycles, and POC cycles are ranked and seen only by cadre. |
| **POC** | Takes attendance, enters PFRA scores and LLAB evaluations, ranks GMC. Sees evaluations, notes, discipline and rankings for GMC only. |
| **Pending** | Signed in but no access yet. |

An account marked **all detachments** (for the commander) can switch between detachments or see both together. Everyone else sees only their own detachment.

## A test database (optional)

A second, free Supabase project with made-up cadets, for trying out features without touching real records. Admins switch to it from **Admin** → **Settings** → **Open the test database**, or by adding `?test=1` after the site's address (`?test=0` goes back). A yellow and black striped bar shows on every page while it's on, and the browser tab title starts with TEST. Only that browser switches, and each database has its own logins.

1. Create another **New project** on Supabase, for example `tiger-hq-test`.
2. In its SQL Editor, run every file in `supabase/migrations/` oldest first, as in step 1. Then create its first admin as in step 2. A test admin can have the same username as your real one, but it's a separate account.
3. Load made-up data if you want some. Never load it into the real project.
4. Turn off public sign-ups for it too, as in step 3.
5. Copy its **Project URL** and **publishable** key into `TEST_SUPABASE_URL` and `TEST_SUPABASE_KEY` in [`js/config.js`](js/config.js). Commit.

When a change needs a database update, run the new file on both projects.

## Updating the site later

Change files, commit and push; GitHub Pages republishes in about a minute. If a change needs the database too, add a new file in `supabase/migrations/` and run it in the SQL Editor once.

## Backups

Free Supabase projects pause after a week with no visits and don't include automatic backups you can download. Every page that matters has an **Excel** or **CSV** button. Export the roster, attendance tracker, PFRA table and rankings at the end of each semester.
