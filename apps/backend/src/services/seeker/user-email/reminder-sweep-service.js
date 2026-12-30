// FILE: src/services/seeker/user-email/reminder-sweep-service.js
// Queues the daily reminder email for users who turned reminders on: saved jobs that
// close within three days, and applications due a follow-up. Each item is mentioned
// once. No items means no email.

import { ObjectId } from 'mongodb';
import { col } from '../../../Db/connection.js';
import { NOT_ADMIN_HIDDEN } from '../../../Db/jobs/jobs-query-builder.js';
import {
  listUsersDueForReminders, advanceReminderCheck,
} from '../../../models/seeker/email-preferences-model.js';
import { normaliseApplied } from '../../../models/seeker/seeker-user-shared-helpers.js';
import { enqueueUserEmail, USER_EMAIL_KINDS } from '../../../models/seeker/user-email-model.js';
import {
  findSentItemKeys, recordEmailItems, EMAIL_ITEM_KINDS,
} from '../../../models/seeker/user-email-item-model.js';
import { JOB_FACTS_PROJECTION, readClosesAt } from '../../shared/job-facts-adapter.js';
import { calculateNextRunAt } from '../alerts/alert-schedule-helpers.js';
import { resolveFollowUpDueAt, isFollowUpDue } from './follow-up-helpers.js';

const CLOSING_SOON_MILLISECONDS = 3 * 86_400_000;
const MAXIMUM_ITEMS_PER_SECTION = 10;

async function withoutSentItems(userId, kind, candidates) {
  const sentKeys = await findSentItemKeys(userId, kind, candidates.map((candidate) => candidate.itemKey));
  return candidates.filter((candidate) => !sentKeys.has(candidate.itemKey)).slice(0, MAXIMUM_ITEMS_PER_SECTION);
}

async function findClosingSavedJobs(user, applications, now) {
  const appliedJobIds = new Set(applications.map((application) => String(application.jobId)));
  const savedJobIds = (user.comeBackTo ?? []).map((saved) => String(saved.jobId))
    .filter((jobId) => ObjectId.isValid(jobId) && !appliedJobIds.has(jobId));
  if (savedJobIds.length === 0) return [];
  const jobs = await (await col('jobs')).find(
    { _id: { $in: savedJobIds.map((jobId) => new ObjectId(jobId)) }, Status: 'active', ...NOT_ADMIN_HIDDEN },
    { projection: JOB_FACTS_PROJECTION },
  ).toArray();
  return jobs
    .map((job) => ({ jobId: job._id.toString(), itemKey: job._id.toString(), closesAt: readClosesAt(job) }))
    .filter(({ closesAt }) => closesAt && closesAt > now
      && closesAt.getTime() - now.getTime() <= CLOSING_SOON_MILLISECONDS)
    .sort((left, right) => left.closesAt - right.closesAt);
}

function findDueFollowUps(applications, trackingByJobId, now) {
  return applications
    .map((application) => {
      const followUpDueAt = resolveFollowUpDueAt(application, trackingByJobId.get(String(application.jobId)));
      return {
        jobId: String(application.jobId),
        followUpDueAt,
        // The date is in the key, so a follow-up the user moves is reminded again.
        itemKey: `${application.jobId}:${followUpDueAt?.toISOString().slice(0, 10)}`,
      };
    })
    .filter(({ followUpDueAt }) => isFollowUpDue(followUpDueAt, now))
    .sort((left, right) => left.followUpDueAt - right.followUpDueAt);
}

async function processUser(user, loadTracking, now) {
  const { emailPreferences } = user;
  const applications = normaliseApplied(user.appliedJobs);
  const closingJobs = emailPreferences.hasClosingSoonReminders
    ? await withoutSentItems(user._id, EMAIL_ITEM_KINDS.CLOSING_SOON, await findClosingSavedJobs(user, applications, now))
    : [];
  const followUps = emailPreferences.hasFollowUpReminders
    ? await withoutSentItems(user._id, EMAIL_ITEM_KINDS.FOLLOW_UP,
      findDueFollowUps(applications, await loadTracking(user._id), now))
    : [];

  let isQueued = false;
  if (closingJobs.length + followUps.length > 0) {
    const toEntry = ({ jobId, itemKey }) => ({ jobId, itemKey });
    const { email, isNew } = await enqueueUserEmail({
      uniqueKey: `reminder:${user._id}:${emailPreferences.nextReminderAt.toISOString()}`,
      userId: user._id,
      kind: USER_EMAIL_KINDS.REMINDER,
      content: { closingJobs: closingJobs.map(toEntry), followUps: followUps.map(toEntry) },
    }, now);
    const items = [
      ...email.content.closingJobs.map(({ itemKey }) => ({ kind: EMAIL_ITEM_KINDS.CLOSING_SOON, itemKey })),
      ...email.content.followUps.map(({ itemKey }) => ({ kind: EMAIL_ITEM_KINDS.FOLLOW_UP, itemKey })),
    ];
    await recordEmailItems({ userId: user._id, emailId: email._id, items }, now);
    isQueued = isNew;
  }
  await advanceReminderCheck(user, calculateNextRunAt({ timezoneId: emailPreferences.timezoneId }, now));
  return isQueued;
}

const loadNoTracking = async () => new Map();

/** Process one batch of users whose reminder check is due. */
export async function sweepDueReminders({ now = new Date(), limit = 50 } = {}, { loadTracking = loadNoTracking } = {}) {
  const users = await listUsersDueForReminders(now, limit);
  let queuedCount = 0;
  let failedCount = 0;
  for (const user of users) {
    try {
      if (await processUser(user, loadTracking, now)) queuedCount += 1;
    } catch (error) {
      failedCount += 1;
      console.warn(`[reminders] user ${user._id} stays due: ${error.message}`);
    }
  }
  return { userCount: users.length, queuedCount, failedCount };
}
