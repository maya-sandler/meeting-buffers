/**
 * Creating, moving, deleting and reconciling the prep/post blocks.
 *
 * Every block we create carries private extended properties so we can find
 * it again and tell it apart from a hand-made event with the same title:
 *   mbuf        = "1"
 *   mbufParent  = id of the meeting it belongs to
 *   mbufKind    = "prep" | "post"
 */
const PROP_FLAG = 'mbuf';
const PROP_PARENT = 'mbufParent';
const PROP_KIND = 'mbufKind';
const PROP_PINNED = 'mbufPinned';        // "1" when the user moved the block by hand
const PROP_PIN_ANCHOR = 'mbufPinAnchor'; // the meeting's start|end when it was pinned

// Ids of blocks deleted during this execution, so a later step in the same
// run (orphan cleanup working from an older list) does not report them twice.
const DELETED_THIS_RUN_ = {};

function priv_(ev) {
  return (ev && ev.extendedProperties && ev.extendedProperties.private) || {};
}

function isBuffer(ev) {
  return priv_(ev)[PROP_FLAG] === '1';
}

function isPinned_(buf) {
  return priv_(buf)[PROP_PINNED] === '1';
}

/** "start|end" of a meeting, used to notice when a pinned block's meeting moved. */
function anchor_(parent) {
  return new Date(parent.start.dateTime).getTime() + '|' + new Date(parent.end.dateTime).getTime();
}

function bufferKindByTitle(title) {
  if (title === CONFIG.prep.title) return 'prep';
  if (title === CONFIG.post.title) return 'post';
  return null;
}

/** The two blocks a qualifying meeting should have. */
function desiredBuffers(ev) {
  const start = new Date(ev.start.dateTime);
  const end = new Date(ev.end.dateTime);
  return [
    {
      kind: 'prep',
      title: CONFIG.prep.title,
      start: new Date(start.getTime() - CONFIG.prep.minutes * 60000),
      end: start,
    },
    {
      kind: 'post',
      title: CONFIG.post.title,
      start: end,
      end: new Date(end.getTime() + CONFIG.post.minutes * 60000),
    },
  ];
}

/** All blocks we created for a given meeting id. */
function findBuffersFor(parentId) {
  return listEvents_({
    privateExtendedProperty: [PROP_FLAG + '=1', PROP_PARENT + '=' + parentId],
    showDeleted: false,
    singleEvents: true,
    maxResults: 50,
  });
}

function sameTime_(ev, d) {
  return new Date(ev.start.dateTime).getTime() === d.start.getTime() &&
         new Date(ev.end.dateTime).getTime() === d.end.getTime();
}

function bufferBody_(parent, d) {
  const props = {};
  props[PROP_FLAG] = '1';
  props[PROP_PARENT] = parent.id;
  props[PROP_KIND] = d.kind;
  props[PROP_PINNED] = '0';
  const body = {
    summary: d.title,
    start: { dateTime: d.start.toISOString() },
    end: { dateTime: d.end.toISOString() },
    transparency: CONFIG.busy ? 'opaque' : 'transparent',
    description: 'Auto-created for: ' + (parent.summary || '(no title)') +
                 (parent.htmlLink ? '\n' + parent.htmlLink : ''),
    reminders: CONFIG.reminderMinutes == null
      ? { useDefault: false, overrides: [] }
      : { useDefault: false, overrides: [{ method: 'popup', minutes: CONFIG.reminderMinutes }] },
    extendedProperties: { private: props },
  };
  if (CONFIG.colorId) body.colorId = String(CONFIG.colorId);
  return body;
}

function createBuffer(parent, d) {
  log_('CREATE ' + d.kind + ' for "' + parent.summary + '" ' + fmt_(d.start) + ' - ' + fmt_(d.end));
  if (CONFIG.dryRun) return null;
  const created = Calendar.Events.insert(bufferBody_(parent, d), CONFIG.calendarId);
  indexAdd_(created.id, parent.id, d.kind, d.end);
  return created;
}

