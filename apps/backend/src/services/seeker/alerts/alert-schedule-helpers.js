// FILE: src/services/seeker/alerts/alert-schedule-helpers.js
// When a user's next email is due, in their own time zone. Luxon does the calendar
// arithmetic, so 8 in the morning stays 8 in the morning across a clock change.

import { DateTime } from 'luxon';
import { ALERT_FREQUENCIES, DEFAULT_SEND_HOUR, DEFAULT_WEEKDAY } from './alert-validator.js';

/**
 * The next send time strictly after `now`, as a Date. Always computed from now, never
 * from the previous run, so a server that was down for a week sends one email when it
 * returns and not seven.
 */
export function calculateNextRunAt({
  frequency = ALERT_FREQUENCIES.DAILY, timezoneId, sendHour = DEFAULT_SEND_HOUR, weekday = DEFAULT_WEEKDAY,
}, now = new Date()) {
  const localNow = DateTime.fromJSDate(now, { zone: timezoneId });
  let nextRun = localNow.set({ hour: sendHour, minute: 0, second: 0, millisecond: 0 });
  if (frequency === ALERT_FREQUENCIES.WEEKLY) {
    nextRun = nextRun.plus({ days: (weekday - nextRun.weekday + 7) % 7 });
  }
  if (nextRun <= localNow) {
    nextRun = nextRun.plus(frequency === ALERT_FREQUENCIES.WEEKLY ? { weeks: 1 } : { days: 1 });
  }
  return nextRun.toJSDate();
}
