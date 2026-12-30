// FILE: src/services/seeker/alerts/alert-sweep-service.js
// Turns due alerts into queued emails. Due alerts are taken in small batches and
// grouped by search, so a hundred users who saved "react, India" cost one query.
//
// ORDER MATTERS FOR SAFETY. The email is queued first, then its jobs go into the
// ledger, then the alert moves to its next run. A crash at any point leaves the alert
// due, and the next sweep finds the same uniqueKey already queued and carries on.

import { getJobListsForUsers } from '../../../models/seeker/seeker-job-lists-queries.js';
import { listDueAlerts, advanceAlertRun } from '../../../models/seeker/job-alert-model.js';
import { enqueueUserEmail, USER_EMAIL_KINDS } from '../../../models/seeker/user-email-model.js';
import {
  findSentItemKeys, recordEmailItems, EMAIL_ITEM_KINDS,
} from '../../../models/seeker/user-email-item-model.js';
import { calculateNextRunAt } from './alert-schedule-helpers.js';
import { findNewJobsForCriteria } from './alert-job-matcher-service.js';

export const MAXIMUM_JOBS_PER_EMAIL = 10;

/** Alerts that ask the same question, together. */
export function groupAlertsByQuery(alerts) {
  const groups = new Map();
  for (const alert of alerts) {
    const group = groups.get(alert.queryKey);
    if (group) group.push(alert);
    else groups.set(alert.queryKey, [alert]);
  }
  return [...groups.values()];
}

const toItems = (jobIds) => jobIds.map((jobId) => ({ kind: EMAIL_ITEM_KINDS.ALERT_JOB, itemKey: jobId }));

/** Queue one alert's email, or nothing when it has no new jobs. Returns true if queued. */
async function processAlert(alert, matchingJobs, hiddenJobIds, now) {
  const jobIds = matchingJobs.map((job) => job._id.toString());
  const sentJobIds = await findSentItemKeys(alert.userId, EMAIL_ITEM_KINDS.ALERT_JOB, jobIds);
  const newJobIds = jobIds.filter((jobId) => !sentJobIds.has(jobId) && !hiddenJobIds.has(jobId));

  let isQueued = false;
  if (newJobIds.length > 0) {
    const { email, isNew } = await enqueueUserEmail({
      uniqueKey: `alert:${alert._id}:${alert.nextRunAt.toISOString()}`,
      userId: alert.userId,
      kind: USER_EMAIL_KINDS.JOB_ALERT,
      alertId: alert._id,
      content: { jobIds: newJobIds.slice(0, MAXIMUM_JOBS_PER_EMAIL), totalNewCount: newJobIds.length },
    }, now);
    // From the stored email, not from this run: after a crash they can differ.
    await recordEmailItems({ userId: alert.userId, emailId: email._id, items: toItems(email.content.jobIds) }, now);
    isQueued = isNew;
  }
  await advanceAlertRun(alert, calculateNextRunAt(alert, now), now);
  return isQueued;
}

/**
 * Process one batch of due alerts. `limit` is the number of emails still allowed
 * today, so alerts past the cap stay due instead of piling up in the queue.
 */
export async function sweepDueAlerts({ now = new Date(), limit = 50 } = {}, {
  findJobs = findNewJobsForCriteria,
} = {}) {
  const alerts = await listDueAlerts(now, limit);
  if (alerts.length === 0) return { alertCount: 0, queryCount: 0, queuedCount: 0, failedCount: 0 };

  // Jobs the user already applied to or hid are never news to them.
  const hiddenJobIdsByUser = await getJobListsForUsers(alerts.map((alert) => alert.userId));
  const groups = groupAlertsByQuery(alerts);
  let queuedCount = 0;
  let failedCount = 0;
  for (const group of groups) {
    let matchingJobs;
    try {
      matchingJobs = await findJobs(group[0].criteria, { now });
    } catch (error) {
      failedCount += group.length;
      console.warn(`[alerts] a search failed, ${group.length} alert(s) stay due: ${error.message}`);
      continue;
    }
    for (const alert of group) {
      try {
        const hiddenJobIds = hiddenJobIdsByUser.get(alert.userId.toString()) ?? new Set();
        if (await processAlert(alert, matchingJobs, hiddenJobIds, now)) queuedCount += 1;
      } catch (error) {
        failedCount += 1;
        console.warn(`[alerts] alert ${alert._id} stays due: ${error.message}`);
      }
    }
  }
  return { alertCount: alerts.length, queryCount: groups.length, queuedCount, failedCount };
}
