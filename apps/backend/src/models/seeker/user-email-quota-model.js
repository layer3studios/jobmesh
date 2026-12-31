// FILE: src/models/seeker/user-email-quota-model.js
// user_email_quota: how many alert and reminder emails went out per UTC day, across
// all users. The cap protects the sender reputation and the provider bill.

import { col } from '../../Db/connection.js';

const quotaCol = () => col('user_email_quota');
const RETENTION_SECONDS = 90 * 24 * 60 * 60;
const DUPLICATE_KEY_ERROR = 11000;

const dayKey = (now) => now.toISOString().slice(0, 10);

/** Idempotent index setup. Called on boot. */
export async function ensureUserEmailQuotaIndexes() {
  await (await quotaCol()).createIndex(
    { createdAt: 1 },
    { name: 'user_email_quota_ttl', expireAfterSeconds: RETENTION_SECONDS },
  );
}

/**
 * Take one send from today's allowance. False when it is used up. The filter admits
 * only a day still under the cap; at the cap, the upsert collides with the existing
 * row, which is the "no" answer.
 */
export async function reserveDailySend(dailyCap, now = new Date()) {
  if (dailyCap <= 0) return false;
  try {
    await (await quotaCol()).updateOne(
      { _id: dayKey(now), sentCount: { $lt: dailyCap } },
      { $inc: { sentCount: 1 }, $setOnInsert: { createdAt: now } },
      { upsert: true },
    );
    return true;
  } catch (error) {
    if (error?.code === DUPLICATE_KEY_ERROR) return false;
    throw error;
  }
}

/** Give a send back when the provider definitely refused it. */
export async function releaseDailySend(now = new Date()) {
  await (await quotaCol()).updateOne({ _id: dayKey(now), sentCount: { $gt: 0 } }, { $inc: { sentCount: -1 } });
}

export async function countRemainingDailySends(dailyCap, now = new Date()) {
  const day = await (await quotaCol()).findOne({ _id: dayKey(now) });
  return Math.max(0, dailyCap - (day?.sentCount ?? 0));
}
