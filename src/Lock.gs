/**
 * The calendar trigger fires on every change, including our own writes, so
 * several runs can overlap. Only one may touch the calendar at a time.
 */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    console.log('Another run holds the lock; skipping this one');
    return;
  }
  try {
    fn();
  } finally {
    lock.releaseLock();
  }
}
