# Meeting Buffers

A Google Apps Script, running as you, that puts two blocks around every
customer meeting on your Google Calendar and keeps them in sync:

- `🎓 Meeting Prep (30 min)` right before the meeting
- `📝 Post-Meeting Notes & Updates (30 min)` right after it

It reacts within about a minute to a meeting being created, moved or cancelled,
and a daily sweep at 06:00 catches anything missed and removes stand-alone blocks
whose meeting is gone.

## What counts as a customer meeting

A timed event (not all-day) of 5 hours or less that you have not declined and
that has at least one attendee or organizer who is not:

- you (the addresses listed under `myEmails` in the config)
- anyone at a domain listed under `internalDomains` (your company, your personal domain)
- a recorder bot (Gong, Otter, Fireflies, Read.ai, Fathom, tl;dv, Avoma, Chorus,
  Sembly, Fellow, Zoom notetaker)
- a room, calendar resource, or shared team calendar (Google's own calendar addresses)

All rules live in `src/Config.gs`.

## How far ahead it looks

It always looks **30 days ahead, as a moving window**. Every morning at 06:00
the window slides forward by a day, and any meeting that has newly come inside
it gets its blocks. Meetings further out than 30 days get none yet.

- **Recurring meetings are covered.** Each date in a weekly or monthly series is
  handled on its own, and its blocks appear once that date is within 30 days.
  A monthly meeting gets its blocks about 30 days before it happens.
- **Meetings further out are picked up later.** If you change a meeting more
  than 30 days away, the change is applied once that date comes inside the window.
- **Past meetings are left alone.**
- To change the window, set `lookaheadDays` in the config, then run
  `runSweepNow`.

## Tooling

Code is pushed with [clasp](https://github.com/google/clasp), Google's official
command-line tool for Apps Script (docs: <https://developers.google.com/apps-script/guides/clasp>).
It signs in as you with OAuth and only needs the "Create and update Google Apps
Script projects" permission for this project; the Drive permissions let it place
the project in your Drive, and the rest can be declined.

## Customize before you set it up

Out of the box each block is **30 minutes** and the exclusion lists hold the
placeholders from `Config.example.gs`. Change them in `src/Config.gs` (the copy
you make in setup step 0) **before** you run `setup`, so the very first sweep
already uses your values. Everything below lives in that one file.

### Change the length of the blocks

```js
prep: { minutes: 30, title: '🎓 Meeting Prep (30 min)' },
post: { minutes: 30, title: '📝 Post-Meeting Notes & Updates (30 min)' },
```

- Set `minutes` for each block on its own, for example a longer prep and a
  shorter wrap-up.
- Titles are used exactly as written. If you change `minutes`, change the
  "(30 min)" in the title too, or the label will not match the real length.

```js
prep: { minutes: 45, title: '🎓 Meeting Prep (45 min)' },
post: { minutes: 15, title: '📝 Post-Meeting Notes & Updates (15 min)' },
```

### Exclude email addresses and domains

An excluded person never makes a meeting a customer meeting. A meeting gets
blocks only if at least one attendee or the organizer is **not** excluded, so a
meeting with just you, your colleagues and a notetaker bot gets none.

| Setting           | Use it for                                          | Example                    |
|-------------------|-----------------------------------------------------|----------------------------|
| `myEmails`        | your own addresses, work and personal               | `'you@your-company.com'`   |
| `internalDomains` | everyone at a domain, subdomains included           | `'your-company.com'`       |
| `ignoreEmails`    | single addresses: a contractor, a partner, a friend | `'partner@example.com'`    |
| `botDomains`      | meeting recorders and notetakers                    | `'otter.ai'`               |

To add one, put a quoted entry with a trailing comma on its own line inside the
list. To remove one, delete its line. Matching ignores upper and lower case.

```js
internalDomains: [
  'your-company.com',
  'sister-company.example',   // treat this whole company as internal
],
ignoreEmails: [
  'contractor@example.com',   // one person, not the whole domain
],
```

### Other settings

| Setting                | Default | What it does                                              |
|------------------------|---------|-----------------------------------------------------------|
| `maxMeetingHours`      | `5`     | Skip meetings longer than this (all-day is always skipped) |
| `lookaheadDays`        | `30`    | Size of the moving window ahead of today (see "How far ahead it looks") |
| `busy`                 | `true`  | Blocks show you as Busy (`false` = Free)                  |
| `colorId`              | `null`  | Calendar color for the blocks, 1 to 11                    |
| `reminderMinutes`      | `null`  | Popup reminder before each block                          |
| `respectManualDeletes` | `true`  | A block you delete by hand is not recreated               |
| `respectManualMoves`   | `true`  | A block you drag by hand stays where you put it           |

### Who can see the blocks

The blocks are ordinary calendar events. They are not marked private, on
purpose, so colleagues can see you are busy preparing or writing up a call.
Nobody is invited to them and nothing is emailed.

What other people see depends on how your calendar is shared:

| Who is looking                         | What they see                                                      |
|----------------------------------------|--------------------------------------------------------------------|
| Can see all event details              | Both blocks by title. Opening one shows the description, which names the meeting and links to it. |
| Can see only free and busy             | A plain Busy slot, with no title                                   |
| Cannot see your calendar               | Nothing, except that you show as busy when they look for a time    |

To check your own setting, open Google Calendar, go to Settings, select your
calendar under "Settings for my calendars", and open **Access permissions**. The
entry for your organization shows either "See only free/busy" or "See all event
details". If you share your calendar with people outside your company, such as
customers, check what they can see too.

### Check your settings before going live

After editing, push the file and run `testClassify` (setup step 4). It lists the
next 14 days with KEEP or skip and the reason, and writes nothing to your
calendar. Adjust and repeat until the list looks right, then run `setup`.

### Changing settings later

Edit `src/Config.gs`, `npm run push`, then run `runSweepNow` once. The sweep
resizes and retitles existing blocks, removes blocks around meetings that are
now excluded, and adds blocks to meetings that now qualify. Blocks you dragged
by hand are left as you placed them.

## One-time setup

### Get the code

Each person installs their own copy, because the script runs inside the Google
account of whoever sets it up. Anyone on the team can clone the repo and do this
in about ten minutes:

```bash
git clone https://github.com/maya-sandler/meeting-buffers.git
cd meeting-buffers
npm install
```

If the repo is private and the clone says "not found", ask the repo owner to add
you as a collaborator. Cloning only copies the code. Nothing is installed in
Google until you run `setup` below, and nobody else's calendar is touched.

### Steps

0. Copy the two example files and fill them in (block length and excluded
   addresses are covered in "Customize before you set it up" above):

   - `Config.example.gs` becomes `src/Config.gs`. It holds your settings: block
     length, your own addresses, the domains to exclude. This is the one you edit.
   - `.clasp.json.example` becomes `.clasp.json`. It links to your Apps Script
     project. Leave it alone, step 3 fills in your project's ID.

   Your real values are git-ignored, so they stay on your machine and in your
   Apps Script project only:

   ```bash
   cp Config.example.gs src/Config.gs
   cp .clasp.json.example .clasp.json   # the script id is filled in by step 3
   ```

1. Enable the Apps Script API for your account (a toggle at
   <https://script.google.com/home/usersettings>).
2. In this folder:

   ```bash
   npm run login
   ```

   A browser opens; approve with the Google account whose calendar you want to manage.
3. Create the script project and push the code (only the first time):

   ```bash
   npx clasp create --type standalone --title "Meeting Buffers" --rootDir ./src
   npm run push
   ```

   `clasp create` overwrites `src/appsscript.json` and `.clasp.json`; restore the manifest with
   `git checkout src/appsscript.json`, then push again.
4. Open the project (`npm run open`), pick `testClassify` in the function dropdown,
   press Run, approve the Calendar permission once, and read the log. It lists
   every event in the next 14 days with KEEP or skip and the reason.
5. Fix anything misclassified in `src/Config.gs`, push, re-run `testClassify`.
6. Run `setup`. It installs both triggers and does the first real sweep.

## Editing: pick one place at a time

The code exists in two places: this folder and the Apps Script editor. Google's
editor keeps the version it loaded and saves that whole copy back when you
save, so an editor tab opened before a `push` will overwrite the push.

- Editing here: `npm run push`, then **reload any open editor tab** before
  touching anything in it.
- Editing in the editor: run `npx clasp pull` here before the next push, so
  the folder picks up your change (pull writes `.js` files; rename or merge them
  into the `.gs` files and delete the `.js` copies before pushing).

## Day to day

| I want to...                                 | Do this                                              |
|----------------------------------------------|------------------------------------------------------|
| add or remove an excluded domain or address  | edit `src/Config.gs`, `npm run push`, run `runSweepNow` (see "Customize") |
| change block length, title or emoji          | same                                                 |
| preview what a sweep would do, writing nothing | run `dryRunSweep`                                  |
| skip the blocks for one meeting              | delete them on the calendar; they stay deleted       |
| put a block at a different time              | drag it; it stays there until the meeting itself moves |
| pause the automation                         | run `teardown` (blocks stay); `setup` to resume      |
| remove every block the script made           | run `deleteAllBuffers`                               |
| see what it has been doing                   | `npm run logs`, or Executions in the editor          |

## How it works

- `Sync.gs`: the `onCalendarChange` trigger pulls only changed events using a
  Calendar sync token. `dailySweep` lists the next 30 days (a moving window), reconciles every
  meeting and runs orphan cleanup.
- `Classify.gs`: `isCustomerMeeting(event)` applies the rules above.
- `Buffers.gs`: creates, moves and deletes blocks. Every block carries private
  extended properties (`mbuf`, `mbufParent`, `mbufKind`) so it can always be
  linked back to its meeting and told apart from a hand-made event with the
  same title. Hand-made events with a block title are removed only when no
  meeting sits right next to them.
- `Lock.gs`: one run at a time; the trigger fires for our own writes too.
- Blocks you drag by hand are pinned within a minute and left where you put
  them (`respectManualMoves`). If the meeting itself is rescheduled the pin is
  cleared and the block snaps back next to the new time; if the meeting is
  cancelled the block is deleted as usual. Blocks you delete by hand stay
  deleted (`respectManualDeletes`).