function moveBuffer(buf, parent, d) {
  log_('MOVE ' + d.kind + ' for "' + parent.summary + '" -> ' + fmt_(d.start) + ' - ' + fmt_(d.end));
  if (CONFIG.dryRun) return buf;
  const body = bufferBody_(parent, d);
  const patch = {
    summary: d.title,
    start: body.start,
    end: body.end,
    description: body.description,
    extendedProperties: { private: body.extendedProperties.private }, // pinned back to "0"
  };
  return Calendar.Events.patch(patch, CONFIG.calendarId, buf.id);
}

/** The user dragged this block somewhere else: remember that and leave it there. */
function pinBuffer(buf, parent) {
  log_('PIN ' + priv_(buf)[PROP_KIND] + ' for "' + parent.summary + '" at ' +
       fmt_(new Date(buf.start.dateTime)) + ' (moved by hand; will stay there)');
  if (CONFIG.dryRun) return;
  const props = Object.assign({}, priv_(buf));
  props[PROP_PINNED] = '1';
  props[PROP_PIN_ANCHOR] = anchor_(parent);
  Calendar.Events.patch({ extendedProperties: { private: props } }, CONFIG.calendarId, buf.id);
}

/**
 * Called when a block itself changed on the calendar. If it no longer sits
 * where the rules put it, and its meeting has not moved, the user dragged it:
 * pin it. Uses a fresh copy of the block so an older change report does not
 * pin a block we have since moved ourselves.
 */
function noticeBufferChange(bufFromSync) {
  if (!CONFIG.respectManualMoves) return;
  const buf = getEventOrNull_(bufFromSync.id);
  if (!buf || buf.status === 'cancelled' || !isBuffer(buf) || isPinned_(buf)) return;
  const parentId = priv_(buf)[PROP_PARENT];
  if (!parentId) return;
  const parent = getEventOrNull_(parentId);
  if (!parent || parent.status === 'cancelled' || !isCustomerMeeting(parent).ok) return;
  const d = desiredBuffers(parent).find(x => x.kind === priv_(buf)[PROP_KIND]);
  if (!d || sameTime_(buf, d)) return;
  pinBuffer(buf, parent);
}

function deleteBuffer(buf, why) {
  if (DELETED_THIS_RUN_[buf.id]) return;
  DELETED_THIS_RUN_[buf.id] = true;
  log_('DELETE "' + buf.summary + '" ' + fmt_(new Date(buf.start.dateTime)) + (why ? ' (' + why + ')' : ''));
  if (CONFIG.dryRun) return;
  markDeletedByUs_(buf.id);
  try {
    Calendar.Events.remove(CONFIG.calendarId, buf.id);
  } catch (err) {
    if (!/410|404|deleted/i.test(String(err))) throw err;
  }
}

/**
 * Make reality match the rules for one (non-buffer) event:
 * - qualifies: ensure exactly one prep and one post block at the right times
 * - does not qualify: remove any blocks it has
 * Idempotent; safe to call as often as you like.
 */
function reconcileEvent(ev) {
  if (isBuffer(ev)) return;
  const cls = isCustomerMeeting(ev);
  const existing = findBuffersFor(ev.id);

  if (!cls.ok) {
    existing.forEach(b => deleteBuffer(b, 'parent no longer qualifies: ' + cls.reason));
    return;
  }

  desiredBuffers(ev).forEach(d => {
    const matches = existing.filter(b => priv_(b)[PROP_KIND] === d.kind);
    const keep = matches.shift();
    matches.forEach(b => deleteBuffer(b, 'duplicate'));
    if (!keep) {
      if (CONFIG.respectManualDeletes && isSuppressed_(ev.id, d.kind)) {
        log_('SKIP ' + d.kind + ' for "' + ev.summary + '" (deleted by hand earlier)');
        return;
      }
      createBuffer(ev, d);
    } else if (CONFIG.respectManualMoves && isPinned_(keep) && priv_(keep)[PROP_PIN_ANCHOR] === anchor_(ev)) {
      // Moved by hand and the meeting has not changed since: leave it alone.
    } else if (!sameTime_(keep, d) || keep.summary !== d.title) {
      moveBuffer(keep, ev, d);
    }
  });
}

/**
 * Remove blocks whose meeting is gone, cancelled, or no longer qualifies.
 * `buffers` are the buffer-looking events in the window; `meetingsById` the
 * non-buffer events in the same window.
 */
