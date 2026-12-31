// FILE: src/services/seeker/user-email/user-email-sender-service.js
// Sends queued alert and reminder emails, one at a time.
//
// WHAT IS RETRIED: only a clear refusal by the provider (an error answer, a rate
// limit). When the provider never answered, the email may be on its way, so it is
// closed as "unknown" and never sent again.

import { findOpenErasureRequest } from '../../../models/dpdp/rights-request-model.js';
import { ALERT_EMAIL_FROM_ADDRESS, USER_EMAIL_DAILY_CAP } from '../../../env-email.js';
import {
  claimNextUserEmail, finishUserEmail, requeueUserEmail, USER_EMAIL_STATUSES,
} from '../../../models/seeker/user-email-model.js';
import { releaseEmailItems } from '../../../models/seeker/user-email-item-model.js';
import { reserveDailySend, releaseDailySend } from '../../../models/seeker/user-email-quota-model.js';
import { EMAIL_ERROR_CODES } from '../../email/email-constants.js';
import { sendTransactionalEmail } from '../../email/send-email-service.js';
import { buildUnsubscribeHeaders } from '../../email/unsubscribe-token-helpers.js';
import { buildUserEmailContent } from './user-email-content-service.js';
import { stopEmailsForUndeliverableUser } from './unsubscribe-service.js';

const MAXIMUM_ATTEMPTS = 3;
const RETRY_DELAYS_MILLISECONDS = [5 * 60_000, 30 * 60_000]; // indexed by attemptCount - 1
const RATE_LIMIT_DELAY_MILLISECONDS = 5 * 60_000;

/** Email is switched off as a whole: no point claiming the next one. */
const PROVIDER_OFF_CODES = new Set([EMAIL_ERROR_CODES.EMAIL_DISABLED, EMAIL_ERROR_CODES.EMAIL_NOT_CONFIGURED]);

function startOfNextUtcDay(now) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** Nothing is switched off, and its jobs may be sent later: the person may still cancel. */
async function skipForErasure(email, now) {
  await finishUserEmail(email._id, USER_EMAIL_STATUSES.SKIPPED, { errorCode: EMAIL_ERROR_CODES.ERASURE_PENDING }, now);
  await releaseEmailItems(email._id);
}

/** Act on a send that did not succeed. Returns true when the sweep should stop. */
async function handleFailure(email, code, now) {
  if (code === EMAIL_ERROR_CODES.DELIVERY_UNKNOWN) {
    await finishUserEmail(email._id, USER_EMAIL_STATUSES.UNKNOWN, { errorCode: code }, now);
    return false;
  }
  // Every other code means nothing was sent, so today's allowance gets it back.
  await releaseDailySend(now);

  if (PROVIDER_OFF_CODES.has(code)) {
    await requeueUserEmail(email._id, { sendAfter: now, errorCode: code, shouldCountAttempt: false }, now);
    return true;
  }
  if (code === EMAIL_ERROR_CODES.ERASURE_PENDING) {
    await skipForErasure(email, now);
    return false;
  }
  if (code === EMAIL_ERROR_CODES.RECIPIENT_SUPPRESSED || code === EMAIL_ERROR_CODES.INVALID_RECIPIENT) {
    await finishUserEmail(email._id, USER_EMAIL_STATUSES.SKIPPED, { errorCode: code }, now);
    await stopEmailsForUndeliverableUser(email.userId);
    return false;
  }
  if (email.attemptCount >= MAXIMUM_ATTEMPTS) {
    await finishUserEmail(email._id, USER_EMAIL_STATUSES.FAILED, { errorCode: code }, now);
    await releaseEmailItems(email._id); // never sent, so a later email may carry them
    return false;
  }
  const isRateLimited = code === EMAIL_ERROR_CODES.RATE_LIMITED;
  const delay = isRateLimited ? RATE_LIMIT_DELAY_MILLISECONDS : RETRY_DELAYS_MILLISECONDS[email.attemptCount - 1];
  await requeueUserEmail(email._id, { sendAfter: new Date(now.getTime() + delay), errorCode: code }, now);
  return isRateLimited;
}

/** Send one claimed email. Returns { isSent, shouldStop }. */
async function sendClaimedEmail(email, { sendEmail, dailyCap, now }) {
  // Checked at the last moment, so an email queued before the request is stopped too.
  if (await findOpenErasureRequest(email.userId)) {
    await skipForErasure(email, now);
    return { isSent: false, shouldStop: false };
  }
  const content = await buildUserEmailContent(email);
  if (!content) {
    await finishUserEmail(email._id, USER_EMAIL_STATUSES.SKIPPED, { errorCode: 'NOTHING_TO_SEND' }, now);
    return { isSent: false, shouldStop: false };
  }
  if (!(await reserveDailySend(dailyCap, now))) {
    await requeueUserEmail(email._id, {
      sendAfter: startOfNextUtcDay(now), errorCode: 'DAILY_CAP_REACHED', shouldCountAttempt: false,
    }, now);
    return { isSent: false, shouldStop: true };
  }

  const { unsubscribeUrl, ...message } = content;
  const { sent, code, emailId } = await sendEmail({
    ...message,
    fromAddress: ALERT_EMAIL_FROM_ADDRESS,
    headers: buildUnsubscribeHeaders(unsubscribeUrl),
    idempotencyKey: `user-email-${email._id}`,
  });
  if (!sent) return { isSent: false, shouldStop: await handleFailure(email, code, now) };
  await finishUserEmail(email._id, USER_EMAIL_STATUSES.SENT, { providerEmailId: emailId }, now);
  return { isSent: true, shouldStop: false };
}

/** Send up to `limit` queued emails. sendEmail is injectable: tests never send. */
export async function sendQueuedUserEmails({ limit = 100, now = new Date() } = {}, {
  sendEmail = sendTransactionalEmail, dailyCap = USER_EMAIL_DAILY_CAP,
} = {}) {
  let sentCount = 0;
  for (let handledCount = 0; handledCount < limit; handledCount += 1) {
    const email = await claimNextUserEmail(now);
    if (!email) break;
    let outcome;
    try {
      outcome = await sendClaimedEmail(email, { sendEmail, dailyCap, now });
    } catch (error) {
      // A database failure around the send. The row stays "sending" and is closed as
      // unknown later, because we cannot tell from here whether the email went out.
      console.warn(`[user-email] ${email._id} stopped mid-send: ${error.message}`);
      break;
    }
    if (outcome.isSent) sentCount += 1;
    if (outcome.shouldStop) break;
  }
  return { sentCount };
}
