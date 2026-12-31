// FILE: src/models/seeker/ai-task-model.js
// seeker_ai_tasks: the queue AND the cache for a seeker's AI requests. A task is
// unique per user and question, so asking again returns the stored answer instead of
// spending quota. Rows delete themselves after 30 days.
//
// `input` holds the resume and job text the prompt needs. It is removed as soon as the
// task finishes, so resume text is not kept a second time.

import { col } from '../../Db/connection.js';
import { toOid } from './seeker-user-shared-helpers.js';

const tasksCol = () => col('seeker_ai_tasks');
const RETENTION_SECONDS = 30 * 24 * 60 * 60;
const DUPLICATE_KEY_ERROR = 11000;
const STUCK_AFTER_MILLISECONDS = 5 * 60_000;

export const AI_TASK_STATUSES = Object.freeze({
  QUEUED: 'queued', PROCESSING: 'processing', DONE: 'done', FAILED: 'failed',
});

/** Idempotent index setup. Called on boot. */
export async function ensureAiTaskIndexes() {
  const collection = await tasksCol();
  await collection.createIndex({ userId: 1, cacheKey: 1 }, { name: 'seeker_ai_tasks_userId_cacheKey', unique: true });
  await collection.createIndex({ status: 1, runAfter: 1 }, { name: 'seeker_ai_tasks_status_runAfter' });
  await collection.createIndex({ createdAt: 1 }, { name: 'seeker_ai_tasks_ttl', expireAfterSeconds: RETENTION_SECONDS });
}

export async function findAiTaskByCacheKey(userId, cacheKey) {
  return (await tasksCol()).findOne({ userId: toOid(userId), cacheKey });
}

/** One task, only for its owner. */
export async function getAiTaskForUser(userId, taskId) {
  const userOid = toOid(userId);
  const taskOid = toOid(taskId);
  if (!userOid || !taskOid) return null;
  return (await tasksCol()).findOne({ _id: taskOid, userId: userOid });
}

/** Queue a new task, or a failed one again. Null when another request just queued it. */
export async function queueAiTask({ userId, cacheKey, kind, jobId, input }, now = new Date()) {
  try {
    return await (await tasksCol()).findOneAndUpdate(
      { userId: toOid(userId), cacheKey, status: AI_TASK_STATUSES.FAILED },
      {
        $set: {
          kind, jobId, input, status: AI_TASK_STATUSES.QUEUED, attemptCount: 0, result: null, errorCode: null,
          runAfter: now, startedAt: null, completedAt: null, createdAt: now, updatedAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
  } catch (error) {
    if (error?.code === DUPLICATE_KEY_ERROR) return null;
    throw error;
  }
}

/** Take the oldest task that is ready to run. */
export async function claimNextAiTask(now = new Date()) {
  return (await tasksCol()).findOneAndUpdate(
    { status: AI_TASK_STATUSES.QUEUED, runAfter: { $lte: now } },
    { $set: { status: AI_TASK_STATUSES.PROCESSING, startedAt: now, updatedAt: now }, $inc: { attemptCount: 1 } },
    { sort: { runAfter: 1 }, returnDocument: 'after' },
  );
}

/** Close a task and drop its input. */
export async function finishAiTask(taskId, { status, result = null, errorCode = null }, now = new Date()) {
  await (await tasksCol()).updateOne(
    { _id: taskId, status: AI_TASK_STATUSES.PROCESSING },
    { $set: { status, result, errorCode, completedAt: now, updatedAt: now }, $unset: { input: '' } },
  );
}

export async function requeueAiTask(taskId, { runAfter, errorCode }, now = new Date()) {
  await (await tasksCol()).updateOne(
    { _id: taskId, status: AI_TASK_STATUSES.PROCESSING },
    { $set: { status: AI_TASK_STATUSES.QUEUED, runAfter, errorCode, startedAt: null, updatedAt: now } },
  );
}

/** Tasks a stopped server left behind go back in the queue. */
export async function resetStuckAiTasks(now = new Date()) {
  await (await tasksCol()).updateMany(
    {
      status: AI_TASK_STATUSES.PROCESSING,
      startedAt: { $lt: new Date(now.getTime() - STUCK_AFTER_MILLISECONDS) },
    },
    { $set: { status: AI_TASK_STATUSES.QUEUED, runAfter: now, startedAt: null, updatedAt: now } },
  );
}
