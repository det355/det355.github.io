# Tiger HQ

The detachment site for AFROTC Det 355, The Flying Tigers: <https://det355.github.io/>

It replaces the pile of spreadsheets, forms and slide decks a week runs on. The weekly OPORD and sign-ups, suspenses, PT and LLAB attendance, PFRA scores, LLAB evaluations and Form 2s, uniform inspections, cadet rankings, discipline, flight rotations, the wing's org chart, taskings and RFFs, and the Wednesday staff meeting all live in one place and feed each other. Mark someone unexcused at PT and the ladder, their profile and the staff meeting slide all update. Fail someone at the inspection line and it's on their profile, their own record and the staff meeting before the LLAB is over. Task your PFO with a CONOP from the org chart and it lands on their list and on your POAM, then climbs the chain one greenlight at a time once they submit it.

This README is the user guide. It walks through the site by role:

- **[GMC cadets](#part-2-gmc-cadets)** read the week, sign up, check off suspenses and see their own record.
- **[Anyone with a job on the org chart](#part-3-taskings-rffs-poams-and-the-org-chart)**, GMC included, takes taskings and RFFs and greenlights work on its way up the chain.
- **[POC](#part-4-poc-cadet-staff)** run the week: OPORDs, attendance, evaluations and Form 2s, inspections, PFRA, rankings, flights, taskings, RFFs and the staff meeting.
- **[Cadre](#part-6-cadre)** see everything, review the trends and drive the staff meeting.
- **[Admins](#part-7-admins)** handle accounts, settings and the org chart.

> **About the screenshots.** Every screenshot uses made-up sample cadets (names, scores, evaluations, Form 2s, inspections, notes and discipline are all invented). No real cadet data appears in this repository. Every screenshot shows the current design (December 2026).

---

## Contents

- [Part 1: Getting started (everyone)](#part-1-getting-started-everyone)
  - [Signing in](#signing-in)
  - [Roles: who sees what](#roles-who-sees-what)
  - [Getting around](#getting-around)
- [Part 2: GMC cadets](#part-2-gmc-cadets)
  - [Today](#today)
  - [Calendar: the week and the semester](#calendar-the-week-and-the-semester)
  - [OPORDs and sign-ups](#opords-and-sign-ups)
  - [To-do: suspenses and announcements](#to-do-suspenses-and-announcements)
  - [Posting your own suspense or announcement](#posting-your-own-suspense-or-announcement)
  - [Flights and Resources](#flights-and-resources)
  - [Taking your flight's attendance](#taking-your-flights-attendance)
  - [My record](#my-record)
- [Part 3: Taskings, RFFs, POAMs and the org chart](#part-3-taskings-rffs-poams-and-the-org-chart)
  - [The org chart](#the-org-chart)
  - [Taskings on your to-do](#taskings-on-your-to-do)
  - [Giving out a tasking](#giving-out-a-tasking)
  - [How a tasking moves](#how-a-tasking-moves)
  - [RFFs](#rffs)
  - [POAMs](#poams)
  - [Who sees what in Taskings](#who-sees-what-in-taskings)
- [Part 4: POC (cadet staff)](#part-4-poc-cadet-staff)
  - [Staff overview](#staff-overview)
  - [People and cadet profiles](#people-and-cadet-profiles)
  - [Attendance](#attendance)
  - [LLAB evaluations](#llab-evaluations)
  - [Form 2s](#form-2s)
  - [Fitness (PFRA)](#fitness-pfra)
  - [Rankings](#rankings)
  - [Discipline](#discipline)
  - [Inspections](#inspections)
  - [The semester schedule and writing the OPORD](#the-semester-schedule-and-writing-the-opord)
  - [Posts and the suspense tracker](#posts-and-the-suspense-tracker)
  - [Flight commanders](#flight-commanders)
- [Part 5: The staff meeting](#part-5-the-staff-meeting)
- [Part 6: Cadre](#part-6-cadre)
- [Part 7: Admins](#part-7-admins)
- [Part 8: The weekly rhythm](#part-8-the-weekly-rhythm)
- [Part 9: FAQ and troubleshooting](#part-9-faq-and-troubleshooting)
- [Part 10: For developers](#part-10-for-developers)

---

## Part 1: Getting started (everyone)

### Signing in

Go to <https://det355.github.io/> and sign in with the **username** and password your admin gave you. It's a username, not your school email.

![Sign-in page](docs/screenshots/sign-in.jpg)

There is no self sign-up. If you don't have an account, or you've forgotten your password, ask the Tiger HQ admin. They can create the account or reset the password in a minute.

**Change your password the first time you sign in.** Click your name at the bottom of the menu (on a phone, tap **Me**) and choose **Change password**. **Sign out** is in the same place. Use it on any shared computer.

The first time you sign in, a short **welcome tour** walks through the menu, one stop at a time, lighting up each part as it goes. There are two: GMC cadets get the **GMC tour** (the week, sign-ups, suspenses, My record) and POC, cadre and admins get the **POC tour** (attendance, taskings, staff tools, the staff meeting). Skip it if you like; **Welcome tour** in the same account menu runs yours again whenever you want. Staff can take either one from **Settings → Welcome tour**, to see exactly what a new cadet sees.

![The welcome tour](docs/screenshots/welcome-tour.jpg)

![Account menu](docs/screenshots/account-menu.jpg)

If you see **Almost there**, you're signed in but your account doesn't have a role yet. Ask the admin to give you one.

![Account waiting for a role](docs/screenshots/pending.jpg)

The site works on phones and iPads. Attendance, sign-ups, checking off suspenses and accepting or greenlighting taskings are built to be done from a phone. An iPad held upright gets the phone layout with the bar along the bottom; turned sideways it gets the laptop layout with the menu down the left. Small links and buttons get a bigger tap area on touch screens. Details a laptop shows when you hover (an attendance dot's date and status, an inspection's comment) appear when you tap them on a phone or iPad, with an Open button where there is a page to go to. On an upright iPad the org chart stays readable and you swipe sideways for the rest, or tap List. It needs iPadOS or iOS 16.4 or later (an older iPad shows a message saying to update), or a current Chrome, Safari, Edge or Firefox on a computer.

### Roles: who sees what

Every account has one role. The database enforces these rules, not just the menus. Someone who isn't allowed to see a record never receives it.

| | GMC | POC | Cadre | Admin |
|---|:-:|:-:|:-:|:-:|
| Today, the Calendar, OPORDs, sign-ups, flights, resources | Yes | Yes | Yes | Yes |
| Post suspenses and announcements | Yes | Yes | Yes | Yes |
| The org chart, and the taskings and RFFs they're on (To-do) | Yes | Yes | Yes | Yes |
| Everyone's taskings, RFFs and POAMs | With a job on the org chart | Yes | Yes | Yes |
| Give out taskings and write RFFs | | Yes | Yes | Yes |
| Their own attendance, PFRA, evaluations, Form 2s, inspections and discipline (My record) | Yes | Yes | Yes | Yes |
| Staff tools: people, attendance, evaluations and Form 2s, fitness (PFRA), rankings, discipline, inspections, staff meeting | | Yes | Yes | Yes |
| Take attendance | Their own flight, in a week they're its ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL | Everyone, or once an admin picks an [attendance office](#who-can-change-attendance), that office and the offices above it (and each flight commander their own flight) | Everyone | Everyone |
| Evaluations, Form 2s, observations, discipline and inspections for **GMC** cadets | | Yes | Yes | Yes |
| Evaluations, Form 2s, observations, discipline and inspections for **POC** cadets | | | Yes | Yes |
| Add and edit GMC on the roster | | Yes | Yes | Yes |
| Add and edit POC on the roster | | | Yes | Yes |
| Rank GMC | | Yes | Yes | Yes |
| Rank POC, see POC rankings | | | Yes | Yes |
| Start ranking cycles; delete attendance events and PFRA tests | | | Yes | Yes |
| Greenlight or send back any step; edit or cancel anyone's tasking | | | Yes | Yes |
| Change a flight's rotation | | That flight's commander | Yes | Yes |
| Sign an OPORD as the CW/CC | | The CW/CC on the org chart | | |
| Approve or disapprove an OPORD as the OFC | | | Yes | Yes |
| Set an event's required Form 2 competencies | | If cadre picked them | Yes | Yes |
| Accounts, roles, semesters, settings, to-do owners and the org chart | | | | Yes |

A few important limits:

- **Cadets never see observations or rankings, or anyone else's evaluations, Form 2s, discipline or inspections.** On **My record** a GMC cadet sees their own attendance, PFRA, LLAB evaluations, Form 2s, inspections and discipline, and nothing about anyone else.
- **Observations are for staff eyes only.** A cadet can't read what staff wrote about them.
- **POC can't see each other's evaluations, Form 2s, observations, discipline or inspections.** Only cadre can. (Each POC still sees their own on My record.)
- **Taskings are open to the whole staff.** Every POC, and every cadet with a job on the org chart, can read every tasking, RFF and POAM, notes included. Write them like a staff email.

### Getting around

The menu sits down the left side on a laptop. On a phone it's a bar along the bottom (**Today**, **To-do**, **Calendar**, **Wing** and **Me**), and **Me** opens everything else.

- **Today** is home: what's next, what's waiting on you, and the rest of the week.
- **To-do** is everything you have to act on: taskings and RFFs to accept, work to greenlight, and suspenses to check off. The orange number on it counts what needs you. Your own posts are a tab here too.
- **Calendar** is the week (the OPORD brief, every event, sign-ups) or, with **Semester**, the whole term.
- **Wing** is the **Org chart**, this week's **Flights**, **Resources** and, for staff, **People** (the roster).
- **Taskings** shows every office's POAM and the RFFs ([Part 3](#part-3-taskings-rffs-poams-and-the-org-chart)). It's there for staff and for any cadet with a job on the org chart.
- **Staff tools** (POC, cadre and admins) lists **Overview**, **Attendance**, **Evaluations**, **Fitness (PFRA)**, **Rankings**, **Discipline**, **Inspections** and **Staff meeting**.
- A GMC cadet who is their flight's ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL this week gets **Attendance** too, under the flight's name (see [Taking your flight's attendance](#taking-your-flights-attendance)).
- At the bottom: **My record**, **Settings** (import and admin, for staff) and **Tiger terms**, the glossary.

![Today, with the menu](docs/screenshots/today.jpg)

When a place has more than one page, its pages show as tabs across the top. The unit patch and **Tiger HQ** at the top of the menu always take you back to Today.

**Search & go.** Press **/** on the keyboard, or click **Search & go** (the magnifying glass on a phone), and type. It finds pages, people, events and Tiger terms. Use the arrow keys to move and **Enter** to open. A word with a dotted underline, like **UOD** or **LLAB**, is a Tiger term: tap it for what it means.

![Search & go](docs/screenshots/finder.jpg)

Other conventions used across the site:

- **How this works.** Most pages have this link under the title. It explains the rules behind the page, like how percentages are worked out or who can see what.
- **Saving.** Most things save as soon as you change them, such as attendance taps, schedule edits, flight positions and meeting notes. Forms with a **Save** or **Submit** button save when you press it.
- **Download.** Download menus export what you're looking at to Excel or CSV.
- **Filters.** Lists of cadets have a search box and a **Filters** button (GMC/POC, AS level, school and status). The button shows how many filters are on, and **Clear filters** resets them.
- **Linked names.** A name in a table almost always opens that cadet's profile.
- **Printing.** Any page prints on white, without the menu or buttons. The Calendar week and a cadet profile make a clean handout.

---

## Part 2: GMC cadets

As a GMC cadet you have **Today**, **To-do**, **Calendar**, **Wing** and **My record**. Taskings you're on come up in To-do too; [Part 3](#part-3-taskings-rffs-poams-and-the-org-chart) covers how they work.

### Today

This is your home page and the one to check every day.

1. **Next up.** The next event: when, where and what to wear (UOD). If it takes sign-ups, **Sign up** is right there.
2. **Waiting on you.** Taskings to accept, work to greenlight and suspenses you haven't checked off, with the buttons on each. **My to-do** has the full list.
3. **Your position this week**, if your flight commander has put you in the rotation (Guidon Bearer, Flt/PTL and so on). If it's a position that takes attendance, **Take attendance** is right under it.
4. **Your attendance** this semester, **announcements**, and the rest of **this week**.

![Today](docs/screenshots/today.jpg)

### Calendar: the week and the semester

**Calendar** opens on this week. The top says which OPORD it is and the dates; the arrows step a week at a time.

- **Week brief.** The OPORD's notes for the week, and **Read the OPORD** for the full order.
- **Your position**, and for staff, how many events still need attendance.
- **Every day of the week**, with each event's time, place and uniform. Tap **Details** for the background, references, SOB, the weather call and the point of contact. Days with nothing on them say so.

![The Calendar's week](docs/screenshots/calendar-week.jpg)

**Mandatory** events have no tag. **Voluntary** and **Non-PMT** events say so and don't count toward attendance. Events with sign-ups show how many people are signed up and how many spots are left. Tap **Sign up** to take a spot, or **Cancel** to give it back.

**Semester** switches to the whole term, one block per OPORD week. Click an OPORD number to open that week. It's read-only for cadets; staff edit it from here (see [The semester schedule](#the-semester-schedule-and-writing-the-opord)).

![The Calendar's semester view](docs/screenshots/calendar-semester.jpg)

### OPORDs and sign-ups

**Read the OPORD** on the Calendar (or **All OPORDs** in the Semester view) opens the operations orders. Opening one shows its sign-ups at the top, then the OPORD document itself, laid out like the detachment's paper OPORD:

- **The cover.** The detachment, the OPORD number and its dates, then the **Operations Overview**: every event in date order, grouped as Mandatory PMT, Voluntary PMT and Non-PMT, and colored by type (PT red, LLAB blue, Extra Drill orange). Below it are the references, the week's notes and the quote.
- **Each event.** **1. Mission**: the background, date and time, UOD, location and address, the SOB for an LLAB, and references. **2. Admin**: whether it's on, the forecast and the impact plan. **3. Point of Contact.**
- **The approval block.** The CW/CC's signature, and the OFC's approve or disapprove with the date (see [Approving an OPORD](#approving-an-opord)).

**Print or save as PDF** gives you a clean copy. On a phone the document shrinks to fit the screen.

![OPORD with sign-ups](docs/screenshots/opord-signups.jpg)

![The OPORD document](docs/screenshots/opord-document.jpg)

![An event in the OPORD](docs/screenshots/opord-event.jpg)

### To-do: suspenses and announcements

**To-do** collects everything aimed at you:

- **Taskings and RFFs** you're on, with **Accept**, **Decline**, **Greenlight** or **Send back** right on each one ([Part 3](#part-3-taskings-rffs-poams-and-the-org-chart)).
- **Suspenses.** Things you have to do by a date. Each has a checkbox. Checking it tells staff you're done, and they can see who has and hasn't. They're in order of due date.
- **Announcements.** Information, with nothing to check off. They come down after their date, or after two weeks if they have none.

![To-do](docs/screenshots/todo.jpg)

If a suspense has a link (a form, a document), **Open link** takes you to it. The author is shown under each post so you know who to ask.

A suspense is a checkbox for a group: bring your PT gear, fill in a form. Work that one person gives another, with something to hand in and a chain of approvals, is a [tasking](#part-3-taskings-rffs-poams-and-the-org-chart).

### Posting your own suspense or announcement

Anyone can post, GMC included. For example, a flight leader might set a suspense for their flight, or an AS200 might announce a study group.

1. Open the **My posts** tab on **To-do** and click **New post**.
2. Pick the **Type**: Suspense (has a checkbox and usually a due date) or Announcement.
3. Fill in the **Title**, **Details** and, if there is one, a **Link** and a **Due** date.
4. Under **Who it's for**, choose the audience. You can pick everyone, GMC, POC, cadre, an AS class, a flight or a directorate, and you can combine them. Only those people will see the post.
5. Click **Post**.

![New post dialog](docs/screenshots/gmc-new-post.jpg)

Your posts are under **My posts**, where you can edit or delete them.

### Flights and Resources

- **Wing → Flights** shows this week's positions, one card per flight, with your own flight first and your name highlighted. **Whole rotation** shows the whole semester for a flight, week by week, so you can see when you're up next.

  ![Flights](docs/screenshots/gmc-flights.jpg)

- **Wing → Resources** holds links and documents from staff, grouped by category: getting started, uniforms, fitness, forms and so on. Use the search box to find one quickly.

  ![Resources](docs/screenshots/resources.jpg)

### Taking your flight's attendance

In a week you're your flight's **ACCO**, **DACCO**, **Flt/CC**, **Flt/CD** or **Flt/PTL** in the rotation, you take your flight's attendance. **Attendance** shows up in the menu under your flight's name, **Take attendance** is under your position on Today, and each event that still needs marking is in **Waiting on you**.

![Taking your flight's attendance](docs/screenshots/attendance-flight.jpg)

It's the same sheet staff use (see [Attendance](#attendance)), listing your flight only:

1. **Take next** is the event to do now. **Check-in mode** is for a phone at the door: tap a name and they're Present.
2. On the full sheet, **Mark everyone not marked as Present**, then fix the exceptions: **Late**, **Exc** (Excused), **Pnd** (Pending) or **Unx** (Unexcused). Each tap saves right away.
3. Add a **Note** where it helps, like "5 min late".

Your marks go straight onto the detachment's tracker, under your name, and staff can see and change them. You can mark your own flight, for that week's events, from its Monday through the Monday after. The tab goes away after that, and the next week's ACCO, DACCO, Flt/CC, Flt/CD and Flt/PTL take over. POC, cadre and admins take attendance for everyone, any week.

### My record

**My record** is your own semester. The top shows your PT and LLAB attendance, unexcused count, latest PFRA, latest inspection, the color of your latest LLAB evaluation and your latest Form 2 score. Use **Semester** at the top to look back at an earlier one. Below that:

- **Evaluations.** Every LLAB evaluation written about you this semester, newest first: the date and event, who evaluated you, the overall color, anything rated below green, what you did well, what to focus on, the evaluator's comments and any follow-up they recommended. Under them is a grid of every SOB and trait you were rated on, one column per evaluation, so you can see what's improving. A shaded row was below green more than once. GMC always see this section; POC see it once they've been evaluated.
- **Form 2s.** Every Form 2 filled out on you this semester: the event, who assessed you, your score and pass or fail, the competencies the event required, everything else marked +1 or −1 and why, and the assessor's comments. **Open** shows it in the Form 2's own layout, and **Download PDF** saves them all as the form. A grid under them shows every competency you were marked on, one column per Form 2. GMC always see this section; POC see it once they have a Form 2.
- **Attendance.** Every event this semester with how you were marked.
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

## Part 3: Taskings, RFFs, POAMs and the org chart

Taskings are work that moves along the chain of command. The admin types up the wing's org chart once. From then on, staff click a name on it to give that person a tasking: write the FTX CONOP, count the guidons, staff the Holiday Social. The cadet accepts it, does the work and submits it with a link. Then it climbs the chain one greenlight at a time, for example PFO → A3 → CW/CD → CW/CC, and anyone along the way can send it back with notes. An RFF works the same way, except that everyone it names accepts their part first.

Everyone has **To-do** and the **Org chart**. The **Taskings** section (**By office** and **RFFs**) is for POC, cadre, admins and any GMC cadet who holds a job on the org chart. A GMC cadet can be in a flight and hold a wing job in a directorate at the same time. Both count.

### The org chart

**Wing → Org chart** draws the wing's chain of command. A solid line means *reports to* and a dashed line means OPCON. A dashed orange line with square corners is a **communication line**: two offices that task each other across the chain, like A35 Future Ops and A4/7 Support. An office with several lines gets one trunk that branches to each office it talks to. Open positions have a dashed outline. Your own boxes are outlined in orange and tagged **You**. Each directorate gets its own color, and a flight commander's box links to that flight's rotation.

![The org chart](docs/screenshots/jobs-org-chart.jpg)

- **Find a name or position** highlights the matching boxes.
- **− / Fit / +** zoom. Drag the chart sideways to move around it. Hover over a box to light up its chain of command and its communication lines.
- **Print** fits the chart to the page.
- **List** shows the same chart as an indented list. Phones open on the list.

**Click a name** to see that person's positions, who they report to, which offices they have communication lines with, and how many open taskings they have. Staff also get the buttons: **Task them**, **New RFF with them**, **Their taskings** (that person's own POAM) and **Profile**.

![Clicking a name on the org chart](docs/screenshots/jobs-org-person.jpg)

Only the admin changes the chart. See [Building the org chart](#building-the-org-chart).

### Taskings on your to-do

**To-do** is your own list. The orange number on **To-do** in the menu counts what's waiting on you.

![To-do](docs/screenshots/jobs-my-jobs.jpg)

- **Waiting on you.** Everything that needs a move from you, with the buttons right there, most urgent first. **Taskings**: taskings and RFFs to **Accept** or **Decline**, work to **Greenlight** or **Send back** (with a link to open it first), and anything sent back to you to fix. **Standing duties**, for staff: what your office owns this week, like filling a flight's rotation or writing next week's OPORD. Events that still need attendance share one **Take attendance** row, with a button for each event; it turns red once one of them is past.
- **Rankings to submit.** Staff only, while a ranking is open and you haven't sent your list. It isn't part of the orange count.
- **You're doing.** Taskings you've accepted and haven't finished.
- **You gave out.** Taskings you sent that are still open, and where each one is. Staff only.
- **Done.** Approved, declined and cancelled taskings you were part of.
- **Your positions.** Where you sit on the org chart, with your chain of command.

What's waiting on you shows on **Today** too.

A GMC cadet with a wing job sees the same page, minus the buttons for giving out work:

![To-do for a GMC cadet with a wing job](docs/screenshots/jobs-my-jobs-gmc.jpg)

### Giving out a tasking

POC, cadre and admins can give out taskings. Click a name on the org chart and choose **Task them**, or click **New tasking** on To-do.

![New tasking](docs/screenshots/jobs-new-tasking.jpg)

1. **To.** One or more people anywhere on the chart, up, down or across. Type a name or an office.
2. **What needs doing**, plus any **Details**: what done looks like, references, who to coordinate with.
3. **Suspense**, and a **Link** if there's a template or a doc to start from.
4. **Sending as.** If you hold more than one position, pick the one you're tasking from. It starts on the position the person you picked reports to, or failing that, the one with a communication line to their office.
5. **Greenlights, in order.** Who has to approve the work once it's done. It starts with your own position. The positions above you, and the offices your position has communication lines with, are offered as **+** buttons, so *A34 PFO → A1/3 Operations → CW/CD → CW/CC* takes three clicks and *A34 PFO → A4/7 Support* takes one. **Add a step** takes any office or any cadre member. The arrows reorder the steps, and a step can have its own **Due** date. With no steps at all, the tasking is done as soon as it's submitted.
6. **Send tasking.**

Each step waits on whoever held that position when you sent it. If a position has two people, either one can greenlight.

### How a tasking moves

Open a tasking to see where it is. The strip across the top reads left to right: who it's from, who's doing it, each greenlight in order, and the final approval. The box under it says what happens next. If the next move is yours, its button is in that box.

![A tasking](docs/screenshots/jobs-tasking.jpg)

1. **Tasked.** Each person accepts it, or declines with a reason the sender sees.
2. **Done.** Add the link to your work and click **Submit for greenlight**. If you're also the first step (say the A3 tasks the PFO with a CONOP that the PFO greenlights first), submitting counts as that greenlight and it goes straight to the next step. The box tells you which before you click.
3. **Greenlights.** Each step in turn sees it under **Waiting on you**. **Greenlight** passes it up, with an optional note. **Send back** needs a note and returns it to whoever's doing the work. Once they fix it and resubmit, it picks up at the step that sent it back. Earlier greenlights stand.
4. **Approved.** The last greenlight closes it out.

The **Activity** panel keeps every move with its time, and anyone on the tasking can **Add note** there. Whoever sent it can **Edit** it (steps already greenlit stay as they are), cancel it or reopen it. Cadre can greenlight or send back any step, and edit or cancel any tasking, so nothing gets stuck when someone is away.

### RFFs

An RFF (request for forces) names who each event needs, what they do and for how long. **Taskings → RFFs** lists them. **New RFF**, or **New RFF with them** on the org chart, opens the builder:

![The RFF builder](docs/screenshots/jobs-rff-builder.jpg)

1. Pick the **Week of**, then fill in the **Title**, an **Accept by** date and **1. Mission**.
2. **2. Task organization** has one table per event. **Fill events from the week of …** pulls that week's events from the OPORD (or from the master schedule if there's no OPORD yet). In **Staff**, type names or positions. Anything that isn't on the roster, like *All POC*, is kept as written.
3. **Then approved by** is the route once everyone has accepted. It starts with the CW/CC.
4. **Named** lists everyone who'll be asked to accept. The **Signature block** is filled in from your position.
5. **Save draft** keeps it to yourself. **Send for acceptance** sends it out.

Everyone named sees their part under **Waiting on you**, and accepts or declines it. Once the last person accepts, the RFF goes up the route by itself. If you change it while it's out, only the people whose part changed are asked again. Once it's with an approver it's locked, unless it's sent back. Then fix it and click **Send again**.

Opening an RFF shows the document as it prints, with a ✓ by everyone who has accepted and a **?** by everyone who hasn't yet:

![An RFF out for acceptance](docs/screenshots/jobs-rff.jpg)

### POAMs

**Taskings → By office** shows every tasking in motion. Pick **Whole wing** to see everything, or an office from the list at the top to see its POAM: every tasking given to or by anyone in that office or under it.

![POAMs](docs/screenshots/jobs-poam.jpg)

- **The counts** across the top: open, late, in review and approved.
- **Each row**: the task and who it's from, the suspense, the final due date (the last step's), the CIC(s), progress and the latest note. Late rows are flagged.
- **The dots** are the steps: accepted, submitted, then each greenlight. Green is done, the ringed dot is where it is now, and red was sent back. Under them is who it's waiting on.
- **Open / Done / All** and the search box filter the list. **Download** exports it to Excel or CSV.

**Their taskings** on the org chart opens one person's own POAM.

### Who sees what in Taskings

- **Everyone** sees the org chart, plus any tasking or RFF they sent, are doing or are a greenlight on.
- **POC, cadre, admins and cadets with a job on the org chart** see every tasking, RFF and POAM, notes included, so the whole staff can see what everyone is working on. Drafts stay private to whoever wrote them.
- **POC, cadre and admins** can give out taskings and write RFFs.
- **The database checks every move.** Only the person whose turn it is (or cadre) can accept, submit, greenlight or send back, and editing a tasking can't fake a greenlight.

---

## Part 4: POC (cadet staff)

POC accounts have everything GMC have (Parts 2 and 3), plus **People** under Wing and the **Staff tools** in the menu. This part covers each staff page.

### Staff overview

**Staff tools → Overview** answers "how is the wing doing this week?" It's for looking, not doing: anything that needs you (taskings, rankings, attendance to take) is on [your to-do](#taskings-on-your-to-do). It shows:

- **The numbers.** Active cadets (GMC and POC), attendance (present or late, out of the resolved marks: present, late and unexcused, at events that count), unexcused marks, and evaluation follow-ups flagged in the last three weeks. A week to come says *Not yet recorded* rather than 0.
- **Events and attendance.** The week's events in date order, with how many marks each has and how many are unexcused, or *No attendance records yet*. Click one to open its attendance sheet.
- **Master schedule.** Anything on the schedule that week that isn't already an attendance event, like a social or a planning meeting.
- **Attendance exceptions.** Who was unexcused and where, with the note, and who moved up the [unexcused ladder](#attendance).
- **Evaluation follow-ups**, Developmental and Significant, from the last three weeks.
- **Inspections**, once any are scored: how many were inspected, how many failed and the average, and each failure with its score and what was wrong. POC see GMC results; cadre see everyone's.
- **Discipline**, when there's an entry that week.

Names link to the cadet's profile.

![Staff overview](docs/screenshots/staff-overview.jpg)

**Staff meeting slides** jumps straight to [the staff meeting](#part-5-the-staff-meeting) for this week. Use **← Previous / Next →** or **Go to** to look at another week.

### People and cadet profiles

**Wing → People** lists every cadet with their AS level, school and flight. Search by name, or open **Filters** for GMC/POC, AS level, school and status. *Active only* hides cadets who are away this semester, for example on study abroad or medical leave. **Download** exports the list.

![People, with Filters open](docs/screenshots/people-filters.jpg)

- **Add cadet** creates a roster row. POC can add and edit GMC; cadre add and edit POC.
- **Edit** on a row (it shows when you point at the row) changes the cadet's details. To take someone off the active roster for a semester, set their status to away and give a reason. Their history is kept.
- **Last inspection** shows each cadet's latest result (hover for the date and what was wrong). **Inspect** on a row opens the [inspection line](#inspections) with that cadet already picked, and the **Inspections** button at the top opens it for everyone.

**Click a name to open their profile.** The profile is the cadet's whole semester on one page:

- **Tiles.** PT and LLAB attendance with a bar against the goal, unexcused count, latest PFRA with change since their first, evaluation colors, follow-ups, Form 2s passed (with the latest score), suspenses done and inspections passed (with the latest score).
- **Evaluations.** Every evaluation as a card, then a table of the SOBs and traits rated below green, by date. A dot means the evaluator left a comment. Click **Show all rated** to see every item.
- **Form 2s.** Every Form 2 as a card, a grid of every competency marked across them, and **Download PDF**.
- **Comments and observations.** One feed of evaluation and Form 2 comments, observations, ranking notes, discipline and inspection discrepancies, which you can filter.
- **Inspections.** Every inspection this semester with the score, uniform and what was wrong.
- **Attendance** for every event.

![Cadet profile](docs/screenshots/cadet-profile.jpg)

![Cadet profile, evaluations](docs/screenshots/cadet-profile-evals.jpg)

The buttons along the top:

- **Semester** switches to an earlier semester.
- **Add observation** records something you saw at PT, LLAB, in class or around the detachment. Staff and cadre can read it; the cadet can't. Use it often: it's what makes the profile useful at ranking time and at the staff meeting.
- **New evaluation** opens the evaluation form with this cadet already picked.
- **More** has **Fill out a Form 2**, **Score an inspection**, **Log a discipline entry** and **Print this profile**, which gives a one-cadet packet for counseling or a board.
- The small links under the buttons (for example *C/Alvarez →*) step to the previous and next cadet by name.

### Attendance

Attendance has three views: **Events**, **Tracker** and **Unexcused ladder**.

**Who can change it.** Once an admin picks an [attendance office](#who-can-change-attendance), only the POC in that office and the POC above it in the chain can take or change everyone's attendance, plus cadre and admins. Each flight commander still marks their own flight: on the sheet their flight is listed first with the status buttons, check-in lists only their flight, and **Edit marks** opens only their flight's squares. The GMC flight roles (ACCO, DACCO, Flt/CC, Flt/CD, Flt/PTL) still take their flight's attendance that week, as before. Every other POC still sees all of it, but the sheets are view only: there's a **View only** note saying who can change it, and no status buttons, **Check-in mode** or **Edit marks**. Until an office is picked, every POC can.

#### Events: taking attendance

**Events** puts the next event that needs marking at the top, with **Take attendance** and **Check-in mode**. Below it is every PT, LLAB and other event this semester, by week, with how many cadets have been marked, the percent attended and the unexcused count. Older weeks fold away under **Earlier weeks**.

![Attendance events](docs/screenshots/attendance-events.jpg)

Where events come from:

- **Publishing an OPORD** adds its mandatory events automatically. This is the normal way.
- **Add a week of events** creates PT *n*.1, LLAB *n* and PT *n*.2 for the coming week, numbered after the last week this semester. Untick any you don't need and fix names or dates before saving.
- **More → Add one event** creates a one-off.
- An event marked **not counted** (such as Extra Drill) can be marked, but it doesn't affect anyone's percentage.

Each flight's ACCO, DACCO, Flt/CC, Flt/CD and Flt/PTL for the week can mark their own flight at that week's events too (see [Taking your flight's attendance](#taking-your-flights-attendance)). Their marks show up here like anyone's.

**To take attendance:**

1. Click **Take attendance** (or **Open**) on the event.
2. If nearly everyone came, click **Mark everyone not marked as Present** first. Then fix the exceptions.
3. For each exception, tap the status: **P** (Present), **Late**, **Exc** (Excused), **Pnd** (Pending) or **Unx** (Unexcused). Each tap saves immediately. The × clears a mark.
4. Add a **Note** where it helps, for example "Class conflict", "5 min late" or "Approved by cadre". The note saves when you click away.

![Taking attendance](docs/screenshots/attendance-take.jpg)

The totals at the top update as you go. Use the search and filters to find someone fast, or to work school by school. Cadets an event doesn't apply to (by AS level) aren't listed for it.

**Check-in mode** is for the door, on a phone. Everyone not marked yet is a big button: tap a name and they're Present, and they drop off the list. **Undo** puts a mark back. Search finds a name fast, and **Everyone** shows the whole list. When the line's done, open the **Full sheet** to mark the rest Late, Excused or Unexcused.

![Check-in mode on a phone](docs/screenshots/attendance-checkin.jpg)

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

**Tracker** is the semester grid. Every cadet is down the side, grouped by school, with their PT %, LLAB % and unexcused count pinned next to their name. Every event is across the top, grouped by week and dated, with a blue line under PT and an orange line under LLAB.

- **Reading it.** Present is a small green dot, so Late, Excused, Pending and Unexcused stand out. A dashed ring is a past event nobody has marked yet. A striped square means the event isn't required for that AS level, and an orange corner means the mark has a note. Hover a square for the details.
- **Turnout %** along the bottom is each event's attendance. Red percentages are below the attendance goal.
- It opens at the latest events. Click an event name to open its sheet, and **Download** exports the grid.
- **Edit marks** (staff who can change attendance) lets you change marks right on the grid. Click or tap a square to pick a status, clear it, or add a note. On a computer you can also use the keyboard: the arrow keys move, **P**, **L**, **E**, **N** and **U** mark Present, Late, Excused, Pending and Unexcused, and **Delete** clears. Every change saves straight away. **Done editing** turns it off again.

![Attendance tracker](docs/screenshots/attendance-tracker.jpg)

#### Unexcused ladder

**Unexcused ladder** sorts cadets by how many unexcused PT and LLAB absences they have this semester, next to the action each rung calls for. For example: 2 → verbal counseling, 3 → verbal counseling plus CW/CC notification, and so on.

- Names **highlighted** moved up a rung in the last 7 days. Those are the ones to act on this week.
- **Counts as of** lets you see the ladder on an earlier date.
- Admins set the rungs and wording under [Settings → Admin → Settings](#settings-semesters-cutoffs-and-the-ladder).

![Unexcused ladder](docs/screenshots/attendance-ladder.jpg)

### LLAB evaluations

The site replaces the GMC LLAB Performance Evaluation form. **Green** meets standard, **Yellow** is developing, **Red** doesn't meet standard.

#### Writing an evaluation

1. Click **Evaluate a cadet** on the event card at the top of the Evaluations page, or **New evaluation** on a cadet's profile.
2. Pick the **Cadet** and the **Event on the OPORD**. It starts on the event at hand (today's LLAB, else the latest of the past week), and the date comes from the event. **Primary SOBs for this LLAB** is filled in from the OPORD; change it if you focused on others.
3. Rate each **SOB** and **trait** Green, Yellow or Red. Leave **Not observed** on anything you didn't see. Not-observed items don't count for or against the cadet. Each trait has a comment box: say what you saw, especially for anything below green.
4. Fill in **What did this cadet do particularly well?** and **One area this cadet should focus on developing**. These are what the cadet's flight commander and cadre read first.
5. Set **POC follow-up** if it's needed: *Developmental* or *Significant follow-up recommended*. Follow-ups are flagged on the overview and in the staff meeting.
6. Leave **Overall** on *Work it out from the ratings* unless you have a reason to override it.
7. Click **Submit evaluation**. The next form opens on the same event, ready for the next cadet.

Evaluations, Form 2s and inspections only go with events on a published OPORD, so they line up with attendance and the OPORD's SOBs. An evaluation from before this change keeps the event name it was saved with.

![New evaluation, ratings](docs/screenshots/evals-new.jpg)

![New evaluation, comments and follow-up](docs/screenshots/evals-new-bottom.jpg)

You can edit your own evaluations later. Cadre can edit anyone's.

The cadet reads every evaluation written about them on **My record**: the ratings, your comments, the follow-up and your name. Write it to them.

#### Reading the results

The **Evaluations** page opens on the **event card**: the event at hand on the OPORD, its required Form 2 competencies, how many Form 2s and evaluations are filed for it, and the two ways in, **Evaluate a cadet** and **Fill out Form 2s**. Below it are five tabs, for the dates you pick:

- **Green / Yellow / Red** puts each cadet under their latest color, by AS level. Cadets with a follow-up are tagged, and the number after a name is their latest Form 2 score.

  ![Evaluations board](docs/screenshots/evals-board.jpg)

- **By SOB** shows, for each SOB and trait, the share of evaluations at each color. It's the quickest way to see what the whole class needs more time on. In this example, 10% red on 7.3 basic drill of the flight means next LLAB should drill it.

  ![Evaluations by SOB](docs/screenshots/evals-by-sob.jpg)

- **Form 2s** has the numbers for Form 2s: how many, the share passed, the average score and the competency with the most −1s; each cadet's latest score, lowest first; and how often each competency was marked +1 or −1. **Every Form 2** below is the log, with **Download PDF** for all of them. See [Form 2s](#form-2s).

  ![Evaluations, Form 2s tab](docs/screenshots/evals-form2.jpg)

- **Every evaluation** is the full log. Click a row to open that evaluation.
- **Evaluators** counts how many evaluations and Form 2s each POC has written, so you can spread the load.

Responses from the old Google Form can be brought in through [Import](#import).

### Fitness (PFRA)

**Fitness (PFRA)**, the Physical Fitness Readiness Assessment, has three tabs: **Chart**, **All scores** and **Tests**.

The **Chart** shows each cadet's first complete score (hollow dot) and latest (solid dot), with the change since their first. The red line is the pass cutoff and the orange line is the "top" cutoff. Cadets below the cutoff, or with no score, are counted at the top and stand out in the chart.

![PFRA](docs/screenshots/pfra.jpg)

![PFRA chart](docs/screenshots/pfra-chart.jpg)

**To enter a test:**

1. Click **New test**. Give it a name (for example "DPFA 7.1" or "PFRA") and a date, and mark it official if it is.
2. On the test page, type each cadet's push-ups, sit-ups, run time and component points. When all four component points are filled in, the total works itself out.
3. Set **Status** for anyone who didn't complete it: *Excused*, *Profile*, *Incomplete* or *No show*.
4. Each row saves when you move to the next one.

**Cutoffs** changes the lines on the chart for this view only. The defaults come from [Settings → Admin → Settings](#settings-semesters-cutoffs-and-the-ladder). **All scores** is the full table. **Download** exports it.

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

Cadre start ranking cycles (see [Part 6](#part-6-cadre)). POC rankings are visible to cadre only.

### Discipline

**Discipline** is the incident log: date, OPORD number, cadet, reason and the action taken. **Add entry** logs a new one, or use **More → Log a discipline entry** on a cadet's profile. Each entry also shows on the cadet's profile and in the staff meeting's Discipline slide.

![Discipline log](docs/screenshots/discipline.jpg)

POC see entries for GMC cadets; cadre see everyone. Cadets see their own entries on **My record**.

### Form 2s

A **Form 2** is the Leadership Attribute Assessment (OTS Form 2, AFROTC Modified 23 Aug 24). It marks 25 officer leadership attributes in five areas: **Professionalism, Communication, Warfighting, Leadership** and **Mission Execution**. Each one is **+1** (meets or exceeds the proficiency), **−1** (does not meet it, with a comment) or left **not observed** (0). Detachments assess at the **Basic** level of proficiency. The three Leader of Character lines are pass or fail, and every box in Part A is filled in. The site fills it out on a phone, follows the form's instructions, works out the score and prints it back in the form's own layout. Form 2s are for events on the OPORD, LLABs mostly, and they live on the **Evaluations** page next to LLAB evaluations.

#### Setting up an event

Before an LLAB, its setter picks the competencies every Form 2 there has to score. Open **Evaluations → Form 2 setup**, or click **Set them** on the event card, then **Set up** on the event:

- Tick the **required competencies**, for example *C2 Teamwork* and *L1 Decision Making* for a leadership reaction course. The **i** beside each one says what it looks like at the Basic level.
- Add a **Situation**: what the cadets were doing. Each Form 2 at that event starts with it, and every Form 2 needs one.

![Form 2 setup](docs/screenshots/form2-setup.jpg)

You can set an event up while its OPORD is still a draft. Changing the setup later doesn't change Form 2s already filed: each keeps the competencies it was filed with.

**Who sets events up.** Cadre and admins always can. They pick who else may on the same page, under **Who sets up Form 2s**: the A5/8 Director, for example. Whoever is picked gets a to-do when an LLAB in the coming week has no competencies yet. While nobody is picked, cadre and admins get it.

#### Filling one out

1. On **Evaluations**, click **Fill out Form 2s** on the event card. From a cadet's profile, use **More → Fill out a Form 2**.
2. Pick a cadet from the list. Cadets marked absent at the event are set aside, and anyone with a Form 2 there already moves to **Filed** with their score.
3. Score each **required** competency **+1** or **−1**. A −1 needs a comment saying why. Tap the **i** beside any competency for what it looks like at the Basic level (from the Form 2 Criteria sheet): what to look for, and whether it's about Self, Others, Ideas, Teams or Warrior Ethos. On a computer, point at it.
4. Under **Anything else you saw**, mark any other competency +1 or −1 (a −1 needs a comment here too). Everything you leave is not observed and counts 0. Tap a mark again to clear it.
5. **Leader of character** (Live Honorably, Lift Others, Elevate Performance) starts at **Pass** on all three lines, as the form's instructions say. Change a line to **Fail** only for obvious behavior counter to it: berating a teammate, not stepping in when a subordinate demeans someone, or willfully doing the bare minimum without a reason. Add **Comments** if you want.
6. **Part A, Administration** is the rest of the form's header, and every box is required: the flight instructor (the cadet's flight commander), class and flight number, the assessing instructor (you), **USAF or USSF**, **BC or BCL**, and the situation. Most fill themselves in from the event and the cadet's last Form 2; when one is empty, Part A opens and says how many are left. **Other** is optional.
7. Click **Save and next**, or press **Enter**. The next cadet opens, and a banner offers **Undo**.

The bar along the bottom shows the score, pass or fail and each area's total as you mark, and says what's still missing before it will save.

![Filling out a Form 2](docs/screenshots/form2-fill.jpg)

**The score.** Each area counts **−1, 0 or +1**: its +1s minus its −1s, held to that range. The five areas are added up, so a score runs from −5 to +5, and **+1 or better passes**. For example, +1 on C2 and L1 and −1 on P4 is Communication +1, Leadership +1 and Professionalism −1: a score of **+1, a pass**.

#### Reading and printing them

- **Open** a Form 2 from the log, a profile or My record to see it laid out like the paper form (OTS Form 2, AFROTC Modified 23 Aug 24), with **Download PDF**. Print it for signatures: the cadet and the assessing instructor both sign the paper Form 2. Whoever filled it out, and cadre, can edit or delete it from **More**.

  ![A Form 2 in the form's own layout](docs/screenshots/form2-doc.jpg)

- **Download PDF** on the Form 2s tab, a profile or My record saves every Form 2 showing as one PDF, a page each, in the form's layout.
- The **Form 2s** tab on Evaluations has the numbers across cadets, and the board shows each cadet's latest score (see [Reading the results](#reading-the-results)).
- A cadet's profile has a **Form 2s** tile and section, and each cadet reads their own on **My record**, comments included. Write them to the cadet.

Who can do what:

- POC fill out and read Form 2s on GMC; cadre on everyone. It's the same rule as evaluations.
- Whoever filled one out, and cadre, can change or delete it. An edit can't move it to another cadet or event.
- Setting up events: cadre, admins and whoever they pick.

### Inspections

**Inspections** is the uniform inspection line on a phone. It replaces one scoresheet workbook per cadet: you tap only what's wrong, and the score, result and history are worked out for you.

![Scoring an inspection](docs/screenshots/inspections.jpg)

**Set up once,** at the top of the page:

- **Event.** It picks today's LLAB on the OPORD for you, or the most recent one in the last week. Pick another event on the OPORD if you need to. Inspections go with an event on a published OPORD.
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
- **A fail** is both knowledge questions wrong, or a total under the pass mark (80 unless an admin changes it in [Settings → Admin → Settings](#settings-semesters-cutoffs-and-the-ladder)).
- The score and result are saved with the inspection, so changing the pass mark later doesn't rewrite old results.

Example: a cadet in comparative dress with one item wrong and one question wrong scores 80 − 6.67 + 10 = **83.3**, a pass.

**Results** at the bottom lists everything scored at this event, or switch to the whole semester. It shows the count, how many failed and the average. **Download** at the top of the page exports whichever list is showing, as Excel or CSV. **Edit** on a row reopens that inspection to fix it or delete it.

Who can do what:

- POC inspect and see GMC; cadre inspect and see everyone.
- Whoever scored an inspection, and cadre, can edit or delete it.
- Every cadet sees their own results on **My record**.

Results also show on the cadet's profile, on the roster, on the Overview and in the staff meeting's [Inspections section](#the-sections).

### The semester schedule and writing the OPORD

#### The semester schedule

**Calendar → Semester** is the semester plan, one block per OPORD week. Staff click **Edit** to change it in place. Type straight into a line and it saves. **Enter** adds the next line, and an empty line disappears when you leave it. **+ Add event to OPORD *n*** adds to a week, and **Add OPORD** adds a week. **Done** goes back to reading.

![The semester schedule](docs/screenshots/schedule.jpg)

Under **More**:

- **Upload a schedule file** fills the schedule from a spreadsheet.
- **Export** downloads it.
- **Plan next semester** (admins) starts the next semester's schedule.

#### Writing and publishing the OPORD

**All OPORDs** lists every order with its status (draft or published). **Write the OPORD for *date*** starts next week's (it's also on the Calendar's week when there's no OPORD yet). It's pre-filled from the master schedule, with times and places carried over from the last OPORD.

![OPORD list](docs/screenshots/opord-list.jpg)

1. **The order.** Fill in the OPORD number, week, an optional title, **Notes for the week** (the **Week brief** on everyone's Calendar), references and the quote.

   ![Editing an OPORD](docs/screenshots/opord-edit.jpg)

2. **Events.** Add them one at a time with **Add an event**: **PT**, **LLAB**, **Extra Drill** or **Other**. Whatever order you add them in, they stay in date order, and by start time within a day.
   - A new **PT** or **LLAB** starts from the matching event of the last OPORD that had one: same weekday, time, place, UOD, references and point of contact. It's titled *PT 15.1*, *PT 15.2*, *LLAB 15* and so on, but the title is yours to change.
   - **Extra Drill** doesn't happen every week, so it's only there when you add it. It starts from the last Extra Drill, as voluntary PMT with sign-ups on.
   - **Other** starts blank: a social, a ceremony, anything else.
   - **+ *n* events from the master schedule** adds the week's schedule lines that aren't in yet. × removes an event.

   Each event has the same fields as the paper OPORD:
   - **Title**, **type**, and **Mandatory PMT**, **Voluntary PMT** or **Non-PMT**.
   - **Date**, **time** (*0550 - 0650*), **UOD for** (*ALL*) and **UOD**, **location** and **address**.
   - **Sign-ups.** Tick *Cadets sign up* and optionally set a limit, for anything with a headcount.
   - **SOB: GMC** and **SOB: POC** on an LLAB.
   - **References** (one per line, *title | link*), **Point of contact** and an optional **Background note**.
   - **Admin**: *Event will be conducted*, the forecast (high, low, precip, winds and gusts, sunrise and sunset) and the **Impact plan**. Everything but the forecast carries over from last week.

   These show on the OPORD and under *Details* on the Calendar.

   ![Editing OPORD events](docs/screenshots/opord-edit-events.jpg)

   **Fill the weather**, at the top of the events, fills in the weather boxes for each event's date:
   - **Sunrise** and **sunset**, worked out on the spot for any date, in local time (*0705*, *1611*).
   - The **forecast**, **high**, **low**, **precip** and **winds/gusts** from the [National Weather Service](https://www.weather.gov), for events in the next 7 days. The low is the overnight low before the event, so it's the morning's. Precip is the day's total in inches; amounts come out about 3 days ahead. Winds/gusts is the forecast's top wind speed, then the gusts when it gives them: *15-26* is wind up to 15 mph, gusting to 26.
   - Only empty boxes are filled, so anything typed stays as it is. A message says what it filled and what it left blank and why (more than 7 days out, already past). Click it again closer to the day to fill the rest, or clear a box to have it filled again.
   - It needs the detachment's **location**, which an admin sets once in [Settings → Admin → Settings](#settings-semesters-cutoffs-and-the-ladder).

   ![Fill the weather](docs/screenshots/opord-weather.jpg)

3. **Save draft** keeps it as a draft, which only staff can see.
4. **Save and publish** (or **Publish** on a saved draft) puts it on everyone's Calendar, opens sign-ups, and adds its mandatory events to Attendance. Voluntary and non-PMT events don't count.
5. **Get it signed.** The CW/CC and the OFC sign it on its page (see below).
6. **Print or save as PDF** turns it into the OPORD document to send out or brief from.

You can edit a published OPORD and changes show up right away. **More** on an OPORD has **Unpublish (back to a draft)** and **Delete this OPORD**.

#### Approving an OPORD

The approval block at the end of the OPORD has two lines:

- **a. CW/CC.** Whoever holds the **CW/CC** box on the [org chart](#the-org-chart) sees **Sign as CW/CC**. Other staff see who it's waiting on.
- **b. OFC.** Any cadre account sees **Approve** and **Disapprove**. The X goes under the one chosen, next to the date.

Each signature shows the signer's name and the time they signed, like a digital signature on a PDF. The signer, or cadre, can **Remove signature**. Saving a change to what the OPORD says (an event, a date, the references, the notes) takes both signatures off, so a signature always covers the OPORD as it reads. Publishing doesn't. **All OPORDs** tags each order *CW/CC signed* and *OFC approved* (or *disapproved*).

![The approval block](docs/screenshots/opord-approval.jpg)

### Posts and the suspense tracker

For staff, the second tab on **To-do** is **Posts & tracker**. It's for running posts, not for your own work: what's aimed at you is on **My to-do**.

- **All posts.** Every suspense, announcement and staff to-do for the detachment, including other people's, so staff can tidy up. Filter by type at the top. Each suspense shows how many of its people are done (*7 of 50 done*); click that to open the tracker. **Edit** and **Delete** are on each one; Delete asks first. Posts due more than three weeks ago fold away under **Include older posts**.
- **Suspense tracker.** A column for each suspense (with its due date and how many are done), everyone it's for down the side, and who has checked it off. **Only people with something left** narrows it to who to chase. Click a box to check it off for someone, or undo it. **Download** saves the grid.
- **Staff to-do.** Shared to-do items for the staff, with a checkbox, priority, due date and owner. When you post a *To-do*, pick its owner: a directorate or a person. Anyone in it can check it off, once, for everyone. For work that someone has to hand in and that needs approving, use a [tasking](#giving-out-a-tasking) instead.

### Flight commanders

Each flight has one commander: whoever holds that flight's **Flt/CC** box on the [org chart](#building-the-org-chart) (for example `Alpha Flight/CC: C/Maj Quinlan`). **Only a flight's commander can change its rotation.** Cadre and admins can step in on any flight.

On **Wing → Flights**, your flight's card has **Edit rotation**, which opens the whole semester's rotation. On your own flight:

- **Pick a name in any box.** It saves immediately and appears on that cadet's Today page as *Your position this week*. The current week is highlighted. Fill a few weeks ahead so cadets can prepare.
- **Edit positions** changes your flight's list of positions and how many slots each has. Flights start from the detachment's standard list.
- **Who takes attendance.** The cadets you put in as **ACCO**, **DACCO**, **Flt/CC**, **Flt/CD** or **Flt/PTL** take your flight's attendance that week (see [Taking your flight's attendance](#taking-your-flights-attendance)). If you rename positions, keep those words in the names, like *Deputy Flt/CC* or *PTL*.

![Flight commander editing the rotation](docs/screenshots/poc-flight-commander.jpg)

Other flights are read-only to you, with a note saying who can change them.

Any staff member can put GMC cadets in flights with **Put cadets in flights** at the top of Wing → Flights (see [Flights, directorates and commanders](#flights-directorates-and-commanders)).

---

## Part 5: The staff meeting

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
| 06 | **Evaluations** | Green / yellow / red by AS level, *dated this week* or *latest to date*, and the SOBs most often rated below green. Under them, **Form 2s** the same way round (those dated this week, or each cadet's latest this semester): filed, passed, failed, average score, who failed, and the competencies most often marked −1 (Leader of character Fails included) | A name for their evaluations; an SOB for who struggled with it and what evaluators wrote; a Form 2 competency for who got the −1, the assessor's comment and a link to the Form 2 |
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

![Form 2s on the Evaluations section](docs/screenshots/meeting-form2.jpg)

![PFRA section](docs/screenshots/meeting-pfra.jpg)

![Ops debrief](docs/screenshots/meeting-debrief.jpg)

![Upcoming week](docs/screenshots/meeting-upcoming.jpg)

![Roadblocks](docs/screenshots/meeting-roadblocks.jpg)

### Clicking into the details

Click any **cadet name** and a drawer slides in with their semester at a glance:

- PT, LLAB and unexcused counts, PFRA, evaluations, their latest Form 2, inspections and discipline.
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
- **Print slides / save as PDF** prints one section per page. Both add a **Form 2s** slide after Evaluations when there are Form 2s to show.

![Meeting More menu](docs/screenshots/meeting-menu.jpg)

---

## Part 6: Cadre

Cadre accounts see everything POC see, **plus POC cadets' evaluations, observations, discipline and rankings**. Everything in Parts 3 to 5 applies to you. This part covers what's different, and how cadre typically use the site.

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
- **Step in on any tasking.** Greenlight or send back any step, not just your own, and edit, cancel or reopen anyone's tasking. A cadre member can also be a step in a route.

### A suggested weekly review (10 minutes)

1. **Staff tools → Overview.** Check attendance this week, unexcused absences, ladder moves and follow-ups flagged.
2. **Attendance → Unexcused ladder.** Look at the highlighted names (they moved up this week) and make sure the action for their rung is happening.
3. **Evaluations → Green / Yellow / Red** for the latest LLAB. Open anyone red or tagged **follow-up**, and check that a POC is on it.
4. **Evaluations → By SOB.** Look for a skill the whole class is weak on, and feed it into next week's LLAB plan.
5. **PFRA.** Check who is below the cutoff before the next test.
6. **Inspections → Results → semester.** Look for anyone failing more than once, and for a discrepancy the whole class keeps getting.
7. **Taskings → By office.** Look for late rows, and for anything that's been sitting with one step for days.
8. **Add observations** as you go. The profile is only as good as what's written in it.

### In the staff meeting

Let POC drive the deck while you click. The most useful things to click:

- **A name** on the ladder or below the goal, for their whole semester in one drawer. Type an observation there if you want it on record.
- **An SOB** in Evaluations, to see who struggled with it and what evaluators wrote.
- **A PFRA bar**, to see who is in it.
- **A discrepancy** in Inspections, to see who was marked down on it.
- **An event** in the OPORD section, to see who wasn't there.

---

## Part 7: Admins

Admins have everything cadre have, plus **Settings → Admin**: **Accounts**, **Settings**, **Detachments** and **Evaluation items**. The **Settings** section also has **Import**, **To-do owners** and **Welcome tour**. Admins build the [org chart](#building-the-org-chart), and the flights and directorates come from it.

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
- **Link accounts by name** links every cadet account that isn't linked yet to the roster row with the same name, and lists any it couldn't match.
- **Reset password** sets a new password for someone who's locked out. They can change it from their own menu afterwards.
- **Delete** removes the login and that person's ranking lists. Evaluations and notes they wrote stay. To keep everything, disable the account with **Edit** instead.

When a cadet moves from GMC to POC, change their **role** here. Their tier on the roster follows their AS level unless cadre set it by hand.

### Flights, directorates and commanders

There is no separate list of units: **the org chart is the list.** When the admin saves it:

- **Flights** are the boxes whose title names a flight (`Alpha Flight/CC`, `Bravo Flt/CC`, or any box tagged `#flight`). The person in the box is that flight's **commander**, who alone (with cadre and admins) can change its rotation. Their account must be linked to their roster row on **Accounts**; if it isn't, saving the chart says so.
- **Directorates** are the top offices under the wing commander (A1/3 Operations, A4/7 Support and so on). Everyone holding a box under one is put in that directorate, so posts and to-dos aimed at it reach them.

GMC cadets aren't on the chart unless they hold a job, so put them in flights on **Wing → Flights → Put cadets in flights**: one row per GMC cadet with a flight picker, and counts per flight at the top. Changes save as you pick. The roster's **Edit details** has the same picker for one cadet.

![Put cadets in flights](docs/screenshots/flights-members.jpg)

The standard list of flight positions (`Name | how many`, one per line) is under **Settings → Admin → Settings**. Each flight commander can change their own flight's list from **Edit positions**.

### Building the org chart

**Wing → Org chart → Edit chart** (**Build the org chart** the first time) opens the outline editor. Type one position per line, and indent a line to put it under the one above. The preview on the right redraws as you type. Click a box in the preview to jump to its line.

![Editing the org chart](docs/screenshots/jobs-org-editor.jpg)

| Type | To get |
|---|---|
| `A33 CUOPS: C/Maj Sheridan` | A position, then who holds it. Ranks are optional; names are matched to the roster. |
| `  A33 Deputy: C/Capt Tran` | Indented under the line above, so it reports to it. |
| `A33 CUOPS: C/Maj Sheridan; C/Capt Tran` | Two or more people in one position. |
| `DLOGO: C/4C` or `FO: TBD` | An open position. |
| `GMC Advisor: C/Valdez #opcon` | A dashed (OPCON) line. A position like this with nobody under it is drawn beside its commander, the way staff positions are. |
| `#green`, `#gold`, `#rose` … | A box's color. It carries down to the boxes under it. Without one, each directorate gets its own. |
| `A35 FUOPS <-> A4/7 Support` | A communication line, drawn dashed orange: two offices that task each other across the chain. Put it on its own line, anywhere in the outline. |
| `A35 FUOPS <-> A4/7 Support, A5/8, CW/OGV` | Lines from one office to several. |
| `Alpha Flight/CC: C/Maj Quinlan` | A flight. Any title that starts with a flight name and *Flight* (or *Flt*) makes that flight: it shows on Wing → Flights, in post audiences and in Put cadets in flights, and the box links to its rotation. The person in the box is the flight's commander. |
| `Hell's Angels: C/Capt Ramsey #flight` | A flight whose title doesn't say *Flight*. |
| `// a note` | A line for you. It doesn't show on the chart. |

The same cadet can hold several positions: a flight commander who is also the PFO, or a GMC cadet who is in Bravo Flight and is also the DLOGO. Above the preview, the editor flags any name that isn't on the roster (it shows as plain text and can't be tasked) and any name that could be more than one cadet (add their first name after a comma). **Tab** and **Shift+Tab** indent and outdent. On an empty chart, **Start from a sample** fills in a whole wing to edit.

Communication lines feed the greenlight chain: when someone in A35 sends a tasking, A4/7 Support is offered as a step, and the other way round. The editor flags a line to a title it can't find, so keep the titles on both sides spelled the same.

**Save chart** replaces the whole chart in one go. If you leave without saving, the editor offers your changes back next time. Taskings already in motion keep their people, so if someone changes jobs partway through one, whoever sent it can edit the route (remove the step and add the office back), or cadre can greenlight it.

### Settings: semesters, cutoffs and the ladder

**Semesters.** Attendance percentages, the ladder and "Add a week of events" all count within one semester. A new semester starts again at week 1 (PT 1.1, LLAB 1). **Add a semester** before the first event of the new term. Earlier semesters stay on the site, and you can pick them from the Semester menu on Attendance and on profiles.

Each semester in the list shows its dates and how many events it has:

- **Attendance** and **Schedule** open that semester's attendance tracker and schedule, so you can look back at an old one.
- **Edit** renames it or moves its first day. Events move between it and its neighbour; nothing is deleted.
- **Delete** asks which of two you mean:
  - **Remove the semester only.** Nothing else goes. Its events and records count with the semester before it.
  - **Delete the semester and everything in it.** It lists what will go first: events and their attendance, OPORDs, schedule lines, evaluations, Form 2s, inspections, discipline, PFRA tests, flight rotations, weekly reports, to-dos and taskings dated in it, and ranking cycles with its name as their Term. Then you type the semester's name to confirm. Cadets, accounts, the org chart and resources stay. This one needs `supabase/migrations/20261218000000_semester_delete.sql` run once.

![Semesters](docs/screenshots/admin-semesters.jpg)

**Detachment settings:**

- **PFRA: flag below** and **highlight at or above.** These are the red and orange lines on the PFRA chart, used everywhere scores are flagged.
- **Attendance goal (%).** The line on attendance bars and the "below goal" lists.
- **Inspection pass mark (out of 100).** Below it is a fail (80 by default). It applies to inspections saved from then on; earlier results keep the mark they were scored against.
- **Location** and **Time zone.** Where the detachment is, as latitude and longitude, and its time zone (it starts as this computer's). In Google Maps, right-click the detachment and click the numbers at the top of the menu to copy them. **Fill the weather** in the [OPORD editor](#writing-and-publishing-the-opord) uses them for sunrise, sunset and the forecast. In the US the longitude is negative, and a missing minus sign is caught when you save.
- **Standard flight positions.** One position per line, as `Name | how many`. New flights start from this list.
- **Unexcused PT ladder** and **Unexcused LLAB ladder.** One rung per line, as `count | action`. Edit the wording to match current policy. **Back to defaults** restores the original.

![Detachment settings](docs/screenshots/admin-settings.jpg)

### Who can change attendance

**Who can change attendance** decides which POC can take and change attendance. Pick the office that runs attendance from the org chart (A11, say). The POC in it and every POC above it in the chain can take attendance, change marks and write notes. That's the office, its directorate head, and up to the CW/CC. **Right now that's** lists them, top down. Other POC can still see everything but can't change it.

- Cadre and admins can always change attendance.
- Each flight's commander (whoever is in its Flight/CC box on the org chart, with an account linked) still marks their own flight's cadets.
- Each week's GMC flight attendance takers (ACCO, DACCO, Flt/CC, Flt/CD, Flt/PTL) still mark their own flight.
- **Every POC** puts it back the way it was.
- A holder counts once their account is linked to their roster entry. **no account linked** marks anyone who isn't linked yet.
- If the office is deleted from the chart (and no box has its name), only cadre and admins can change attendance until you pick another office. The panel says so.

The database enforces the same rule, so it holds even outside the site. Run `supabase/migrations/20261219000000_attendance_office.sql` once to turn it on.

![Who can change attendance](docs/screenshots/admin-attendance-office.jpg)

### To-do owners

Some to-dos come from the site itself, not from a person. **Settings → To-do owners** decides whose list each one lands on:

| To-do | When it shows up | Starts out going to |
|---|---|---|
| **Take attendance** | An event in the last week that nobody has marked | The A1 office and the offices under it |
| **Score inspections** | An LLAB this week with no inspections scored | Standards |
| **Keep the roster current** | Active cadets missing an AS level or school, or GMC without a flight | The A1 office and the offices under it |
| **Fill the flight rotation** | From Wednesday, a flight with open positions next week | Each flight's own commander |
| **Write next week's OPORD** | From Wednesday, no OPORD for next week yet | The A3 office and the offices under it |

![To-do owners](docs/screenshots/todo-owners.jpg)

Pick any office on the org chart. With **and the offices under it** ticked, the whole directorate gets it; untick it to send it to that one office. Only those people see it on To-do, Today and the staff Overview, though anyone on staff can still do the work. An office nobody holds yet sends it to all staff, so nothing is missed. Cadre and admins get these only if they hold the office. Only admins can change the owners; the rest of the staff can see them.

### Detachments

**Detachments** lists the detachments the site serves. An account set to *all detachments* sees them together, with a detachment picker in the menu.

### Evaluation items

**Evaluation items** are the rows on the evaluation form: the SOBs (code and text) and the traits. **Add item** adds one. Untick **On the form** to retire an item; past evaluations keep their ratings for it.

![Evaluation items](docs/screenshots/admin-eval-items.jpg)

### Import

**Import** brings in the spreadsheets the detachment already keeps:

- **Attendance tracker.** The semester attendance workbook (.xlsx): cadets grouped under school names, with an EVENT row and a DATE row. It adds missing cadets, every event and every mark.
- **PFRA scores.** The PFA scores template (.csv or .xlsx).
- **Ranking lists.** One or more rankings-template CSVs.
- **LLAB evaluation form.** The Google Form responses (.xlsx or .csv).
- **Roster.** Any CSV or sheet with last_name and first_name columns, and optionally AS level, school, flight and status. It adds new cadets and updates the ones already there.

![Import](docs/screenshots/import.jpg)

Nothing is saved until you've checked the preview and pressed **Import**. Importing the same file twice updates marks and scores instead of doubling them.

> Keep the source spreadsheets out of this repository. The repo is public, and `.gitignore` already excludes .xlsx, .csv, .pdf and the `data/` folder.

### Start-of-semester checklist

1. **Settings → Admin → Settings → Add a semester.**
2. **Calendar → Semester → Edit → More → Plan next semester**, or **Upload a schedule file**.
3. **Wing → People.** Add new cadets. Set away status for anyone not here this semester, and update AS levels.
4. **Settings → Admin → Accounts → Create several** for new cadets. Hand out usernames and starting passwords.
5. **Wing → Org chart → Edit chart** for the new staff, including each flight's Flt/CC. Finish or reroute the old staff's open taskings first; each step stays with whoever held the position when it was sent.
6. **Wing → Flights → Put cadets in flights** for the GMC.
7. **Resources.** Check the links are still current.

---

## Part 8: The weekly rhythm

This is how a normal OPORD week runs through the site.

| When | Who | What |
|---|---|---|
| **Before the week** | A3 / OPORD writer | **Calendar → All OPORDs → Write the OPORD**, check events, set sign-ups, **Save and publish**. Events appear on everyone's Calendar and in Attendance. |
| | CW/CC, then the OFC | Open the OPORD and **Sign as CW/CC**, then **Approve** (cadre). A change after that takes the signatures off. |
| | Flight commanders | **Wing → Flights → Edit rotation**: fill in next week's positions. |
| | Anyone | **To-do → My posts → New post** for suspenses and announcements, aimed at the right people. |
| | A3 / event leads | **Taskings → RFFs → New RFF** for the week's staffing. Everyone named accepts from To-do, then it goes up for approval. |
| **Every day** | Cadets | **Today**: what's on, what's due, sign up, check off suspenses. |
| | Anyone with a job | **To-do**: accept new taskings, submit finished work, greenlight what's waiting on you. |
| **As work comes up** | Staff | **Org chart → Task them** for CONOPs, plans and anything else with a deliverable. |
| **At PT** | Whoever takes attendance: staff, or each flight's ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL for their own flight | **Attendance → Take attendance** from a phone. Mark everyone present, then fix the exceptions. |
| **At LLAB** | Attendance | Same as PT. |
| | Inspectors | **Staff tools → Inspections** from a phone. Check the event, then tap what's wrong and **Save and next** down the line. |
| | Evaluators | **New evaluation** for each cadet you're assigned, the same day while it's fresh. |
| **After a PFRA** | PFRA team | **Fitness (PFRA) → New test**, then enter scores. |
| **As things happen** | All staff | **Add observation** on profiles; **Discipline → Add entry** for incidents; set **Pending** marks to Excused or Unexcused once decided. |
| **Before the staff meeting** | Each directorate | **Staff meeting → Roadblocks / Ops debrief / AARs → Edit** to type your points. Check your office's **POAM**. |
| **Staff meeting** | Ops presents, cadre click | **Present**, walk the sections, and click into whatever needs a closer look. |
| **Ranking season** | Cadre | **New ranking cycle**. POC and cadre each **Submit my ranking**, then review the **Combined ranking**. |

---

## Part 9: FAQ and troubleshooting

**I forgot my password.**
Ask the admin to reset it, then change it from the menu under your name.

**I signed in and see "Almost there."**
Your account doesn't have a role yet. Ask the admin.

**My attendance looks wrong.**
Open **My record** to see how each event was marked. *Not taken yet* doesn't count. If a mark is wrong, tell your flight commander or the A3. Staff can fix it in seconds.

**Where are my LLAB evaluations?**
On **My record**, newest first. Each one shows your ratings, what you did well, what to focus on and any follow-up. If one doesn't make sense, ask the cadet who evaluated you or your flight commander.

**How was my inspection scored?**
Open **My record → Inspections**. It lists what was marked wrong on each one and explains the math: 80 points for appearance, split evenly across the uniform's items, and 10 for each of the two knowledge questions. Both questions wrong, or a score under 80, is a fail.

**Why isn't my position showing on Today?**
Either your flight commander hasn't filled in this week yet, or your account isn't linked to your roster row. Ask the admin to check **Settings → Admin → Accounts**.

**I can't change a flight's rotation.**
Only that flight's commander can, plus cadre and admins. The commander is whoever holds the flight's Flt/CC box on the org chart, so the admin changes it there.

**What's the difference between a suspense and a tasking?**
A suspense is a checkbox for a group: everyone in it checks it off. A tasking is work one person gives another, with something to hand in and a chain of greenlights. See [Part 3](#part-3-taskings-rffs-poams-and-the-org-chart).

**I can't give out a tasking.**
Only POC, cadre and admins can. GMC cadets with a job can still accept, submit and greenlight.

**I don't see POAMs or RFFs.**
They're for staff and for cadets with a job on the org chart. If you have a job, ask the admin to check that your name on the org chart matches the roster and that your account is linked to your roster row.

**A tasking is stuck with someone who's away.**
Cadre can greenlight or send back any step. Whoever sent it can also edit the route.

**An event isn't in Attendance.**
Was the OPORD published? Only mandatory events from published OPORDs are added. Otherwise use **Add a week of events** or **More → Add one event**.

**The numbers in a page look stale.**
The site caches data for about a minute to stay fast. Refresh the page to load the latest.

**Something saved by mistake.**
Most things can be changed back: re-tap the right status, edit the post or evaluation, or clear the line. Deleting an event or a PFRA test can't be undone, which is why only cadre can do it and it asks first.

**Who can see what I write in an observation or evaluation?**
Staff: POC for GMC cadets, cadre for everyone. The cadet also reads their own evaluations on My record (ratings, comments, follow-up and who wrote it), but never an observation. Write an evaluation to the cadet, and an observation as if their flight commander and the cadre will read it, because they will.

**Does it work on my phone?**
Yes. Use it from the browser and add it to your home screen for one-tap access.

---

## Part 10: For developers

A static site (plain HTML, CSS and JavaScript modules, no build step) on GitHub Pages, with [Supabase](https://supabase.com) for logins and the Postgres database. Access rules live in the database as row-level security, in [`supabase/migrations/`](supabase/migrations/). This repo holds code only, never cadet data.

To set up a copy, follow [SETUP.md](SETUP.md).

### Working on it locally

You need Docker, the [Supabase CLI](https://supabase.com/docs/guides/local-development) and Node 22 or later.

```bash
supabase start
supabase db reset
python3 -m http.server 8355
```

Point `js/config.js` at `http://127.0.0.1:54321` with the local anon key from `supabase status`, but don't commit that change. The access-rule tests run against the local database only:

```bash
SB_KEY=<local anon key> node tests/rls-test.mjs
```

That one resets the local accounts. The second set of rule tests runs inside one transaction that is rolled back, so it keeps nothing:

```bash
docker exec -i supabase_db_tiger-hq psql -X -q -U postgres -d postgres < tests/rules-test.sql
```

The unit tests need no database. `js/lib/sun.js` (NOAA's sunrise and sunset formulas) and `js/lib/weather.js` (reading the National Weather Service forecast) have no page code in them, so they're tested on their own: the sun times against the US Naval Observatory's, including the days the clocks change, and the forecast against sample data in the shape of `api.weather.gov`. `js/lib/form2.js` (the Form 2's competencies, scoring and what stops one saving) is tested the same way.

```bash
node tests/sun-test.mjs
node tests/weather-test.mjs
node tests/form2-test.mjs
```

They also run in a browser: open `tests/unit.html` from the local server or the live site.

`tests/harness/` opens the site in headless Chrome against made-up data, with no server and no database: a sweep of every page as each role, the save flows, the Form 2 flows, before-and-after snapshots and the README screenshots. Its [README](tests/harness/README.md) says how to run it. The site never loads anything from `tests/`.

After changing any file under `js/` or `css/`, run `python3 scripts/bump-version.py` so browsers pick up the new version.

### Database changes

New migrations go in `supabase/migrations/`. On the hosted project, run them in the Supabase SQL Editor. New tables need explicit grants to `authenticated` as well as row-level security policies.

`20261212000000_audit_fixes.sql` tightens the rules after the December 2026 audit: only an admin renames an account, records and posts are filed under whoever saved them, admins manage only the detachments they cover, hidden ranking cycles hide who wrote each list, and staff to-dos stay with staff.

`20261213000000_own_evaluations.sql` lets each cadet read the evaluations written about them, for My record, and lets every member read the SOB and trait names.

`20261214000000_opord_signatures.sql` adds the OPORD's approval block and the Extra Drill event type. Signing goes through `opord_sign()` and `opord_unsign()`, which check who is signing (the CW/CC from the org chart, the OFC from cadre) and stamp the name and time. A trigger takes the signatures off when what an OPORD says changes. Until it's run, the approval block says so and Extra Drill saves as *Other* (its name still marks it).

`20261215000000_flight_attendance.sql` lets the cadets in a flight's rotation as ACCO, DACCO, Flt/CC, Flt/CD or Flt/PTL take that flight's attendance for that week's events, from its Monday through the Monday after. `my_attendance_duty()` tells the page which flights and weeks, `duty_roster()` gives those flights' cadets (names, AS level, school and status, not the staff notes), and four policies on `attendance` let them read, mark, change and clear only those marks. Positions are matched by name (`app.takes_attendance()`), so a flight's own position list works as long as it keeps those words, like "Deputy Flt/CC" or "PTL". Every attendance mark is filed under whoever made it. Until it's run, no cadet gets the tab.

`20261216000000_form2.sql` adds Form 2s. `form2_setters` is who cadre picked to set events up, `form2_plans` is each OPORD event's required competencies and situation (one row per OPORD event, so it works on drafts), and `form2s` is the Form 2s themselves. A trigger on `form2s` checks the marks (+1 or −1 on the 25 codes; a comment on every −1), copies the event's required competencies when a Form 2 is filed and refuses it if one is left blank, works out the score by the same rule as `js/lib/form2.js`, and stops an edit from moving a Form 2 to another cadet or event. A Form 2 can only be filed at an attendance event that came from an OPORD (`app.on_opord()`). It reads like evaluations: cadre any cadet, POC GMC, and each cadet their own. It also adds `evaluations.event_id`. Until it's run, the Form 2 pages say so and evaluations save without the event link.

`20261217000000_form2_part_a.sql` follows the updated form: the class is **BC** or **BCL** (older Form 2s keep their Lower or Upper), and a second trigger refuses a Form 2 saved from the site with a Part A box empty (flight instructor, class and flight number, USAF or USSF, BC or BCL, situation), in the same words as the page.

`20261218000000_semester_delete.sql` adds `delete_semester()`, behind **Delete the semester and everything in it** on Admin › Settings. It counts first (a dry run), and only an admin covering that detachment can run it.

`20261219000000_attendance_office.sql` limits who can change attendance to the office picked on Admin › Settings (`det_settings.data.attendance_office`) and the offices above it on the org chart, plus cadre and admins. `app.attendance_ok()` walks up the chart from that box (found by its name if the chart was rebuilt). Each flight's commander (`app.commands_flight()`) keeps their own flight's cadets. With no office picked, every POC can, as before. The GMC flight attendance takers' own rules are unchanged.

The unit patch, `img/unit-patch.png`, is on the sign-in page, at the top of the menu and on the OPORD's cover, next to the Air Force ROTC crest (`img/afrotc-crest.png`). Replace the file to change it everywhere.

The Jobs workflow lives in the database (`20261211000000_jobs.sql`). Every accept, submit, greenlight and send-back goes through `tasking_act()`, which checks it's that person's turn and writes the activity log, and a trigger stops a plain update from changing a tasking's status or greenlights. The org chart is saved whole through `save_org_chart()`. The outline format is parsed in `js/lib/orgtext.js`, which has no page or database code in it, so it can be tested on its own.
