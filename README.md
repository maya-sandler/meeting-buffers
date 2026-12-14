# Meeting Buffers

A Google Apps Script, running as you, that puts two blocks around every
customer meeting on your Google Calendar and keeps them in sync:

- `🎓 Meeting Prep (30 min)` right before the meeting
- `📝 Post-Meeting Notes & Updates (30 min)` right after it

The blocks keep following the meeting after they are created. Within about a
minute of a change:

- **You move the meeting:** both blocks move with it and sit right before and
  after the new time.
- **You decline it, or it is cancelled or deleted:** both blocks are removed.
  If you change your answer back to Yes or Maybe, they come back.
- **It stops qualifying**, for example the last external guest is removed:
  both blocks are removed.
- **You drag a block yourself:** it stays where you put it, until the meeting
  itself moves.

A new customer meeting gets its two blocks as soon as the invitation reaches
your calendar, whether you accepted it, answered Maybe, or have not replied yet.
A daily sweep at 06:00 catches anything missed and removes stand-alone blocks
whose meeting is gone.

## What counts as a customer meeting

A timed event (not all-day) of 5 hours or less that you have not declined and
that has at least one attendee or organizer who is not:

- you (the addresses listed under `myEmails` in the config)
- anyone at a domain listed under `internalDomains` (your company, your personal domain)
- a recorder bot (Gong, Otter, Fireflies, Read.ai, Fathom, tl;dv, Avoma, Chorus,
  Sembly, Fellow, Zoom notetaker)
