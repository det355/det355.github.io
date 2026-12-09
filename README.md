# Tiger HQ

The detachment site for AFROTC Det 355, The Flying Tigers: <https://det355.github.io/>

It replaces the pile of spreadsheets, forms and slide decks a week runs on. The weekly OPORD and sign-ups, suspenses, PT and LLAB attendance, PFRA scores, LLAB evaluations, uniform inspections, cadet rankings, discipline, flight rotations and the Wednesday staff meeting all live in one place and feed each other. Mark someone unexcused at PT and the ladder, their profile and the staff meeting slide all update. Fail someone at the inspection line and it's on their profile, their own record and the staff meeting before the LLAB is over.

This README is the user guide. It walks through the site by role:

- **[GMC cadets](#part-2-gmc-cadets)** read the week, sign up, check off suspenses and see their own record.
- **[POC](#part-3-poc-cadet-staff)** run the week: OPORDs, attendance, evaluations, inspections, PFRA, rankings, flights and the staff meeting.
- **[Cadre](#part-5-cadre)** see everything, review the trends and drive the staff meeting.
- **[Admins](#part-6-admins)** handle accounts and settings.

> **About the screenshots.** Every screenshot uses made-up sample cadets (names, scores, evaluations, inspections, notes and discipline are all invented). No real cadet data appears in this repository.

---

## Contents

- [Part 1: Getting started (everyone)](#part-1-getting-started-everyone)
  - [Signing in](#signing-in)
  - [Roles: who sees what](#roles-who-sees-what)
  - [Getting around](#getting-around)
- [Part 2: GMC cadets](#part-2-gmc-cadets)
  - [This week](#this-week)
  - [OPORDs and sign-ups](#opords-and-sign-ups)
  - [Tasks: suspenses and announcements](#tasks-suspenses-and-announcements)
  - [Posting your own suspense or announcement](#posting-your-own-suspense-or-announcement)
  - [Schedule, Flights and Resources](#schedule-flights-and-resources)
  - [My record](#my-record)
- [Part 3: POC (cadet staff)](#part-3-poc-cadet-staff)
  - [Staff tools overview](#staff-tools-overview)
  - [Roster and cadet profiles](#roster-and-cadet-profiles)
  - [Attendance](#attendance)
  - [LLAB evaluations](#llab-evaluations)
  - [PFRA](#pfra)
  - [Rankings](#rankings)
  - [Discipline](#discipline)
  - [Inspections](#inspections)
  - [Master schedule and writing the OPORD](#master-schedule-and-writing-the-opord)
  - [Tasks for staff](#tasks-for-staff)
  - [Flight commanders](#flight-commanders)
- [Part 4: The staff meeting](#part-4-the-staff-meeting)
- [Part 5: Cadre](#part-5-cadre)
- [Part 6: Admins](#part-6-admins)
- [Part 7: The weekly rhythm](#part-7-the-weekly-rhythm)
- [Part 8: FAQ and troubleshooting](#part-8-faq-and-troubleshooting)
- [Part 9: For developers](#part-9-for-developers)

---

## Part 1: Getting started (everyone)

### Signing in

Go to <https://det355.github.io/> and sign in with the **username** and password your admin gave you. It's a username, not your school email.

![Sign-in page](docs/screenshots/sign-in.jpg)

There is no self sign-up. If you don't have an account, or you've forgotten your password, ask the Tiger HQ admin. They can create the account or reset the password in a minute.

**Change your password the first time you sign in.** Click your name in the top right corner and choose **Change password**. **Sign out** is in the same menu. Use it on any shared computer.

![Account menu](docs/screenshots/account-menu.jpg)

If you see **Almost there**, you're signed in but your account doesn't have a role yet. Ask the admin to give you one.

![Account waiting for a role](docs/screenshots/pending.jpg)

The site works on phones. Attendance, sign-ups and checking off suspenses are built to be done from a phone at PT or LLAB.

### Roles: who sees what

Every account has one role. The database enforces these rules, not just the menus. Someone who isn't allowed to see a record never receives it.

| | GMC | POC | Cadre | Admin |
|---|:-:|:-:|:-:|:-:|
| This week, OPORDs, sign-ups, schedule, flights, resources | Yes | Yes | Yes | Yes |
| Post suspenses and announcements | Yes | Yes | Yes | Yes |
| Their own attendance, PFRA, inspections and discipline (My record) | Yes | Yes | Yes | Yes |
| Staff tools: roster, attendance, evaluations, PFRA, rankings, discipline, inspections, staff meeting | | Yes | Yes | Yes |
| Evaluations, observations, discipline and inspections for **GMC** cadets | | Yes | Yes | Yes |
| Evaluations, observations, discipline and inspections for **POC** cadets | | | Yes | Yes |
| Add and edit GMC on the roster | | Yes | Yes | Yes |
| Add and edit POC on the roster | | | Yes | Yes |
| Rank GMC | | Yes | Yes | Yes |
| Rank POC, see POC rankings | | | Yes | Yes |
| Start ranking cycles; delete attendance events and PFRA tests | | | Yes | Yes |
| Change a flight's rotation | | That flight's commander | Yes | Yes |
| Accounts, roles, units, semesters and settings | | | | Yes |

A few important limits:

- **Cadets never see observations, evaluations or rankings, or anyone else's discipline or inspections.** On **My record** a GMC cadet sees their own attendance, PFRA, inspections and discipline, and nothing about anyone else.
- **Observations are for staff eyes only.** A cadet can't read what staff wrote about them.
- **POC can't see each other's evaluations, observations, discipline or inspections.** Only cadre can. (Each POC still sees their own inspections and discipline on My record.)

### Getting around

The **top bar** holds the pages every cadet uses: **This week**, **OPORD**, **Tasks**, **Schedule**, **Flights**, **Resources** and **My record**. Staff also get **Staff tools**, which opens a second bar: **Overview**, **Roster**, **Attendance**, **Evaluations**, **PFRA**, **Rankings**, **Discipline** and **Inspections**. **Staff meeting**, **Import** and **Admin** sit on the right of that second bar.

**Find a cadet from anywhere.** Staff can press **/** on the keyboard, or click the magnifying glass, and start typing a name. Use the arrow keys to move and **Enter** to open the profile. The dot beside each name is that cadet's latest evaluation color.

![Cadet finder](docs/screenshots/finder.jpg)

Other conventions used across the site:

- **How this works.** Most pages have this link under the title. It explains the rules behind the page, like how percentages are worked out or who can see what.
- **Saving.** Most things save as soon as you change them, such as attendance taps, schedule edits, flight positions and meeting notes. Forms with a **Save** or **Submit** button save when you press it.
- **Download.** Download menus export what you're looking at to Excel or CSV.
- **Filters.** Search, GMC/POC, AS level, school and status filters work the same way on every list.
- **Linked names.** A name in a table almost always opens that cadet's profile.

---

## Part 2: GMC cadets

As a GMC cadet you have the top bar only. Here's what each page is for.

### This week

This is your home page and the one to check every day. It shows the current OPORD week:

1. **Your position this week.** Shown if your flight commander has put you in the rotation (Guidon Bearer, Flt/PTL and so on).
2. **Due.** Suspenses aimed at you that you haven't checked off yet, with their due dates. Tick the box when you've done it.
3. **Announcements** from staff and other cadets.
4. **Your attendance** this semester: PT %, LLAB % and unexcused absences.
5. **Every event this week**, in order. Each event shows the time, location and uniform (UOD). Tap **Details** for the background, admin notes and point of contact.

![This week, top](docs/screenshots/gmc-this-week.jpg)

![This week, announcements and attendance](docs/screenshots/gmc-this-week-2.jpg)

**Mandatory** events have no tag. **Voluntary** events say so and don't count toward attendance. Events with sign-ups show how many people are signed up and how many spots are left. Tap **Sign up** to take a spot, or **Cancel** to give it back.

![This week, events and sign-ups](docs/screenshots/gmc-this-week-events.jpg)

Use **← Previous** and **Next →** to look at other weeks. **Read the OPORD** opens the full operations order.

### OPORDs and sign-ups

The **OPORD** page lists every published operations order, newest first. Opening one shows its sign-ups at the top, then the OPORD document itself: the operations overview table, quote and notes. **Print or save as PDF** gives you a clean copy.

![OPORD with sign-ups](docs/screenshots/opord-signups.jpg)

![The OPORD document](docs/screenshots/opord-document.jpg)

### Tasks: suspenses and announcements

**Tasks** collects everything aimed at you:

- **Suspenses.** Things you have to do by a date. Each has a checkbox. Checking it tells staff you're done, and they can see who has and hasn't. Suspenses due in the next week are listed first.
- **Announcements.** Information, with nothing to check off. They come down after their date, or after two weeks if they have none.

![Tasks for a GMC cadet](docs/screenshots/gmc-tasks.jpg)

If a suspense has a link (a form, a document), **Open link** takes you to it. The author is shown under each post so you know who to ask.

### Posting your own suspense or announcement

Anyone can post, GMC included. For example, a flight leader might set a suspense for their flight, or an AS200 might announce a study group.

1. Go to **Tasks** and click **New post**.
2. Pick the **Type**: Suspense (has a checkbox and usually a due date) or Announcement.
3. Fill in the **Title**, **Details** and, if there is one, a **Link** and a **Due** date.
4. Under **Who it's for**, choose the audience. You can pick everyone, GMC, POC, cadre, an AS class, a squadron, a flight or a directorate, and you can combine them. Only those people will see the post.
5. Click **Post**.

![New post dialog](docs/screenshots/gmc-new-post.jpg)

Your posts are under **My posts**, where you can edit or delete them.

### Schedule, Flights and Resources

- **Schedule** is the master schedule: every event this semester, grouped by OPORD week. It's read-only for cadets.
- **Flights** shows who holds each flight position, week by week. Your own name is highlighted, so you can see when you're up next. Use the tabs at the top to look at other flights.

  ![Flight rotation](docs/screenshots/gmc-flights.jpg)

- **Resources** holds links and documents from staff, grouped by category: getting started, uniforms, fitness, forms and so on. Use the search box to find one quickly.

  ![Resources](docs/screenshots/resources.jpg)

### My record

**My record** is your own semester. It shows your PT and LLAB attendance, unexcused count, latest PFRA and latest inspection at the top, and every event with how you were marked underneath. Below that:

- **Inspections.** Every uniform inspection this semester: the date and event, the uniform, your score out of 100, pass or fail, what was marked wrong, any comment and who inspected you. It also says how scoring works, so you can check the math (see [Inspections](#inspections)).
- **Discipline.** Any entries logged for you: the date, the reason and the action taken. *Nothing on file* is what you want to see.
- **PFRA.** Every test this semester and your score.

![My record](docs/screenshots/gmc-my-record.jpg)

How attendance percentages work:

- **Attended** means *Present* or *Late*.
- **Percent** = attended ÷ (attended + unexcused).
- *Excused* and *Pending* don't count against you. They're left out of the math entirely.
- The goal is **90%**. Below it, staff will be talking to you.
- **Not taken yet** means staff haven't marked that event. It doesn't count either way.

If a mark looks wrong, talk to your flight commander or the A3 shop. Pending marks usually mean an excusal is still being decided. If an inspection result looks wrong, talk to the cadet who inspected you; they (or cadre) can fix it.

---

## Part 3: POC (cadet staff)

POC accounts have everything GMC have (Part 2), plus **Staff tools**. This part covers each staff page.

### Staff tools overview

**Staff tools → Overview** answers "what's going on this week, and what's waiting on me?" It shows:

- **The numbers.** Active cadets, attendance this week, unexcused absences, cadets who moved up the ladder in the last 7 days, and evaluation follow-ups flagged recently.
- **To do.** Personal items like *Take attendance for PT 14.1*, *Submit your ranking* or *Score inspections for LLAB 14*, each with an **Open** button.
- **This week's events** and whether attendance has been taken.
- **Inspections this week**, once any are scored: how many were inspected and passed, and who failed, with their score and what was wrong.

![Staff overview](docs/screenshots/staff-overview.jpg)

**Staff meeting slides** jumps straight to [the staff meeting](#part-4-the-staff-meeting) for this week. Use **← Previous / Next →** or **Go to** to look at another week.

### Roster and cadet profiles

**Roster** lists every cadet with their AS level, school, flight and squadron. Filter by GMC/POC, AS level, school and status. *Active only* hides cadets who are away this semester, for example on study abroad or medical leave. **Download** exports the list.

![Roster](docs/screenshots/staff-roster.jpg)

- **Add cadet** creates a roster row. POC can add and edit GMC; cadre add and edit POC.
- **Edit** on a row changes the cadet's details. To take someone off the active roster for a semester, set their status to away and give a reason. Their history is kept.
- **Last inspection** shows each cadet's latest result (hover for the date and what was wrong). **Inspect** on a row opens the [inspection line](#inspections) with that cadet already picked, and the **Inspections** button at the top opens it for everyone.

**Click a name to open their profile.** The profile is the cadet's whole semester on one page:

- **Tiles.** PT and LLAB attendance with a bar against the goal, unexcused count, latest PFRA with change since their first, evaluation colors, follow-ups, suspenses done and inspections passed (with the latest score).
- **Evaluations.** Every evaluation as a card, then a table of the SOBs and traits rated below green, by date. A dot means the evaluator left a comment. Click **Show all rated** to see every item.
- **Comments and observations.** One feed of evaluation comments, observations, ranking notes, discipline and inspection discrepancies, which you can filter.
- **Inspections.** Every inspection this semester with the score, uniform and what was wrong.
- **Attendance** for every event.

![Cadet profile](docs/screenshots/cadet-profile.jpg)

![Cadet profile, evaluations](docs/screenshots/cadet-profile-evals.jpg)

The buttons along the top:

- **Semester** switches to an earlier semester.
- **Add observation** records something you saw at PT, LLAB, in class or around the detachment. Staff and cadre can read it; the cadet can't. Use it often: it's what makes the profile useful at ranking time and at the staff meeting.
- **New evaluation** opens the evaluation form with this cadet already picked.
- **More** has **Score an inspection**, **Log a discipline entry** and **Print this profile**, which gives a one-cadet packet for counseling or a board.
- The small links under the buttons (for example *C/Alvarez →*) step to the previous and next cadet by name.

### Attendance

Attendance has three tabs: **Events**, **Tracker** and **Unexcused ladder**.

#### Events: taking attendance

**Events** lists every PT, LLAB and other event this semester, by week. It shows how many cadets have been marked, the percent attended and the unexcused count. **Events that still need marking have a dark *Take attendance* button**, so the job left to do stands out.

![Attendance events](docs/screenshots/attendance-events.jpg)

Where events come from:

- **Publishing an OPORD** adds its mandatory events automatically. This is the normal way.
- **Add a week of events** creates PT *n*.1, LLAB *n* and PT *n*.2 for the coming week, numbered after the last week this semester. Untick any you don't need and fix names or dates before saving.
- **More → Add one event** creates a one-off.
- An event marked **not counted** (such as Extra Drill) can be marked, but it doesn't affect anyone's percentage.

**To take attendance:**

1. Click **Take attendance** (or **Open**) on the event.
2. If nearly everyone came, click **Mark everyone not marked as Present** first. Then fix the exceptions.
3. For each exception, tap the status: **P** (Present), **Late**, **Exc** (Excused), **Pnd** (Pending) or **Unx** (Unexcused). Each tap saves immediately. The × clears a mark.
4. Add a **Note** where it helps, for example "Class conflict", "5 min late" or "Approved by cadre". The note saves when you click away.

![Taking attendance](docs/screenshots/attendance-take.jpg)

The totals at the top update as you go. Use the search and filters to find someone fast, or to work school by school. Cadets an event doesn't apply to (by AS level) aren't listed for it.

**The five statuses:**

| Status | Use it when | Counts as |
|---|---|---|
| **Present** | They were there on time | Attended |
| **Late** | They were there, but late | Attended |
| **Excused** | Absence approved in advance | Left out of the percentage |
| **Pending** | Excusal requested, not decided yet | Left out of the percentage |
| **Unexcused** | Absent without an approved excusal | Counts against them, and moves them up the ladder |

Go back and change **Pending** to Excused or Unexcused once it's decided. Pending is meant to be temporary.

#### Tracker

**Tracker** is the semester grid: every cadet down the side, grouped by school, and every event across the top. Each cell is colored by status, and a dash means the event isn't required for that AS level. Click an event name to open its sheet. **Download** exports the grid.

![Attendance tracker](docs/screenshots/attendance-tracker.jpg)

#### Unexcused ladder

**Unexcused ladder** sorts cadets by how many unexcused PT and LLAB absences they have this semester, next to the action each rung calls for. For example: 2 → verbal counseling, 3 → verbal counseling plus CW/CC notification, and so on.

- Names **highlighted** moved up a rung in the last 7 days. Those are the ones to act on this week.
- **Counts as of** lets you see the ladder on an earlier date.
- Admins set the rungs and wording under [Admin → Settings](#settings-semesters-cutoffs-and-the-ladder).

![Unexcused ladder](docs/screenshots/attendance-ladder.jpg)

### LLAB evaluations

The site replaces the GMC LLAB Performance Evaluation form. **Green** meets standard, **Yellow** is developing, **Red** doesn't meet standard.

#### Writing an evaluation

1. Click **New evaluation**, on the Evaluations page or on a cadet's profile.
2. Pick the **Cadet** and check the **Date**. Type the **LLAB or training event** and **Squadron**, and list the **Primary SOBs for this LLAB** (for example "7.1-7.6, 8.1-8.2").
3. Rate each **SOB** and **trait** Green, Yellow or Red. Leave **Not observed** on anything you didn't see. Not-observed items don't count for or against the cadet. Each trait has a comment box: say what you saw, especially for anything below green.
4. Fill in **What did this cadet do particularly well?** and **One area this cadet should focus on developing**. These are what the cadet's flight commander and cadre read first.
5. Set **POC follow-up** if it's needed: *Developmental* or *Significant follow-up recommended*. Follow-ups are flagged on the overview and in the staff meeting.
6. Leave **Overall** on *Work it out from the ratings* unless you have a reason to override it.
7. Click **Submit evaluation**.

![New evaluation, ratings](docs/screenshots/evals-new.jpg)

![New evaluation, comments and follow-up](docs/screenshots/evals-new-bottom.jpg)

You can edit your own evaluations later. Cadre can edit anyone's.

#### Reading the results

The **Evaluations** page has four tabs:

- **Green / Yellow / Red** puts each cadet under their latest color, by AS level, for the dates you pick. Cadets with a follow-up are tagged.

  ![Evaluations board](docs/screenshots/evals-board.jpg)

- **By SOB** shows, for each SOB and trait, the share of evaluations at each color. It's the quickest way to see what the whole class needs more time on. In this example, 10% red on 7.3 basic drill of the flight means next LLAB should drill it.

  ![Evaluations by SOB](docs/screenshots/evals-by-sob.jpg)

- **Every evaluation** is the full log. Click a row to open that evaluation.
- **Evaluators** counts how many evaluations each POC has written, so you can spread the load.

Responses from the old Google Form can be brought in through [Import](#import).

### PFRA

**PFRA** has three tabs: **Chart**, **All scores** and **Tests**.

The **Chart** shows each cadet's first complete score (hollow dot) and latest (solid dot), with the change since their first. The red line is the pass cutoff and the orange line is the "top" cutoff. Cadets below the cutoff, or with no score, are counted at the top and stand out in the chart.

![PFRA](docs/screenshots/pfra.jpg)

![PFRA chart](docs/screenshots/pfra-chart.jpg)

**To enter a test:**

1. Click **New test**. Give it a name (for example "DPFA 7.1" or "PFRA") and a date, and mark it official if it is.
2. On the test page, type each cadet's push-ups, sit-ups, run time and component points. When all four component points are filled in, the total works itself out.
3. Set **Status** for anyone who didn't complete it: *Excused*, *Profile*, *Incomplete* or *No show*.
4. Each row saves when you move to the next one.

**Cutoffs** changes the lines on the chart for this view only. The defaults come from [Admin → Settings](#settings-semesters-cutoffs-and-the-ladder). **All scores** is the full table. **Download** exports it.

### Rankings

Rankings are done on the site instead of the old Detachment Rankings Board spreadsheet. Each POC and cadre member builds their own order. Submitted lists are combined with the same method as the original board.

![Rankings](docs/screenshots/rankings.jpg)

**To submit your ranking:**

1. On an open cycle, click **Start my ranking** (or **Edit my ranking** to come back to it).
2. Click **Add** on cadets to place them, best at **1**. Drag to reorder. Leave a cadet out only if you have no basis to rank them.
3. Add a short note beside any cadet if it explains your placement. Notes go with your list, and others who can see the cycle can read them.
4. Your list saves as you go. When you're happy with it, click **Submit my ranking**.

![Building your ranking](docs/screenshots/rankings-mine.jpg)

**Combined ranking** shows the result:

- **Placements.** Each dot is one ranker's placement, colored by staff group. The bar is the average.
- **Likely rank** is the range the cadet lands in across 400 re-rankings. Where the range is wide, raters disagree.
- **Spread** shows how much raters disagree about this cadet.
- **Thirds.** Cadets are grouped into top, middle and bottom thirds.
- **PFRA** shows each cadet's latest score next to their rank.
- **Each ranker equal / Each group equal** switches whether every list counts the same, or every staff group counts the same regardless of how many people submitted from it.

![Combined ranking](docs/screenshots/rankings-combined.jpg)

The other tabs are:

- **Agreement and outliers** shows where one list is far from everyone else's.
- **Every list** shows each ranker's list side by side.
- **Who has submitted** is useful for chasing people before the board.

Cadre start ranking cycles (see [Part 5](#part-5-cadre)). POC rankings are visible to cadre only.

### Discipline

**Discipline** is the incident log: date, OPORD number, cadet, reason and the action taken. **Add entry** logs a new one, or use **More → Log a discipline entry** on a cadet's profile. Each entry also shows on the cadet's profile and in the staff meeting's Discipline slide.

![Discipline log](docs/screenshots/discipline.jpg)

POC see entries for GMC cadets; cadre see everyone. Cadets see their own entries on **My record**.

### Inspections

**Inspections** is the uniform inspection line on a phone. It replaces one scoresheet workbook per cadet: you tap only what's wrong, and the score, result and history are worked out for you.

![Scoring an inspection](docs/screenshots/inspections.jpg)

**Set up once,** at the top of the page:

- **Event.** It picks today's LLAB for you, or the most recent LLAB in the last week. Pick another event, or *No event (just the date)* for an inspection outside an LLAB.
- **Inspector.** Your name, already filled in. It goes on every result you save.

**Then, for each cadet:**

1. The page opens on the list: the roster in flight order, then by name. Filter by flight or AS level, or type a name. Anyone marked absent at the event is set aside under **Marked absent**, so you don't have to look for them.
2. Tap a cadet to open their scoresheet, with the list beside it. The **uniform** is already chosen from the uniform of the day and what they wore last (an AS100 last inspected in comparative dress stays in it, since new cadets may not have uniforms yet). Change it if it's wrong.
3. **Every item starts correct. Tap only what's wrong** (tap again to undo). Items are grouped the same way as the scoresheet: hair, cover, shirt or blouse, trousers, footwear.
4. Ask the two **knowledge** questions. Tap **Wrong** for any they miss.
5. Add a **comment** if you want one, then **Save and next** (or press **Enter**). The next cadet in line opens straight away, and the one you saved drops to **Done** with their score.

A banner confirms each save, with **Undo** if you saved the wrong one. If the cadet failed, it also offers **Log discipline**, which opens a discipline entry with the cadet, date and reason already filled in.

**Scoring** (out of 100):

| | Comparative dress | Blues | OCPs |
|---|:-:|:-:|:-:|
| Items | 12 | 22 | 20 |
| Points per item wrong | 6.67 | 3.64 | 4 |
| Appearance (dress and appearance) | 80 | 80 | 80 |
| Knowledge: 2 questions × 10 | 20 | 20 | 20 |

- **Appearance** is 80 points split evenly across the uniform's items. Each item marked wrong takes off its share.
- **Knowledge** is 10 points a question. OCPs now have the same two questions as the other uniforms, so OCP items are worth 4 points each instead of 5.
- **A fail** is both knowledge questions wrong, or a total under the pass mark (80 unless an admin changes it in [Admin → Settings](#settings-semesters-cutoffs-and-the-ladder)).
- The score and result are saved with the inspection, so changing the pass mark later doesn't rewrite old results.

Example: a cadet in comparative dress with one item wrong and one question wrong scores 80 − 6.67 + 10 = **83.3**, a pass.

**Results** at the bottom lists everything scored at this event, or switch to the whole semester. It shows the count, how many failed and the average. **Download** at the top of the page exports whichever list is showing, as Excel or CSV. **Edit** on a row reopens that inspection to fix it or delete it.

Who can do what:

- POC inspect and see GMC; cadre inspect and see everyone.
- Whoever scored an inspection, and cadre, can edit or delete it.
- Every cadet sees their own results on **My record**.

Results also show on the cadet's profile, on the roster, on the Overview and in the staff meeting's [Inspections section](#the-sections).

### Master schedule and writing the OPORD

#### Master schedule

**Schedule** is the semester plan, one block per OPORD week. For staff it's editable in place. Type straight into a line and it saves. **Enter** adds the next line, and an empty line disappears when you leave it. **+ Add event to OPORD *n*** adds to a week, and **Add OPORD** adds a week.

![Master schedule](docs/screenshots/schedule.jpg)

Under **More**:

- **Upload a schedule file** fills the schedule from a spreadsheet.
- **Export** downloads it.
- **Plan next semester** (admins) starts the next semester's schedule.

#### Writing and publishing the OPORD

The **OPORD** page lists every order with its status (draft or published). **Write the OPORD for *date*** starts next week's. It's pre-filled from the master schedule, with times and places carried over from the last OPORD.

![OPORD list](docs/screenshots/opord-list.jpg)

1. **The order.** Fill in the OPORD number, week, an optional title, **Notes for the week** (shown at the top of everyone's This week page), references and the quote.

   ![Editing an OPORD](docs/screenshots/opord-edit.jpg)

2. **Events.** For each event, set the following. Use the arrows to reorder events and × to remove one.
   - **Name**, **type** (PT, LLAB, Other) and **Mandatory PMT / Voluntary PMT**.
   - **Date**, **time**, **UOD**, **location** and **address**.
   - **Sign-ups.** Tick *Cadets sign up* and optionally set a limit. Use this for socials, extra drill and anything with a headcount.
   - **Background**, **References / CONOP**, **Admin** (weather call, alt plan) and **Point of contact**. These show under *Details* on This week.

   ![Editing OPORD events](docs/screenshots/opord-edit-events.jpg)

3. **Save draft** keeps it as a draft, which only staff can see.
4. **Save and publish** (or **Publish** on a saved draft) puts it on everyone's This week page, opens sign-ups, and adds its mandatory events to Attendance. Voluntary events don't count.
5. **Print or save as PDF** turns it into the OPORD document to send out or brief from.

You can edit a published OPORD and changes show up right away. **More** on an OPORD has **Unpublish (back to a draft)** and **Delete this OPORD**.

### Tasks for staff

Staff see two extra tabs on **Tasks**:

- **Suspense tracker.** Every suspense across the top, every cadet down the side, and who has checked it off. Use it to chase people before a due date.
- **Staff to-do.** Shared to-do items for the staff. When you post a *To-do*, pick its owner: a directorate or a person. Anyone in it can check it off.

**All posts** shows every post, including other people's, so staff can tidy up old ones.

### Flight commanders

Each flight has one commander, a POC assigned by the admin. **Only a flight's commander can change its rotation.** Cadre and admins can step in on any flight.

On **Flights**, your flight's tab has a ★. On your own flight:

- **Pick a name in any box.** It saves immediately and appears on that cadet's This week page as *Your position this week*. The current week is highlighted. Fill a few weeks ahead so cadets can prepare.
- **Edit positions** changes your flight's list of positions and how many slots each has. Flights start from the detachment's standard list.

![Flight commander editing the rotation](docs/screenshots/poc-flight-commander.jpg)

Other flights are read-only to you, with a note saying who can change them.

---

## Part 4: The staff meeting

**Staff tools → Staff meeting** is the weekly Ops debrief and wing staff, built from the week's live data. It follows the same flow as the wing staff slides, but **everything on it is clickable**, so cadre can dig into any name, event or number during the brief instead of asking someone to look it up.

![Staff meeting](docs/screenshots/meeting.jpg)

### Picking the week

The meeting opens on the week being debriefed. Early in the week (Monday to Wednesday) that's last week; from Thursday on it's the current week. The title, OPORD numbers and "upcoming week" all follow it. Use **←** / **→** or the date box to change it.

### The sections

The rail on the left lists the sections, with a badge for anything that needs attention:

| # | Section | What's on it | Click on… |
|---|---|---|---|
| 01 | **Overview** | Title slide, plus a card per section with its headline | Any card to jump there |
| 02 | **OPORD** | The debriefed week's events, with time, place, uniform and percent attended | An event for who was there and who wasn't, its sign-ups and details. *Open OPORD ↗* opens the document. |
| 03 | **Attendance** | Three views. *Ladder*: unexcused PT and LLAB rungs, with each cadet in place. *This week*: each event's breakdown. *Semester*: absences at every event, plus who is below the 90% goal. | A name for the cadet drawer; a bar for the cadets behind it |
| 04 | **Discipline** | This week's entries, and repeat names this semester | A name. *Log an entry* adds one without leaving the meeting. |
| 05 | **Inspections** | Inspected, passed, failed and average score this week; who failed this week; who has failed more than once this semester; the most common discrepancies | A name for the cadet drawer; a discrepancy for everyone marked down on it |
| 06 | **Evaluations** | Green / yellow / red by AS level, *dated this week* or *latest to date*, and the SOBs most often rated below green | A name for their evaluations; an SOB for who struggled with it and what evaluators wrote |
| 07 | **PFRA** | Average, how many have a score, how many are below the cutoff or top; a histogram; the below-cutoff and most-improved lists | A bar for the cadets in it; a name for their history |
| 08 | **Ops debrief** | Week's events, plus typed strengths, weaknesses, lessons learned / action items, highlights, GMC SOB evaluation and wellness | Event names |
| 09 | **AARs** | One card per after-action report | |
| 10 | **Upcoming week** | Next week's OPORD (published or draft), plus "also coming up" | Events |
| 11 | **Roadblocks** | One line per directorate (A1 … A9, Wing Staff); raised ones are highlighted | |
| 12 | **Other business** | Anything else, as titled cards | |
| 13 | **Questions** | Closing slide | |

![Meeting overview in present mode](docs/screenshots/meeting-present.jpg)

![OPORD section](docs/screenshots/meeting-opord.jpg)

![Attendance ladder](docs/screenshots/meeting-ladder.jpg)

![Semester attendance](docs/screenshots/meeting-semester.jpg)

![Discipline section](docs/screenshots/meeting-discipline.jpg)

![Inspections section](docs/screenshots/meeting-inspections.jpg)

![Evaluations section](docs/screenshots/meeting-evals.jpg)

![PFRA section](docs/screenshots/meeting-pfra.jpg)

![Ops debrief](docs/screenshots/meeting-debrief.jpg)

![Upcoming week](docs/screenshots/meeting-upcoming.jpg)

![Roadblocks](docs/screenshots/meeting-roadblocks.jpg)

### Clicking into the details

Click any **cadet name** and a drawer slides in with their semester at a glance:

- PT, LLAB and unexcused counts, PFRA, evaluations, inspections and discipline.
- An attendance strip, one square per event.
- Their latest three evaluations (*did well* and *focus on*) and latest three inspections.
- Discipline and observations.

From the drawer you can:

- Go to the **Full profile ↗** or start a **New evaluation ↗**.
- **Type an observation** right there. It's saved to their profile, so a comment made in the meeting doesn't get lost.
- Use **‹ ›** at the top to step through the other cadets in the same list (for example everyone on rung 2 of the ladder) without closing the drawer.

![Cadet drawer](docs/screenshots/meeting-cadet-drawer.jpg)

Clicking an **SOB** in the Evaluations section lists every cadet rated below green on it, with what the evaluators wrote. Events, bars and counts open the same kind of drawer. Press **Esc** or click outside to close it.

![SOB drawer](docs/screenshots/meeting-item-drawer.jpg)

### Talking points

The typed sections are Ops debrief, AARs, Upcoming week ("also coming up"), Roadblocks, Other business and the Overview title. Each has an **Edit** button.

1. Click **Edit**, then type one point per line. A leading dash is optional.
2. **Typing saves for everyone.** The *Saved* indicator by the week picker confirms it. Two people can fill in different sections at the same time, for example each directorate typing its own roadblock before the meeting.
3. Click **Done**.

![Editing the Ops debrief](docs/screenshots/meeting-debrief-edit.jpg)

Talking points are stored per week, so you can go back and see what was raised in any earlier meeting.

### Presenting

- **Present** fills the screen with just the deck. If the browser allows it, it goes true full screen.
- **← / →**, **Page Up / Page Down** and **space** move between sections.
- **Esc** closes a drawer, or leaves present mode.
- **Exit full screen** returns to the normal page.

Clicking still works in present mode, which is the point: put it on the projector and let cadre ask "who's on rung 3?" and click.

### Choosing sections, PowerPoint and PDF

Under **More**:

- **Choose sections** hides sections you don't need this week. It's remembered for that week.
- **Download PowerPoint** builds a .pptx of the shown sections, if wing wants slides.
- **Print slides / save as PDF** prints one section per page.

![Meeting More menu](docs/screenshots/meeting-menu.jpg)

---

## Part 5: Cadre

Cadre accounts see everything POC see, **plus POC cadets' evaluations, observations, discipline and rankings**. Everything in Part 3 and Part 4 applies to you. This part covers what's different, and how cadre typically use the site.

### What only cadre can do

- **See and rank POC.** POC rankings, and POC cadets' evaluations, observations and discipline, are visible to cadre only.
- **Start ranking cycles.** On **Rankings**, click **New ranking cycle**. Choose:
  - who is ranked (GMC or POC) and which AS levels;
  - who ranks (POC and cadre, or cadre only);
  - whether POC can see each person's list and notes, or only the combined ranking.

  Set the cycle's status to *Closed* when the board is done, so lists can't change.
- **Add and edit POC** on the roster.
- **Delete attendance events and PFRA tests.** Deleting a PFRA test also deletes every score in it. Deletes ask first and can't be undone.
- **Edit anyone's evaluations and inspections.**
- **Step in on any flight rotation.**

### A suggested weekly review (10 minutes)

1. **Staff tools → Overview.** Check attendance this week, unexcused absences, ladder moves and follow-ups flagged.
2. **Attendance → Unexcused ladder.** Look at the highlighted names (they moved up this week) and make sure the action for their rung is happening.
3. **Evaluations → Green / Yellow / Red** for the latest LLAB. Open anyone red or tagged **follow-up**, and check that a POC is on it.
4. **Evaluations → By SOB.** Look for a skill the whole class is weak on, and feed it into next week's LLAB plan.
5. **PFRA.** Check who is below the cutoff before the next test.
6. **Inspections → Results → semester.** Look for anyone failing more than once, and for a discrepancy the whole class keeps getting.
7. **Add observations** as you go. The profile is only as good as what's written in it.

### In the staff meeting

Let POC drive the deck while you click. The most useful things to click:

- **A name** on the ladder or below the goal, for their whole semester in one drawer. Type an observation there if you want it on record.
- **An SOB** in Evaluations, to see who struggled with it and what evaluators wrote.
- **A PFRA bar**, to see who is in it.
- **A discrepancy** in Inspections, to see who was marked down on it.
- **An event** in the OPORD section, to see who wasn't there.

---

## Part 6: Admins

Admins have everything cadre have, plus **Staff tools → Admin**: **Accounts**, **Units**, **Settings**, **Detachments** and **Evaluation items**. They also have **Import**.

### Accounts

![Accounts](docs/screenshots/admin-accounts.jpg)

- **New account** creates one login. Set:
  - the **display name** (how they appear, for example *C/Lastname* or *Capt Rivera*);
  - the **username** (what they type to sign in);
  - a starting **password**;
  - the **role** and **detachment**;
  - for POC and cadre, their **staff group** (used to group rankings, for example *A3/A1*);
  - for cadets, the **roster row** to link. Linking is what makes *My record* and *Your position this week* work.
- **Create several** makes many accounts at once. Enter one person per line in the form `name, username, role, group`; role is admin, cadre, poc or gmc. Cadet accounts link to their roster row automatically when the name matches exactly one cadet. **Passwords are generated and shown once**, so copy them before closing.
- **Edit** changes someone's role, group, roster link or detachment, or disables the account.
- **Reset password** sets a new password for someone who's locked out. They can change it from their own menu afterwards.
- **Delete** removes the login and that person's ranking lists. Evaluations and notes they wrote stay. To keep everything, disable the account with **Edit** instead.

When a cadet moves from GMC to POC, change their **role** here. Their tier on the roster follows their AS level unless cadre set it by hand.

### Units and flight commanders

**Units** holds the squadrons, flights, directorates and the standard list of flight positions (`Name | how many`). Posts, links and rotations can be aimed at any of these.

![Units](docs/screenshots/admin-units.jpg)

Further down the same tab:

- **Flight commanders.** Pick the POC who commands each flight. Only that person (plus cadre and admins) can change the flight's rotation and its list of positions.
- **Who's in what.** Assign every cadet a squadron, flight and directorate, and link their account, in one table. Changes save as you pick.

![Flight commanders and assignments](docs/screenshots/admin-flight-commanders.jpg)

### Settings: semesters, cutoffs and the ladder

**Semesters.** Attendance percentages, the ladder and "Add a week of events" all count within one semester. A new semester starts again at week 1 (PT 1.1, LLAB 1). **Add a semester** before the first event of the new term. Earlier semesters stay on the site, and you can pick them from the Semester menu on Attendance and on profiles.

![Semesters](docs/screenshots/admin-semesters.jpg)

**Detachment settings:**

- **PFRA: flag below** and **highlight at or above.** These are the red and orange lines on the PFRA chart, used everywhere scores are flagged.
- **Attendance goal (%).** The line on attendance bars and the "below goal" lists.
- **Inspection pass mark (out of 100).** Below it is a fail (80 by default). It applies to inspections saved from then on; earlier results keep the mark they were scored against.
- **Unexcused PT ladder** and **Unexcused LLAB ladder.** One rung per line, as `count | action`. Edit the wording to match current policy. **Back to defaults** restores the original.

![Detachment settings](docs/screenshots/admin-settings.jpg)

### Detachments

**Detachments** lists the detachments the site serves. An account set to *all detachments* sees them together, with a detachment picker in the top bar.

### Evaluation items

**Evaluation items** are the rows on the evaluation form: the SOBs (code and text) and the traits. **Add item** adds one. Untick **On the form** to retire an item; past evaluations keep their ratings for it.

![Evaluation items](docs/screenshots/admin-eval-items.jpg)

### Import

**Import** brings in the spreadsheets the detachment already keeps:

- **Attendance tracker.** The semester attendance workbook (.xlsx): cadets grouped under school names, with an EVENT row and a DATE row. It adds missing cadets, every event and every mark.
- **PFRA scores.** The PFA scores template (.csv or .xlsx).
- **Ranking lists.** One or more rankings-template CSVs.
- **LLAB evaluation form.** The Google Form responses (.xlsx or .csv).

![Import](docs/screenshots/import.jpg)

Nothing is saved until you've checked the preview and pressed **Import**. Importing the same file twice updates marks and scores instead of doubling them.

> Keep the source spreadsheets out of this repository. The repo is public, and `.gitignore` already excludes .xlsx, .csv, .pdf and the `data/` folder.

### Start-of-semester checklist

1. **Admin → Settings → Add a semester.**
2. **Schedule → More → Plan next semester**, or upload the semester's schedule.
3. **Roster.** Add new cadets. Set away status for anyone not here this semester, and update AS levels.
4. **Admin → Accounts → Create several** for new cadets. Hand out usernames and starting passwords.
5. **Admin → Units.** Set flight commanders, then assign cadets to flights, squadrons and directorates.
6. **Resources.** Check the links are still current.

---

## Part 7: The weekly rhythm

This is how a normal OPORD week runs through the site.

| When | Who | What |
|---|---|---|
| **Before the week** | A3 / OPORD writer | **OPORD → Write the OPORD**, check events, set sign-ups, **Save and publish**. Events appear on everyone's This week and in Attendance. |
| | Flight commanders | **Flights**: fill in next week's positions. |
| | Anyone | **Tasks → New post** for suspenses and announcements, aimed at the right people. |
| **Every day** | Cadets | **This week**: what's on, what's due, sign up, check off suspenses. |
| **At PT** | Whoever takes attendance | **Attendance → Take attendance** from a phone. Mark everyone present, then fix the exceptions. |
| **At LLAB** | Attendance | Same as PT. |
| | Inspectors | **Staff tools → Inspections** from a phone. Check the event, then tap what's wrong and **Save and next** down the line. |
| | Evaluators | **New evaluation** for each cadet you're assigned, the same day while it's fresh. |
| **After a PFRA** | PFRA team | **PFRA → New test**, then enter scores. |
| **As things happen** | All staff | **Add observation** on profiles; **Discipline → Add entry** for incidents; set **Pending** marks to Excused or Unexcused once decided. |
| **Before the staff meeting** | Each directorate | **Staff meeting → Roadblocks / Ops debrief / AARs → Edit** to type your points. |
| **Staff meeting** | Ops presents, cadre click | **Present**, walk the sections, and click into whatever needs a closer look. |
| **Ranking season** | Cadre | **New ranking cycle**. POC and cadre each **Submit my ranking**, then review the **Combined ranking**. |

---

## Part 8: FAQ and troubleshooting

**I forgot my password.**
Ask the admin to reset it, then change it from the menu under your name.

**I signed in and see "Almost there."**
Your account doesn't have a role yet. Ask the admin.

**My attendance looks wrong.**
Open **My record** to see how each event was marked. *Not taken yet* doesn't count. If a mark is wrong, tell your flight commander or the A3. Staff can fix it in seconds.

**How was my inspection scored?**
Open **My record → Inspections**. It lists what was marked wrong on each one and explains the math: 80 points for appearance, split evenly across the uniform's items, and 10 for each of the two knowledge questions. Both questions wrong, or a score under 80, is a fail.

**Why isn't my position showing on This week?**
Either your flight commander hasn't filled in this week yet, or your account isn't linked to your roster row. Ask the admin to check **Admin → Accounts**.

**I can't change a flight's rotation.**
Only that flight's commander can, plus cadre and admins. The admin sets commanders under **Admin → Units**.

**An event isn't in Attendance.**
Was the OPORD published? Only mandatory events from published OPORDs are added. Otherwise use **Add a week of events** or **More → Add one event**.

**The numbers in a page look stale.**
The site caches data for about a minute to stay fast. Refresh the page to load the latest.

**Something saved by mistake.**
Most things can be changed back: re-tap the right status, edit the post or evaluation, or clear the line. Deleting an event or a PFRA test can't be undone, which is why only cadre can do it and it asks first.

**Who can see what I write in an observation or evaluation?**
Staff and cadre: POC for GMC cadets, cadre for everyone. Never the cadet. Write it as if the cadet's flight commander and the cadre will read it, because they will.

**Does it work on my phone?**
Yes. Use it from the browser and add it to your home screen for one-tap access.

---

## Part 9: For developers

A static site (plain HTML, CSS and JavaScript modules, no build step) on GitHub Pages, with [Supabase](https://supabase.com) for logins and the Postgres database. Access rules live in the database as row-level security, in [`supabase/migrations/`](supabase/migrations/). This repo holds code only, never cadet data.

To set up a copy, follow [SETUP.md](SETUP.md).

### Working on it locally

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

After changing any file under `js/` or `css/`, run `python3 scripts/bump-version.py` so browsers pick up the new version.

### Database changes

New migrations go in `supabase/migrations/`. On the hosted project, run them in the Supabase SQL Editor. New tables need explicit grants to `authenticated` as well as row-level security policies.
