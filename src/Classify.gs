/**
 * Decides whether a calendar event is a customer meeting that should get
 * prep/post blocks. Pure function: takes a Calendar API event resource.
 *
 * Returns { ok: boolean, reason: string }.
 */
function isCustomerMeeting(ev) {
  if (!ev) return skip_('no event');
  if (ev.status === 'cancelled') return skip_('cancelled');
  if (isBuffer(ev)) return skip_('is a buffer block');
  if (bufferKindByTitle(ev.summary)) return skip_('has a buffer title');

  if (!ev.start || !ev.start.dateTime || !ev.end || !ev.end.dateTime) {
    return skip_('all-day event');
  }
  if (ev.eventType && ev.eventType !== 'default') {
    return skip_('event type ' + ev.eventType);
  }

  const start = new Date(ev.start.dateTime);
  const end = new Date(ev.end.dateTime);
  const hours = (end - start) / 36e5;
  if (hours <= 0) return skip_('zero length');
  if (hours > CONFIG.maxMeetingHours) {
    return skip_('longer than ' + CONFIG.maxMeetingHours + 'h (' + hours.toFixed(1) + 'h)');
  }

  const attendees = ev.attendees || [];
  const me = attendees.find(a => a.self) || attendees.find(a => isMe_(a.email));
  if (me && me.responseStatus === 'declined') return skip_('declined');

  const people = attendees.slice();
  if (ev.organizer && ev.organizer.email) people.push({ email: ev.organizer.email });

  const external = [];
  const seen = {};
  people.forEach(a => {
    if (!a.email || a.resource) return;
    const email = a.email.toLowerCase();
    if (seen[email]) return;
    seen[email] = true;
    if (!isInternal_(email)) external.push(email);
  });

  if (external.length === 0) return skip_('no external attendees');
  return { ok: true, reason: 'external: ' + external.join(', ') };
}

function skip_(reason) {
  return { ok: false, reason: reason };
}

function isMe_(email) {
  if (!email) return false;
  email = email.toLowerCase();
  return CONFIG.myEmails.some(e => e.toLowerCase() === email);
}

/** Internal = me, an ignored address, an internal, bot or Google system domain. */
function isInternal_(email) {
  email = email.toLowerCase();
  if (isMe_(email)) return true;
  if (CONFIG.ignoreEmails.some(e => e.toLowerCase() === email)) return true;
  const domain = email.split('@')[1] || '';
  const domains = CONFIG.internalDomains.concat(CONFIG.botDomains, CONFIG.systemDomains || []);
  return domains.some(d => {
    d = d.toLowerCase();
    return domain === d || domain.endsWith('.' + d);
  });
}
