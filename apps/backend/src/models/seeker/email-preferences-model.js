// FILE: src/models/seeker/email-preferences-model.js
// users.emailPreferences: which reminders a seeker asked for, and when the next check
// is due. Both reminders are off until the user turns them on. nextReminderAt exists
// only while at least one is on.

import { usersCol, toOid } from './seeker-user-shared-helpers.js';

export const EMAIL_PREFERENCE_DEFAULTS = Object.freeze({
  hasClosingSoonReminders: false, hasFollowUpReminders: false, timezoneId: null,
});

/** Idempotent index setup. Called on boot. */
export async function ensureEmailPreferenceIndexes() {
  await (await usersCol()).createIndex(
    { 'emailPreferences.nextReminderAt': 1 },
    { name: 'users_nextReminderAt', sparse: true },
  );
}

/** Stored preferences with the defaults filled in. */
export function toEmailPreferences(stored) {
  return {
    hasClosingSoonReminders: stored?.hasClosingSoonReminders === true,
    hasFollowUpReminders: stored?.hasFollowUpReminders === true,
    timezoneId: stored?.timezoneId ?? null,
  };
}

export async function getEmailPreferences(userId) {
  const oid = toOid(userId);
  if (!oid) return null;
  const user = await (await usersCol()).findOne({ _id: oid }, { projection: { emailPreferences: 1 } });
  return user ? toEmailPreferences(user.emailPreferences) : null;
}

/** Replace the preferences. nextReminderAt of null removes the user from the due query. */
export async function setEmailPreferences(userId, preferences, nextReminderAt) {
  const oid = toOid(userId);
  if (!oid) return null;
  const { matchedCount } = await (await usersCol()).updateOne(
    { _id: oid },
    { $set: { emailPreferences: { ...toEmailPreferences(preferences), ...(nextReminderAt ? { nextReminderAt } : {}) } } },
  );
  return matchedCount === 1 ? toEmailPreferences(preferences) : null;
}

/** Turn both reminders off and keep the time zone. */
export async function disableRemindersForUser(userId) {
  const oid = toOid(userId);
  if (!oid) return;
  await (await usersCol()).updateOne(
    { _id: oid },
    {
      $set: {
        'emailPreferences.hasClosingSoonReminders': false,
        'emailPreferences.hasFollowUpReminders': false,
      },
      $unset: { 'emailPreferences.nextReminderAt': '' },
    },
  );
}

/** Users whose reminder check is due, longest wait first, with only what a check needs. */
export async function listUsersDueForReminders(now = new Date(), limit = 50) {
  return (await usersCol())
    .find(
      { 'emailPreferences.nextReminderAt': { $lte: now } },
      { projection: { emailPreferences: 1, appliedJobs: 1, comeBackTo: 1 } },
    )
    .sort({ 'emailPreferences.nextReminderAt': 1 })
    .limit(limit)
    .toArray();
}

export async function advanceReminderCheck(user, nextReminderAt) {
  await (await usersCol()).updateOne(
    { _id: user._id, 'emailPreferences.nextReminderAt': user.emailPreferences.nextReminderAt },
    { $set: { 'emailPreferences.nextReminderAt': nextReminderAt } },
  );
}
