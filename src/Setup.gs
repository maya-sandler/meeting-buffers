/**
 * Functions you run by hand from the Apps Script editor
 * (pick the function in the toolbar dropdown, press Run).
 *
 *   testClassify()     - show which upcoming meetings would get blocks and why
 *                        the others would not. Writes nothing. Run this first.
 *   dryRunSweep()      - show every create/move/delete a sweep would do. Writes nothing.
 *   setup()            - install the triggers and do the first real sweep.
 *   runSweepNow()      - run the full sweep now (after a config change, say).
 *   teardown()         - remove the triggers; existing blocks stay.
 *   deleteAllBuffers() - remove every block the script created.
 */

function setup() {
  removeTriggers_();
  const email = myCalendarEmail_();
  ScriptApp.newTrigger('onCalendarChange')
    .forUserCalendar(email)
    .onEventUpdated()
    .create();
  ScriptApp.newTrigger('dailySweep')
    .timeBased()
    .everyDays(1)
    .atHour(6)
    .create();
  props_().deleteProperty('syncToken');
  console.log('Triggers installed for ' + email + '. Running the first sweep...');
  dailySweep();
  console.log('Done. Meeting Buffers is live.');
}

function teardown() {
  removeTriggers_();
  console.log('Triggers removed. Existing blocks were left in place; run deleteAllBuffers() to remove them.');
}

function runSweepNow() {
  dailySweep();
}

function dryRunSweep() {
  const prev = CONFIG.dryRun;
  CONFIG.dryRun = true;
  try {
    fullSweep_({ skipToken: true });
  } finally {
    CONFIG.dryRun = prev;
  }
}

function testClassify() {
  const now = new Date();
  const items = listEvents_({
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + 14 * 864e5).toISOString(),
    singleEvents: true,
    showDeleted: false,
    orderBy: 'startTime',
    maxResults: 250,
  });
  let keep = 0;
  items.forEach(ev => {
    if (isBuffer(ev)) return;
    const cls = isCustomerMeeting(ev);
    if (cls.ok) keep++;
    const when = ev.start.dateTime ? fmt_(new Date(ev.start.dateTime)) : 'all-day ' + ev.start.date;
    console.log((cls.ok ? 'KEEP ' : 'skip ') + when + '  "' + (ev.summary || '(no title)') + '"  ' + cls.reason);
  });
  console.log(keep + ' of ' + items.length + ' events in the next 14 days would get blocks.');
}

function deleteAllBuffers() {
  const now = new Date();
  const items = listEvents_({
    timeMin: new Date(now.getTime() - 7 * 864e5).toISOString(),
    timeMax: new Date(now.getTime() + 2 * CONFIG.lookaheadDays * 864e5).toISOString(),
    privateExtendedProperty: [PROP_FLAG + '=1'],
    singleEvents: true,
    showDeleted: false,
    maxResults: 250,
  });
  items.forEach(b => deleteBuffer(b, 'deleteAllBuffers'));
  console.log('Deleted ' + items.length + ' block(s).');
}

function removeTriggers_() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
}

function myCalendarEmail_() {
  const e = Session.getEffectiveUser().getEmail();
  if (e) return e;
  return CalendarApp.getDefaultCalendar().getId();
}
