// FILE: src/services/seeker/user-email/user-email-worker.js
// The background loop for job alerts and reminders. Every five minutes: queue what is
// due, then send what is queued. One sweep at a time and small batches, because it
// shares a 2 GB server with the API and the scraper.
//
// Off switches: the userEmailsEnabled feature flag (no redeploy), EMAIL_ENABLED, and
// a daily cap of 0.

import { NODE_ENV, EMAIL_ENABLED } from '../../../env.js';
import { USER_EMAIL_DAILY_CAP } from '../../../env-email.js';
import { isFeatureEnabled as defaultIsFeatureEnabled } from '../../../models/admin/feature-flags-model.js';
import { countQueuedUserEmails, markStuckUserEmails } from '../../../models/seeker/user-email-model.js';
import { countRemainingDailySends } from '../../../models/seeker/user-email-quota-model.js';
import { getTrackingByJobId } from '../../../models/seeker/application-tracker-model.js';
import { getEmailClient } from '../../email/email-client.js';
import { sweepDueAlerts } from '../alerts/alert-sweep-service.js';
import { sweepDueReminders } from './reminder-sweep-service.js';
import { sendQueuedUserEmails } from './user-email-sender-service.js';

const SWEEP_INTERVAL_MILLISECONDS = 5 * 60 * 1000;
const MAXIMUM_BATCH_SIZE = 50;
export const USER_EMAIL_FLAG_NAME = 'userEmailsEnabled';

let timer = null;
let isSweeping = false;

/** One full pass. Dependencies are injectable so tests never send a real email. */
export async function runUserEmailSweep({ now = new Date() } = {}, {
  isFeatureEnabled = defaultIsFeatureEnabled,
  isEmailConfigured = () => EMAIL_ENABLED && Boolean(getEmailClient()),
  dailyCap = USER_EMAIL_DAILY_CAP,
  loadTracking = getTrackingByJobId,
  ...senderDependencies
} = {}) {
  if (!(await isFeatureEnabled(USER_EMAIL_FLAG_NAME))) return { skipped: 'FLAG_OFF' };
  if (!isEmailConfigured()) return { skipped: 'EMAIL_NOT_CONFIGURED' };

  await markStuckUserEmails(now);
  // Never queue more than can still go out today: the rest stays due, and is matched
  // against fresh jobs when its turn comes.
  const availableCount = async () => (
    (await countRemainingDailySends(dailyCap, now)) - (await countQueuedUserEmails()));

  let alerts = null;
  let reminders = null;
  const alertLimit = Math.min(MAXIMUM_BATCH_SIZE, await availableCount());
  if (alertLimit > 0) alerts = await sweepDueAlerts({ now, limit: alertLimit });
  const reminderLimit = Math.min(MAXIMUM_BATCH_SIZE, await availableCount());
  if (reminderLimit > 0) reminders = await sweepDueReminders({ now, limit: reminderLimit }, { loadTracking });

  const { sentCount } = await sendQueuedUserEmails({ now }, { dailyCap, ...senderDependencies });
  return { alerts, reminders, sentCount };
}

async function sweepOnce() {
  if (isSweeping) return;
  isSweeping = true;
  try {
    const { sentCount } = await runUserEmailSweep();
    if (sentCount > 0) console.log(`[user-email] sent ${sentCount} email(s)`);
  } catch (error) {
    console.warn(`[user-email] sweep failed: ${error.message}`);
  } finally {
    isSweeping = false;
  }
}

/** Start the loop. Does nothing under test. */
export function startUserEmailWorker() {
  if (NODE_ENV === 'test' || timer) return;
  timer = setInterval(() => { void sweepOnce(); }, SWEEP_INTERVAL_MILLISECONDS);
  timer.unref?.();
  console.log(`[user-email] worker started, at most ${USER_EMAIL_DAILY_CAP} emails a day`);
}

export function stopUserEmailWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}
