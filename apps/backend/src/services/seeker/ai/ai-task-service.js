// FILE: src/services/seeker/ai/ai-task-service.js
// How every seeker tool asks for AI: cached answer first, then the daily limit, then
// the queue. The caller always gets an answer at once, and shows its rule-based result
// when the status is "unavailable" or "limit_reached".

import crypto from 'node:crypto';
import { SEEKER_AI_ENABLED } from '../../../env.js';
import { SEEKER_AI_DAILY_LIMIT } from '../../../env-seeker-tools.js';
import { getSeekerAiClient } from '../../../gemma/gemma-runtime.js';
import { HttpError } from '../../../middleware/error-handler-middleware.js';
import {
  findAiTaskByCacheKey, getAiTaskForUser, queueAiTask, AI_TASK_STATUSES,
} from '../../../models/seeker/ai-task-model.js';
import {
  countRemainingUses, releaseDailyUse, reserveDailyUse, USAGE_NAMES,
} from '../../../models/seeker/daily-usage-model.js';

/** Raise when a prompt changes, so old answers are not served for the new one. */
const PROMPT_VERSION = 1;

export const AI_TASK_KINDS = Object.freeze({
  MATCH_SUGGESTIONS: 'match_suggestions',
  RESUME_REWRITES: 'resume_rewrites',
  COLD_EMAIL: 'cold_email',
  INTERVIEW_PREP: 'interview_prep',
});

const withoutTask = (status) => ({ status, taskId: null, result: null, errorCode: null });

export const getAvailableAiClient = () => (SEEKER_AI_ENABLED ? getSeekerAiClient() : null);

/** Client-safe view. "processing" reads as "queued": to the user both mean "wait". */
export function toPublicAiTask(task) {
  return {
    status: task.status === AI_TASK_STATUSES.PROCESSING ? AI_TASK_STATUSES.QUEUED : task.status,
    taskId: task._id.toString(),
    result: task.result ?? null,
    errorCode: task.status === AI_TASK_STATUSES.FAILED ? task.errorCode : null,
  };
}

const buildCacheKey = (kind, jobId, input) => crypto.createHash('sha256')
  .update(JSON.stringify([PROMPT_VERSION, kind, jobId, input])).digest('hex');

/** Returns { status, taskId, result, errorCode }. */
export async function requestAiTask({ userId, kind, jobId = null, input }, {
  isAiAvailable = () => Boolean(getAvailableAiClient()), dailyLimit = SEEKER_AI_DAILY_LIMIT, now = new Date(),
} = {}) {
  const cacheKey = buildCacheKey(kind, jobId, input);
  const existing = await findAiTaskByCacheKey(userId, cacheKey);
  if (existing && existing.status !== AI_TASK_STATUSES.FAILED) return toPublicAiTask(existing);
  if (!isAiAvailable()) return withoutTask('unavailable');
  if (!(await reserveDailyUse(userId, USAGE_NAMES.AI_TASKS, dailyLimit, now))) return withoutTask('limit_reached');

  const queued = await queueAiTask({ userId, cacheKey, kind, jobId, input }, now);
  if (queued) return toPublicAiTask(queued);
  // The same request arrived twice at once: one task, one use.
  await releaseDailyUse(userId, USAGE_NAMES.AI_TASKS, now);
  return toPublicAiTask(await findAiTaskByCacheKey(userId, cacheKey));
}

export async function readAiTask(userId, taskId) {
  const task = await getAiTaskForUser(userId, taskId);
  if (!task) throw new HttpError(404, 'AI task not found', 'AI_TASK_NOT_FOUND');
  return toPublicAiTask(task);
}

export async function readAiUsage(userId, now = new Date()) {
  return {
    isAvailable: Boolean(getAvailableAiClient()),
    dailyLimit: SEEKER_AI_DAILY_LIMIT,
    remainingToday: await countRemainingUses(userId, USAGE_NAMES.AI_TASKS, SEEKER_AI_DAILY_LIMIT, now),
  };
}