- a room, calendar resource, or shared team calendar (Google's own calendar addresses)

All rules live in `src/Config.gs`, which you create in setup step 2.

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

## Who can see the blocks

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

## Tooling

Code is pushed with [clasp](https://github.com/google/clasp), Google's official
command-line tool for Apps Script (docs: <https://developers.google.com/apps-script/guides/clasp>).
It signs in as you with OAuth and only needs the "Create and update Google Apps
Script projects" permission for this project; the Drive permissions let it place
the project in your Drive, and the rest can be declined.

## One-time setup

Each person installs their own copy, because the script runs inside the Google
account of whoever sets it up. Anyone on the team can do this in about ten
minutes. Do the steps in order.

### 1. Clone the repo

```bash
git clone https://github.com/maya-sandler/meeting-buffers.git
cd meeting-buffers
npm install
```

If the repo is private and the clone says "not found", ask the repo owner to add
you as a collaborator. Cloning only copies the code. Nothing is installed in
Google until step 8, and nobody else's calendar is touched.

### 2. Set your preferences

> **Note:** Blocks are 30 minutes by default and the exclusion lists hold
> placeholders. Set your own values before step 8, so the first sweep already
> uses them.

Create your config file from the template, then edit it. It is git-ignored, so
your real addresses stay on your machine.

```bash
cp Config.example.gs src/Config.gs
```

#### Change the length of the blocks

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

#### Exclude email addresses and domains

An excluded person never makes a meeting a customer meeting. A meeting gets
blocks only if at least one attendee or the organizer is **not** excluded, so a
meeting with just you, your colleagues and a notetaker bot gets none.

| Setting           | Use it for                                          | Example                    |
|-------------------|-----------------------------------------------------|----------------------------|
| `myEmails`        | Your own addresses, work and personal               | `'you@your-company.com'`   |
| `internalDomains` | Everyone at a domain, subdomains included           | `'your-company.com'`       |
| `ignoreEmails`    | Single addresses: a contractor, a partner, a friend | `'partner@example.com'`    |
| `botDomains`      | Meeting recorders and notetakers                    | `'otter.ai'`               |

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

#### Other settings

| Setting                | Default | What it does                                              |
|------------------------|---------|-----------------------------------------------------------|
| `maxMeetingHours`      | `5`     | Skip meetings longer than this (all-day is always skipped) |
| `lookaheadDays`        | `30`    | Size of the moving window ahead of today (see "How far ahead it looks") |
| `busy`                 | `true`  | Blocks show you as Busy (`false` = Free)                  |
| `colorId`              | `null`  | Calendar color for the blocks, 1 to 11                    |
| `reminderMinutes`      | `null`  | Popup reminder before each block                          |
| `respectManualDeletes` | `true`  | A block you delete by hand is not recreated               |
| `respectManualMoves`   | `true`  | A block you drag by hand stays where you put it           |

### 3. Create your project link file

```bash
cp .clasp.json.example .clasp.json
```

This file links the folder to your Apps Script project. Leave it as it is. Step 6
fills in your project's ID. It is git-ignored too.

### 4. Enable the Apps Script API

Turn on the toggle at <https://script.google.com/home/usersettings> for your
account.

### 5. Sign the clasp tool in to your Google account

```bash
npm run login
```

A browser opens. Approve with the Google account whose calendar you want to manage.

### 6. Create your Apps Script project and upload the code

The script runs inside Google, not on your computer. These commands put it there:

```bash
npx clasp create --type standalone --title "Meeting Buffers" --rootDir ./src
git checkout src/appsscript.json
npm run push
```

- `clasp create` makes a new, empty Apps Script project in your Google account.
  You can see it at <https://script.google.com> under "My Projects".
- `git checkout src/appsscript.json` restores the settings file that
  `clasp create` replaces. It switches on the Calendar connection the script needs.
- `npm run push` uploads the code from the `src` folder into that project.

### 7. Check your settings in a dry run

A dry run only reads your calendar and writes nothing. Open the project
(`npm run open`), pick each function below in the dropdown, and press Run. The
first run asks you to approve the Calendar permission once.

1. `testClassify` lists every event in the next 14 days as KEEP or skip, with the
   reason.
2. `dryRunSweep` lists every block that step 8 would create, move or delete in the
   next 30 days, each marked "[dry-run]".

If something is misclassified, fix `src/Config.gs`, run `npm run push`, and run
them again. Repeat until the lists look right.

### 8. Turn it on

Run `setup` in the editor. It takes a few seconds to a minute and does two things:

- Installs the two triggers: one that runs on every calendar change, and one
  daily sweep at 06:00
- Runs the first sweep, which creates the blocks for every customer meeting in
  the **next 30 days**

**What to expect.** The log ends with "Done. Meeting Buffers is live." Between,
you see `Full sweep: N event(s) in the next 30 days` and one `CREATE prep` and one
`CREATE post` line per customer meeting. Your calendar then shows the blocks right
before and after those meetings. The blocks should match the `dryRunSweep` list
from step 7.

**What to check to be sure your configuration is good:**

- The number of `CREATE prep` lines matches the customer meetings you expect.
  Internal meetings, meetings with only notetaker bots, and meetings you
  declined get none.
- In the calendar, each block sits right before or after its meeting, shows you
  as Busy, and has only you on it.
- The log has no red error lines. In the editor's Triggers page (clock icon) you
  see two triggers, one on calendar updates and one daily.
- If a meeting got blocks that should not have, add its address or domain to the
  exclusion lists, run `npm run push`, then run `runSweepNow`. The blocks are
  removed. If none were created at all, you may have no customer meetings in the
  next 30 days, or your exclusions are too broad.

## Day to day

To change a setting after setup, edit `src/Config.gs`, run `npm run push`, then
run `runSweepNow` once. The sweep resizes and retitles existing blocks, removes
blocks around meetings that are now excluded, and adds blocks to meetings that
now qualify. Blocks you dragged by hand are left as you placed them.

| I want to...                                 | Do this                                              |
|----------------------------------------------|------------------------------------------------------|
| Add or remove an excluded domain or address  | Edit `src/Config.gs`, `npm run push`, run `runSweepNow` (see setup step 2) |
| Change block length, title or emoji          | Same                                                 |
| Preview what a sweep would do, writing nothing | Run `dryRunSweep`                                  |
| Skip the blocks for one meeting              | Delete them on the calendar; they stay deleted       |
| Put a block at a different time              | Drag it; it stays there until the meeting itself moves |
| Pause the automation                         | Run `teardown` (blocks stay); `setup` to resume; see "Turn it off" |
| Remove every block the script made           | Run `teardown`, then `deleteAllBuffers`              |
| See what it has been doing                   | `npm run logs`, or Executions in the editor          |

## Turn it off

These are functions inside the script, not terminal commands. Open the project
(`npm run open`), pick the function in the dropdown at the top of the editor,
and press Run.

| I want to...                         | Run                              | What happens |
|--------------------------------------|----------------------------------|--------------|
| Pause it                             | `teardown`                       | Removes both triggers. New meetings get no blocks, and existing blocks stop following moved or declined meetings. They stay on your calendar. Run `setup` to turn it back on. |
| Pause it and clear the blocks        | `teardown`, then `deleteAllBuffers` | Deletes every block the script made, from the past 7 days to the next 60 days. Run `teardown` first, or the next calendar change would create them again. |
| Remove it completely                 | The steps below                  | Nothing of it is left in your Google account. |

To remove it completely:

1. Run `teardown`, then `deleteAllBuffers`.
2. Open <https://script.google.com>, select the Meeting Buffers project and
   remove it. Its triggers are deleted with it.
3. Optional: revoke its access at <https://myaccount.google.com/permissions>.
4. Optional: delete this folder and the GitHub repo.

Blocks you delete by hand never come back, with or without the automation.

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
