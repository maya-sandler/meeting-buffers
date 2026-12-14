# Meeting Buffers

A Google Apps Script, running as you, that puts two private blocks around every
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

All rules live in `src/Config.gs`.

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
| `lookaheadDays`        | `30`    | How far ahead blocks are created and cleaned up           |
| `busy`                 | `true`  | Blocks show you as Busy (`false` = Free)                  |
| `colorId`              | `null`  | Calendar color for the blocks, 1 to 11                    |
| `reminderMinutes`      | `null`  | Popup reminder before each block                          |
| `respectManualDeletes` | `true`  | A block you delete by hand is not recreated               |
| `respectManualMoves`   | `true`  | A block you drag by hand stays where you put it           |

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

0. Copy the two example files and fill them in (block length and excluded
   addresses are covered in "Customize before you set it up" above). Your real
   values are git-ignored, so they stay on your machine and in your Apps Script
   project only:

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
| pause the automation                         | run `teardown` (blocks stay); `setup` to resume; see "Turn it off" |
| remove every block the script made           | run `teardown`, then `deleteAllBuffers`              |
| see what it has been doing                   | `npm run logs`, or Executions in the editor          |

## Turn it off

These are functions inside the script, not terminal commands. Open the project
(`npm run open`), pick the function in the dropdown at the top of the editor,
and press Run.

| I want to...                         | Run                              | What happens |
|--------------------------------------|----------------------------------|--------------|
| Pause it                             | `teardown`                       | Removes both triggers. New meetings get no blocks, and existing blocks stop following moved or declined meetings. They stay on your calendar. Run `setup` to turn it back on. |
| Pause it and clear the blocks        | `teardown`, then `deleteAllBuffers` | Deletes every block the script made, from the past 7 days to the next 60 days. Run `teardown` first, or the next calendar change would create them again. |
| Remove it completely                 | the steps below                  | Nothing of it is left in your Google account. |

To remove it completely:

1. Run `teardown`, then `deleteAllBuffers`.
2. Open <https://script.google.com>, select the Meeting Buffers project and
   remove it. Its triggers are deleted with it.
3. Optional: revoke its access at <https://myaccount.google.com/permissions>.
4. Optional: delete this folder and the GitHub repo.

Blocks you delete by hand never come back, with or without the automation.

## How it works

- `Sync.gs`: the `onCalendarChange` trigger pulls only changed events using a
  Calendar sync token. `dailySweep` lists the next 30 days, reconciles every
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
