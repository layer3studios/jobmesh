// FILE: src/models/seeker/job-alert-model.js
// job_alerts: a seeker's saved searches. Every read and write a user can reach takes
// the userId, so one user can never see or change another's.
//
// nextRunAt is null while an alert is off, which keeps it out of the due query and
// its index entirely.

import { col } from '../../Db/connection.js';
import { toOid } from './seeker-user-shared-helpers.js';

const alertsCol = () => col('job_alerts');

export const MAXIMUM_ALERTS_PER_USER = 10;

/** Why an alert was switched off, when it was not the user who did it here. */
export const ALERT_DISABLED_REASONS = Object.freeze({
  UNSUBSCRIBED: 'unsubscribed', EMAIL_UNDELIVERABLE: 'email_undeliverable',
});

/** Idempotent index setup. Called on boot. */
export async function ensureJobAlertIndexes() {
  const collection = await alertsCol();
  await collection.createIndex({ userId: 1, createdAt: -1 }, { name: 'job_alerts_userId_createdAt' });
  await collection.createIndex(
    { nextRunAt: 1 },
    { name: 'job_alerts_due', partialFilterExpression: { nextRunAt: { $type: 'date' } } },
  );
}

export async function listAlertsForUser(userId) {
  const oid = toOid(userId);
  if (!oid) return [];
  return (await alertsCol()).find({ userId: oid }).sort({ createdAt: -1 }).toArray();
}

export async function countAlertsForUser(userId) {
  const oid = toOid(userId);
  return oid ? (await alertsCol()).countDocuments({ userId: oid }) : 0;
}

export async function getAlertForUser(userId, alertId) {
  const userOid = toOid(userId);
  const alertOid = toOid(alertId);
  if (!userOid || !alertOid) return null;
  return (await alertsCol()).findOne({ _id: alertOid, userId: userOid });
}

export async function insertAlertForUser(userId, alert, now = new Date()) {
  const document = {
    userId: toOid(userId), ...alert, disabledReason: null, lastRunAt: null, createdAt: now, updatedAt: now,
  };
  const { insertedId } = await (await alertsCol()).insertOne(document);
  return { ...document, _id: insertedId };
}

export async function updateAlertForUser(userId, alertId, changes, now = new Date()) {
  const userOid = toOid(userId);
  const alertOid = toOid(alertId);
  if (!userOid || !alertOid) return null;
  return (await alertsCol()).findOneAndUpdate(
    { _id: alertOid, userId: userOid },
    { $set: { ...changes, updatedAt: now } },
    { returnDocument: 'after' },
  );
}

export async function deleteAlertForUser(userId, alertId) {
  const userOid = toOid(userId);
  const alertOid = toOid(alertId);
  if (!userOid || !alertOid) return false;
  const { deletedCount } = await (await alertsCol()).deleteOne({ _id: alertOid, userId: userOid });
  return deletedCount === 1;
}

/** Switch off one alert, or all of a user's when alertId is omitted. */
export async function disableAlertsForUser(userId, { alertId = null, reason = null } = {}, now = new Date()) {
  const userOid = toOid(userId);
  if (!userOid) return 0;
  const filter = { userId: userOid, isEnabled: true };
  if (alertId) {
    const alertOid = toOid(alertId);
    if (!alertOid) return 0;
    filter._id = alertOid;
  }
  const { modifiedCount } = await (await alertsCol()).updateMany(
    filter,
    { $set: { isEnabled: false, nextRunAt: null, disabledReason: reason, updatedAt: now } },
  );
  return modifiedCount;
}

/** The alerts waiting longest, a small batch at a time. */
export async function listDueAlerts(now = new Date(), limit = 50) {
  return (await alertsCol())
    .find({ nextRunAt: { $lte: now }, isEnabled: true })
    .sort({ nextRunAt: 1, _id: 1 })
    .limit(limit)
    .toArray();
}

/**
 * Move an alert to its next run. Matching the old nextRunAt means a time zone the
 * user changed in the meantime is never overwritten with the old schedule.
 */
export async function advanceAlertRun(alert, nextRunAt, now = new Date()) {
  const { modifiedCount } = await (await alertsCol()).updateOne(
    { _id: alert._id, nextRunAt: alert.nextRunAt },
    { $set: { nextRunAt, lastRunAt: now } },
  );
  return modifiedCount === 1;
}

/** What the API returns. */
export function toPublicAlert(alert) {
  return {
    id: alert._id.toString(),
    name: alert.name,
    criteria: alert.criteria,
    frequency: alert.frequency,
    timezoneId: alert.timezoneId,
    sendHour: alert.sendHour,
    weekday: alert.weekday,
    isEnabled: alert.isEnabled,
    disabledReason: alert.disabledReason ?? null,
    nextRunAt: alert.nextRunAt ?? null,
    lastRunAt: alert.lastRunAt ?? null,
    createdAt: alert.createdAt,
    updatedAt: alert.updatedAt,
  };
}
