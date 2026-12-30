// FILE: src/models/seeker/user-email-model.js
// user_emails: the queue of alert and reminder emails.
//
// NOBODY GETS THE SAME EMAIL TWICE, and three things make that true:
//   1. uniqueKey names the email ("this alert, this run"), so queueing it again after
//      a crash inserts nothing.
//   2. A queued row is claimed atomically before sending, so two workers cannot both
//      hold it.
//   3. A row left in "sending" by a crash becomes "unknown" and is NOT sent again:
//      it may have gone out, and one missed digest is better than a duplicate.
// Rows hold ids only. The address and the jobs are read when the email is sent.

import { col } from '../../Db/connection.js';

const emailsCol = () => col('user_emails');

export const USER_EMAIL_KINDS = Object.freeze({ JOB_ALERT: 'job-alert', REMINDER: 'reminder' });
export const USER_EMAIL_STATUSES = Object.freeze({
  QUEUED: 'queued', SENDING: 'sending', SENT: 'sent', FAILED: 'failed', UNKNOWN: 'unknown', SKIPPED: 'skipped',
});

const RETENTION_SECONDS = 60 * 24 * 60 * 60;
const STUCK_AFTER_MILLISECONDS = 10 * 60 * 1000;
const DUPLICATE_KEY_ERROR = 11000;

/** Idempotent index setup. Called on boot. */
export async function ensureUserEmailIndexes() {
  const collection = await emailsCol();
  await collection.createIndex({ uniqueKey: 1 }, { unique: true, name: 'user_emails_uniqueKey' });
  await collection.createIndex({ status: 1, sendAfter: 1 }, { name: 'user_emails_status_sendAfter' });
  await collection.createIndex({ userId: 1, createdAt: -1 }, { name: 'user_emails_userId_createdAt' });
  await collection.createIndex({ createdAt: 1 }, { name: 'user_emails_ttl', expireAfterSeconds: RETENTION_SECONDS });
}

/** Queue one email. Returns the row, whether this call added it or an earlier one did. */
export async function enqueueUserEmail({ uniqueKey, userId, kind, alertId = null, content }, now = new Date()) {
  const collection = await emailsCol();
  const document = {
    uniqueKey, userId, kind, alertId, content,
    status: USER_EMAIL_STATUSES.QUEUED, attemptCount: 0, lastErrorCode: null, providerEmailId: null,
    sendAfter: now, claimedAt: null, sentAt: null, createdAt: now, updatedAt: now,
  };
  try {
    const { insertedId } = await collection.insertOne(document);
    return { email: { ...document, _id: insertedId }, isNew: true };
  } catch (error) {
    if (error?.code !== DUPLICATE_KEY_ERROR) throw error;
    return { email: await collection.findOne({ uniqueKey }), isNew: false };
  }
}

export async function claimNextUserEmail(now = new Date()) {
  return (await emailsCol()).findOneAndUpdate(
    { status: USER_EMAIL_STATUSES.QUEUED, sendAfter: { $lte: now } },
    { $set: { status: USER_EMAIL_STATUSES.SENDING, claimedAt: now, updatedAt: now }, $inc: { attemptCount: 1 } },
    { sort: { sendAfter: 1, _id: 1 }, returnDocument: 'after' },
  );
}

/** Close a claimed email with its final status. */
export async function finishUserEmail(emailId, status, { errorCode = null, providerEmailId = null } = {}, now = new Date()) {
  await (await emailsCol()).updateOne(
    { _id: emailId },
    {
      $set: {
        status, lastErrorCode: errorCode, providerEmailId, updatedAt: now,
        ...(status === USER_EMAIL_STATUSES.SENT ? { sentAt: now } : {}),
      },
    },
  );
}

/** Put a claimed email back. shouldCountAttempt is false when it was never tried. */
export async function requeueUserEmail(emailId, { sendAfter, errorCode = null, shouldCountAttempt = true }, now = new Date()) {
  await (await emailsCol()).updateOne(
    { _id: emailId },
    {
      $set: { status: USER_EMAIL_STATUSES.QUEUED, sendAfter, claimedAt: null, lastErrorCode: errorCode, updatedAt: now },
      ...(shouldCountAttempt ? {} : { $inc: { attemptCount: -1 } }),
    },
  );
}

/** A crash mid-send leaves the outcome unknown. Say so rather than risk a duplicate. */
export async function markStuckUserEmails(now = new Date()) {
  const { modifiedCount } = await (await emailsCol()).updateMany(
    { status: USER_EMAIL_STATUSES.SENDING, claimedAt: { $lt: new Date(now.getTime() - STUCK_AFTER_MILLISECONDS) } },
    { $set: { status: USER_EMAIL_STATUSES.UNKNOWN, lastErrorCode: 'WORKER_STOPPED', updatedAt: now } },
  );
  return modifiedCount;
}

export async function countQueuedUserEmails() {
  return (await emailsCol()).countDocuments({ status: USER_EMAIL_STATUSES.QUEUED });
}
