// FILE: src/services/seeker/alerts/alert-service.js
// What a user can do with their saved searches. Every function takes the userId of
// the signed-in user.

import { HttpError } from '../../../middleware/error-handler-middleware.js';
import {
  listAlertsForUser, countAlertsForUser, getAlertForUser, insertAlertForUser, updateAlertForUser,
  toPublicAlert, MAXIMUM_ALERTS_PER_USER,
} from '../../../models/seeker/job-alert-model.js';
import { calculateNextRunAt } from './alert-schedule-helpers.js';
import { readJobFacts } from '../../shared/job-facts-adapter.js';
import { findNewJobsForCriteria } from './alert-job-matcher-service.js';
import { validateAlert, validateCriteria } from './alert-validator.js';

const PREVIEW_JOB_COUNT = 5;

const alertNotFound = () => new HttpError(404, 'Alert not found', 'ALERT_NOT_FOUND');

export async function listAlerts(userId) {
  return (await listAlertsForUser(userId)).map(toPublicAlert);
}

export async function getAlert(userId, alertId) {
  const alert = await getAlertForUser(userId, alertId);
  if (!alert) throw alertNotFound();
  return toPublicAlert(alert);
}

export async function createAlert(userId, body, now = new Date()) {
  const alert = validateAlert(body);
  if (await countAlertsForUser(userId) >= MAXIMUM_ALERTS_PER_USER) {
    throw new HttpError(409, `You can save up to ${MAXIMUM_ALERTS_PER_USER} alerts`, 'ALERT_LIMIT_REACHED');
  }
  const nextRunAt = alert.isEnabled ? calculateNextRunAt(alert, now) : null;
  return toPublicAlert(await insertAlertForUser(userId, { ...alert, nextRunAt }, now));
}

export async function updateAlert(userId, alertId, body, now = new Date()) {
  const existing = await getAlertForUser(userId, alertId);
  if (!existing) throw alertNotFound();
  const alert = validateAlert(body, existing);
  const updated = await updateAlertForUser(userId, alertId, {
    ...alert,
    nextRunAt: alert.isEnabled ? calculateNextRunAt(alert, now) : null,
    // Turning it back on, or off by hand, clears why it was switched off for them.
    ...(body?.isEnabled === undefined ? {} : { disabledReason: null }),
  }, now);
  if (!updated) throw alertNotFound();
  return toPublicAlert(updated);
}

/** What an alert would find today, before saving it. */
export async function previewCriteria(input, now = new Date()) {
  const jobs = await findNewJobsForCriteria(validateCriteria(input), { now });
  return {
    matchCount: jobs.length,
    jobs: jobs.slice(0, PREVIEW_JOB_COUNT).map((job) => ({
      id: job._id.toString(),
      title: job.JobTitle,
      company: job.Company,
      location: job.Location ?? null,
      firstSeenAt: job.createdAt,
      facts: readJobFacts(job),
    })),
  };
}
