// FILE: src/services/seeker/user-email/reminder-settings-service.js
// The two reminder switches. Off until the user turns them on.

import { HttpError } from '../../../middleware/error-handler-middleware.js';
import { getEmailPreferences, setEmailPreferences } from '../../../models/seeker/email-preferences-model.js';
import { calculateNextRunAt } from '../alerts/alert-schedule-helpers.js';
import { readBoolean, readTimezoneId } from '../alerts/alert-validator.js';

const userNotFound = () => new HttpError(404, 'User not found', 'USER_NOT_FOUND');

export async function readReminderSettings(userId) {
  const preferences = await getEmailPreferences(userId);
  if (!preferences) throw userNotFound();
  return preferences;
}

/** Fields left out keep their value. A time zone is needed to turn a reminder on. */
export async function saveReminderSettings(userId, body, now = new Date()) {
  const existing = await readReminderSettings(userId);
  const preferences = {
    hasClosingSoonReminders: readBoolean(
      body?.hasClosingSoonReminders, 'hasClosingSoonReminders', existing.hasClosingSoonReminders,
    ),
    hasFollowUpReminders: readBoolean(
      body?.hasFollowUpReminders, 'hasFollowUpReminders', existing.hasFollowUpReminders,
    ),
    timezoneId: body?.timezoneId === undefined ? existing.timezoneId : readTimezoneId(body.timezoneId),
  };
  const isAnyEnabled = preferences.hasClosingSoonReminders || preferences.hasFollowUpReminders;
  if (isAnyEnabled) readTimezoneId(preferences.timezoneId);
  const nextReminderAt = isAnyEnabled ? calculateNextRunAt({ timezoneId: preferences.timezoneId }, now) : null;
  const saved = await setEmailPreferences(userId, preferences, nextReminderAt);
  if (!saved) throw userNotFound();
  return saved;
}
