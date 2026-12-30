// FILE: src/services/seeker/user-email/user-email-content-service.js
// Turns a queued row into a finished email at the moment of sending. Everything is
// read fresh, so an alert switched off or a job closed since queueing is respected.
// Returns null when there is nothing left worth sending.

import { ObjectId } from 'mongodb';
import { col } from '../../../Db/connection.js';
import { NOT_ADMIN_HIDDEN } from '../../../Db/jobs/jobs-query-builder.js';
import { getAlertForUser } from '../../../models/seeker/job-alert-model.js';
import { toEmailPreferences } from '../../../models/seeker/email-preferences-model.js';
import { normaliseApplied } from '../../../models/seeker/seeker-user-shared-helpers.js';
import { USER_EMAIL_KINDS } from '../../../models/seeker/user-email-model.js';
import { readClosesAt } from '../../shared/job-facts-adapter.js';
import { buildJobAlertEmail } from '../../email/templates/job-alert-template.js';
import { buildReminderEmail } from '../../email/templates/reminder-template.js';
import { ALERT_JOB_PROJECTION } from '../alerts/alert-job-matcher-service.js';
import { buildUnsubscribeUrl, UNSUBSCRIBE_SCOPES } from '../../email/unsubscribe-token-helpers.js';

/** The jobs still open, in the order given. */
async function loadOpenJobs(jobIds) {
  const jobs = await (await col('jobs')).find(
    { _id: { $in: jobIds.map((jobId) => new ObjectId(jobId)) }, Status: 'active', ...NOT_ADMIN_HIDDEN },
    { projection: ALERT_JOB_PROJECTION },
  ).toArray();
  const jobById = new Map(jobs.map((job) => [job._id.toString(), job]));
  return jobIds.map((jobId) => jobById.get(jobId)).filter(Boolean);
}

async function buildAlertContent(email) {
  const alert = await getAlertForUser(email.userId, email.alertId);
  if (!alert?.isEnabled) return null;
  const jobs = await loadOpenJobs(email.content.jobIds);
  if (jobs.length === 0) return null;
  const closedCount = email.content.jobIds.length - jobs.length;
  return buildJobAlertEmail({ alert, jobs, totalNewCount: email.content.totalNewCount - closedCount });
}

async function buildReminderContent(email, user) {
  const preferences = toEmailPreferences(user.emailPreferences);
  const closingJobs = preferences.hasClosingSoonReminders
    ? (await loadOpenJobs(email.content.closingJobs.map(({ jobId }) => jobId)))
      .map((job) => ({ job, closesAt: readClosesAt(job) })).filter(({ closesAt }) => closesAt)
    : [];
  const applicationByJobId = new Map(
    normaliseApplied(user.appliedJobs).map((application) => [String(application.jobId), application]),
  );
  const followUps = preferences.hasFollowUpReminders
    ? email.content.followUps.map(({ jobId }) => applicationByJobId.get(jobId)).filter(Boolean)
    : [];
  if (closingJobs.length + followUps.length === 0) return null;
  return buildReminderEmail({
    userId: user._id, timezoneId: preferences.timezoneId ?? 'UTC', closingJobs, followUps,
  });
}

/** { to, subject, html, text, unsubscribeUrl } or null. */
export async function buildUserEmailContent(email) {
  const user = await (await col('users')).findOne(
    { _id: email.userId },
    { projection: { email: 1, emailPreferences: 1, appliedJobs: 1 } },
  );
  if (!user?.email) return null;
  const content = email.kind === USER_EMAIL_KINDS.JOB_ALERT
    ? await buildAlertContent(email)
    : await buildReminderContent(email, user);
  if (!content) return null;
  return {
    ...content,
    to: user.email,
    // The mail app's own button carries no choice of list, so it stops everything.
    unsubscribeUrl: buildUnsubscribeUrl({ userId: user._id, scope: UNSUBSCRIBE_SCOPES.ALL }),
  };
}
