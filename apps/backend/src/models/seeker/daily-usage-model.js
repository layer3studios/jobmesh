// FILE: src/models/seeker/daily-usage-model.js
// seeker_daily_usage: how often one user used a limited tool on one UTC day.
// One row per user and day, one counter per tool.

import { col } from '../../Db/connection.js';
import { toOid } from './seeker-user-shared-helpers.js';

const usageCol = () => col('seeker_daily_usage');
const RETENTION_SECONDS = 30 * 24 * 60 * 60;
const DUPLICATE_KEY_ERROR = 11000;

export const USAGE_NAMES = Object.freeze({ AI_TASKS: 'aiTasks', COLD_EMAILS: 'coldEmails' });

const dayKey = (now) => now.toISOString().slice(0, 10);

/** Idempotent index setup. Called on boot. The unique index is what enforces a limit. */
export async function ensureDailyUsageIndexes() {
  const collection = await usageCol();
  await collection.createIndex({ userId: 1, day: 1 }, { name: 'seeker_daily_usage_userId_day', unique: true });
  await collection.createIndex(
    { createdAt: 1 },
    { name: 'seeker_daily_usage_ttl', expireAfterSeconds: RETENTION_SECONDS },
  );
}

/**
 * Count one use. False when the limit is reached. The filter only matches a row still
 * under the limit; at the limit the upsert collides with that row, which means "no".
 */
export async function reserveDailyUse(userId, usageName, limit, now = new Date()) {
  const oid = toOid(userId);
  if (!oid || limit <= 0) return false;
  const reserve = async () => (await usageCol()).updateOne(
    { userId: oid, day: dayKey(now), [`counts.${usageName}`]: { $not: { $gte: limit } } },
    { $inc: { [`counts.${usageName}`]: 1 }, $setOnInsert: { createdAt: now } },
    { upsert: true },
  );
  try {
    await reserve();
    return true;
  } catch (error) {
    if (error?.code !== DUPLICATE_KEY_ERROR) throw error;
  }
  // Two first requests of the day can collide on the insert, so ask once more.
  try {
    await reserve();
    return true;
  } catch (error) {
    if (error?.code === DUPLICATE_KEY_ERROR) return false;
    throw error;
  }
}

/** Give a use back when the user got nothing for it. */
export async function releaseDailyUse(userId, usageName, now = new Date()) {
  await (await usageCol()).updateOne(
    { userId: toOid(userId), day: dayKey(now), [`counts.${usageName}`]: { $gt: 0 } },
    { $inc: { [`counts.${usageName}`]: -1 } },
  );
}

export async function countRemainingUses(userId, usageName, limit, now = new Date()) {
  const row = await (await usageCol()).findOne({ userId: toOid(userId), day: dayKey(now) });
  return Math.max(0, limit - (row?.counts?.[usageName] ?? 0));
}
