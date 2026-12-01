/**
 * Trigger entry points and the two sync paths:
 *  - onCalendarChange: fired by Google on every change to the calendar.
 *    Pulls only what changed (sync token) and reconciles those events.
 *  - dailySweep: full pass over the next CONFIG.lookaheadDays. Safety net
 *    for missed triggers, expired sync tokens, and orphan cleanup.
 */

function onCalendarChange(e) {
  withLock_(function () { incrementalSync_(); });
}

function dailySweep() {
  withLock_(function () { fullSweep_(); });
}

/* ---------- helpers ---------- */

function window_() {
  const now = new Date();
  return { min: now, max: new Date(now.getTime() + CONFIG.lookaheadDays * 864e5) };
}

function inWindow_(ev) {
  if (!ev.start || !ev.end) return false;
  const s = new Date(ev.start.dateTime || ev.start.date);
  const e = new Date(ev.end.dateTime || ev.end.date);
  const w = window_();
  return e >= w.min && s <= w.max;
}

/** Calendar.Events.list with paging; returns all items. */
function listEvents_(params) {
  const items = [];
  let pageToken = null;
  do {
    const p = Object.assign({}, params);
    if (pageToken) p.pageToken = pageToken;
    const resp = Calendar.Events.list(CONFIG.calendarId, p);
    (resp.items || []).forEach(i => items.push(i));
    pageToken = resp.nextPageToken;
  } while (pageToken);
  return items;
}

/* ---------- incremental path ---------- */

function incrementalSync_() {
  let token = props_().getProperty('syncToken');
  if (!token) {
    log_('No sync token yet; running a full sweep instead');
    fullSweep_();
    return;
  }

  const changed = [];
  let pageToken = null;
  do {
    let resp;
    try {
      const p = { syncToken: token, showDeleted: true, singleEvents: true, maxResults: 250 };
      if (pageToken) p.pageToken = pageToken;
      resp = Calendar.Events.list(CONFIG.calendarId, p);
    } catch (err) {
      if (/410|no longer valid|fullSyncRequired/i.test(String(err))) {
        log_('Sync token expired; running a full sweep');
        props_().deleteProperty('syncToken');
        fullSweep_();
        return;
      }
      throw err;
    }
    (resp.items || []).forEach(i => changed.push(i));
    pageToken = resp.nextPageToken;
    if (resp.nextSyncToken) token = resp.nextSyncToken;
  } while (pageToken);

  props_().setProperty('syncToken', token);
  log_('Incremental sync: ' + changed.length + ' changed event(s)');
  // Meetings first, then blocks, so a block we move because its meeting moved
  // is already in place when its own change report is looked at.
  changed.filter(e => !isBuffer(e)).forEach(handleChangedEvent_);
  changed.filter(e => isBuffer(e)).forEach(handleChangedEvent_);
}

function handleChangedEvent_(ev) {
  if (ev.status === 'cancelled') {
    // Deleted events come back with almost no fields, so use our index to
    // tell "one of our blocks was deleted" from "a meeting was deleted".
    const entry = indexLookup_(ev.id);
    if (entry) {
      if (!wasDeletedByUs_(ev.id) && CONFIG.respectManualDeletes) {
        suppress_(entry.p, entry.k, entry.e);
        log_('A ' + entry.k + ' block was deleted by hand; will not recreate it');
      }
      return;
    }
    findBuffersFor(ev.id).forEach(b => deleteBuffer(b, 'meeting cancelled'));
    return;
  }

  if (isBuffer(ev)) {                // a block changed: ours echoing back, or the user dragged it
    noticeBufferChange(ev);
    return;
  }
  if (!inWindow_(ev)) return;        // past, or too far out
  reconcileEvent(ev);
}

/* ---------- full path ---------- */

/**
 * Reconcile every event in the window and clean up orphans.
 * Also (re)establishes the sync token for the incremental path.
 */
function fullSweep_(opts) {
  opts = opts || {};
  const w = window_();
  const params = {
    timeMin: w.min.toISOString(),
    timeMax: w.max.toISOString(),
    singleEvents: true,
    showDeleted: false,
    maxResults: 250,
  };

  const items = [];
  let pageToken = null;
  let syncToken = null;
  do {
    const p = Object.assign({}, params);
    if (pageToken) p.pageToken = pageToken;
    const resp = Calendar.Events.list(CONFIG.calendarId, p);
    (resp.items || []).forEach(i => items.push(i));
    pageToken = resp.nextPageToken;
    if (resp.nextSyncToken) syncToken = resp.nextSyncToken;
  } while (pageToken);

  const meetingsById = {};
  const buffers = [];
  items.forEach(ev => {
    if (isBuffer(ev) || bufferKindByTitle(ev.summary)) buffers.push(ev);
    else meetingsById[ev.id] = ev;
  });
  log_('Full sweep: ' + items.length + ' event(s) in the next ' + CONFIG.lookaheadDays +
       ' days, ' + buffers.length + ' block(s)');

  Object.keys(meetingsById).forEach(id => reconcileEvent(meetingsById[id]));
  cleanupOrphans(buffers, meetingsById);
  if (!CONFIG.dryRun) pruneBookkeeping_();
  if (syncToken && !opts.skipToken && !CONFIG.dryRun) {
    props_().setProperty('syncToken', syncToken);
  }
}