function cleanupOrphans(buffers, meetingsById) {
  buffers.forEach(buf => {
    if (DELETED_THIS_RUN_[buf.id]) return;
    const parentId = priv_(buf)[PROP_PARENT];
    if (parentId) {
      let parent = meetingsById[parentId];
      if (!parent) parent = getEventOrNull_(parentId);
      if (!parent || parent.status === 'cancelled') {
        deleteBuffer(buf, 'meeting gone');
        return;
      }
      const cls = isCustomerMeeting(parent);
      if (!cls.ok) deleteBuffer(buf, 'meeting no longer qualifies: ' + cls.reason);
      // Times are corrected by reconcileEvent(parent) during the sweep.
      return;
    }

    // Hand-made block with one of our titles: keep it only if a real meeting
    // sits right next to it.
    const kind = bufferKindByTitle(buf.summary);
    if (!kind) return;
    const bStart = new Date(buf.start.dateTime).getTime();
    const bEnd = new Date(buf.end.dateTime).getTime();
    const adjacent = Object.keys(meetingsById).some(id => {
      const m = meetingsById[id];
      if (!m.start || !m.start.dateTime) return false;
      const mStart = new Date(m.start.dateTime).getTime();
      const mEnd = new Date(m.end.dateTime).getTime();
      return kind === 'prep' ? mStart === bEnd : mEnd === bStart;
    });
    if (!adjacent) deleteBuffer(buf, 'stand-alone block, no meeting next to it');
  });
}

function getEventOrNull_(id) {
  try {
    return Calendar.Events.get(CONFIG.calendarId, id);
  } catch (err) {
    if (/404|410|Not Found|deleted/i.test(String(err))) return null;
    throw err;
  }
}

/* ---------- small bookkeeping in Script Properties ----------
 * bufIndex:   bufferId -> {p: parentId, k: kind, e: endMillis}
 *             so that when a buffer shows up as "cancelled" in the sync we
 *             know it was ours and which meeting it belonged to.
 * suppressed: "parentId|kind" -> endMillis, blocks the user deleted by hand.
 * deletedByUs: bufferId -> millis, our own recent deletions (not suppressions).
 */
function props_() { return PropertiesService.getScriptProperties(); }
function readJson_(key) { const v = props_().getProperty(key); return v ? JSON.parse(v) : {}; }
function writeJson_(key, obj) { props_().setProperty(key, JSON.stringify(obj)); }

function indexAdd_(bufId, parentId, kind, end) {
  const idx = readJson_('bufIndex');
  idx[bufId] = { p: parentId, k: kind, e: end.getTime() };
  writeJson_('bufIndex', idx);
}

function indexLookup_(bufId) {
  return readJson_('bufIndex')[bufId] || null;
}

function markDeletedByUs_(bufId) {
  const d = readJson_('deletedByUs');
  d[bufId] = Date.now();
  writeJson_('deletedByUs', d);
}

function wasDeletedByUs_(bufId) {
  return !!readJson_('deletedByUs')[bufId];
}

function suppress_(parentId, kind, end) {
  const s = readJson_('suppressed');
  s[parentId + '|' + kind] = end;
  writeJson_('suppressed', s);
}

function isSuppressed_(parentId, kind) {
  return !!readJson_('suppressed')[parentId + '|' + kind];
}

/** Drop bookkeeping for things that are more than a day in the past. */
function pruneBookkeeping_() {
  const cutoff = Date.now() - 24 * 3600 * 1000;
  const idx = readJson_('bufIndex');
  Object.keys(idx).forEach(k => { if (idx[k].e < cutoff) delete idx[k]; });
  writeJson_('bufIndex', idx);
  const s = readJson_('suppressed');
  Object.keys(s).forEach(k => { if (s[k] < cutoff) delete s[k]; });
  writeJson_('suppressed', s);
  const d = readJson_('deletedByUs');
  Object.keys(d).forEach(k => { if (d[k] < cutoff) delete d[k]; });
  writeJson_('deletedByUs', d);
}

function fmt_(date) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'EEE MMM d HH:mm');
}

function log_(msg) {
  console.log((CONFIG.dryRun ? '[dry-run] ' : '') + msg);
}
