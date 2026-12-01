/**
 * Meeting Buffers configuration.
 *
 * Copy this file to src/Config.gs and fill in your own addresses and domains.
 * src/Config.gs is git-ignored so your real values never reach the repo.
 *
 * This is the only file you should need to edit. After changing it, run
 * `npm run push` from the project folder (or paste it into the editor),
 * then run `runSweepNow()` once so existing meetings pick up the change.
 */
const CONFIG = {
  // Calendar to watch and write to. "primary" is your own main calendar.
  calendarId: 'primary',

  // Your own addresses. Anyone here is never counted as an external attendee.
  myEmails: [
    'you@your-company.com',
    'you.personal@example.com',
  ],

  // Attendees from these domains (and their subdomains) are internal.
  internalDomains: [
    'your-company.com',
    'your-personal-domain.example',
  ],

  // Meeting recorder / notetaker bots. Never counted as external attendees.
  botDomains: [
    'assistant.gong.io',
    'gong.io',
    'otter.ai',
    'fireflies.ai',
    'read.ai',
    'fathom.video',
    'tldv.io',
    'avoma.com',
    'chorus.ai',
    'sembly.ai',
    'fellow.app',
    'notetaker.zoom.us',
    'zoom.us',
  ],

  // Google's own calendar addresses: rooms, resources and shared team
  // calendars (…@group.calendar.google.com) that appear as organizer.
  systemDomains: [
    'calendar.google.com',
  ],

  // Specific addresses to ignore (contractors, partners, etc.).
  ignoreEmails: [],

  // The two blocks. Titles are used verbatim; change the emoji or text freely.
  prep: { minutes: 30, title: '🎓 Meeting Prep (30 min)' },
  post: { minutes: 30, title: '📝 Post-Meeting Notes & Updates (30 min)' },

  // Skip meetings longer than this many hours (all-day events are always skipped).
  maxMeetingHours: 5,

  // How far ahead to look when creating blocks and cleaning up orphans.
  lookaheadDays: 30,

  // true = blocks show you as Busy; false = Free.
  busy: true,

  // Google Calendar color id for the blocks (1-11) or null for the calendar default.
  // 1 lavender, 2 sage, 3 grape, 4 flamingo, 5 banana, 6 tangerine,
  // 7 peacock, 8 graphite, 9 blueberry, 10 basil, 11 tomato
  colorId: null,

  // Popup reminder minutes before each block, or null for no reminder.
  reminderMinutes: null,

  // If you delete a block by hand, keep it deleted (true) or recreate it on
  // the next sweep (false).
  respectManualDeletes: true,

  // If you drag a block to another time, leave it there (true) or snap it
  // back next to the meeting on the next sweep (false). A pinned block still
  // snaps back if the meeting itself is rescheduled, and is still deleted
  // if the meeting is cancelled.
  respectManualMoves: true,

  // true = log what would happen, write nothing. Useful for a first dry run.
  dryRun: false,
};
