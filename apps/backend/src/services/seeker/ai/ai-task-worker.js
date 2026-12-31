// FILE: src/services/seeker/ai/ai-task-worker.js
// Runs queued AI tasks one at a time, away from the request that asked for them.
// A failed call is tried three times; then the user's daily use is given back.

import { NODE_ENV } from '../../../env.js';
import {
  AI_TASK_STATUSES, claimNextAiTask, finishAiTask, requeueAiTask, resetStuckAiTasks,
} from '../../../models/seeker/ai-task-model.js';
import { releaseDailyUse, USAGE_NAMES } from '../../../models/seeker/daily-usage-model.js';
import { AI_TASK_HANDLERS } from './ai-task-handlers.js';
import { getAvailableAiClient } from './ai-task-service.js';
import { parseAiJson } from './ai-text-helpers.js';

const POLL_INTERVAL_MILLISECONDS = 2000;
const MAXIMUM_ATTEMPTS = 3;
const RETRY_DELAYS_MILLISECONDS = [15_000, 60_000]; // indexed by attemptCount - 1

let timer = null;
let isRunning = false;

async function runTask(task, client) {
  const handler = AI_TASK_HANDLERS[task.kind];
  if (!handler) throw new Error(`No handler for ${task.kind}`);
  const promptData = handler.buildPromptData(task.input);
  // The AI client remembers answers by exact text. A new attempt must look different,
  // or it would get the same unusable answer back.
  const message = JSON.stringify(task.attemptCount > 1 ? { ...promptData, attempt: task.attemptCount } : promptData);
  const answer = parseAiJson(await client.generateContent(handler.systemPrompt, message));
  return handler.readResult(answer, task.input);
}

/** Run the next task, if any. Returns true when one was handled. */
export async function runNextAiTask({ now = new Date() } = {}, { getClient = getAvailableAiClient } = {}) {
  const client = getClient();
  if (!client) return false; // tasks wait until AI is back
  const task = await claimNextAiTask(now);
  if (!task) return false;
  try {
    const result = await runTask(task, client);
    await finishAiTask(task._id, { status: AI_TASK_STATUSES.DONE, result }, now);
  } catch (error) {
    // The message can quote the prompt, so only the task and its kind are logged.
    console.warn(`[seeker-ai] ${task.kind} ${task._id} attempt ${task.attemptCount} failed (${error.name})`);
    if (task.attemptCount >= MAXIMUM_ATTEMPTS) {
      await finishAiTask(task._id, { status: AI_TASK_STATUSES.FAILED, errorCode: 'AI_FAILED' }, now);
      await releaseDailyUse(task.userId, USAGE_NAMES.AI_TASKS, task.createdAt);
    } else {
      const runAfter = new Date(now.getTime() + RETRY_DELAYS_MILLISECONDS[task.attemptCount - 1]);
      await requeueAiTask(task._id, { runAfter, errorCode: 'AI_FAILED' }, now);
    }
  }
  return true;
}

async function poll() {
  if (isRunning) return;
  isRunning = true;
  try {
    await runNextAiTask();
  } catch (error) {
    console.warn(`[seeker-ai] worker error: ${error.message}`);
  } finally {
    isRunning = false;
  }
}

/** Start the loop. Does nothing under test. */
export async function startAiTaskWorker() {
  if (NODE_ENV === 'test' || timer) return;
  await resetStuckAiTasks();
  timer = setInterval(() => { void poll(); }, POLL_INTERVAL_MILLISECONDS);
  timer.unref?.();
}

export function stopAiTaskWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}
