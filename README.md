# Meeting Buffers

A Google Apps Script, running as you, that puts two private blocks around every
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

## Tooling

Code is pushed with [clasp](https://github.com/google/clasp), Google's official
command-line tool for Apps Script (docs: <https://developers.google.com/apps-script/guides/clasp>).
It signs in as you with OAuth and only needs the "Create and update Google Apps
Script projects" permission for this project; the Drive permissions let it place
the project in your Drive, and the rest can be declined.

## One-time setup

0. Copy the two example files and fill them in. Your real values are git-ignored,
   so they stay on your machine and in your Apps Script project only:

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
| add or remove an excluded domain or address  | edit `src/Config.gs`, `npm run push`, run `runSweepNow` |
| change block length, title or emoji          | same                                                 |
| preview what a sweep would do, writing nothing | run `dryRunSweep`                                  |
| skip the blocks for one meeting              | delete them on the calendar; they stay deleted       |
| put a block at a different time              | drag it; it stays there until the meeting itself moves |
| pause the automation                         | run `teardown` (blocks stay); `setup` to resume      |
| remove every block the script made           | run `deleteAllBuffers`                               |
| see what it has been doing                   | `npm run logs`, or Executions in the editor          |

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
