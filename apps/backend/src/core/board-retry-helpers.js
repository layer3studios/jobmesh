// FILE: src/core/board-retry-helpers.js
// Asking again when a board says "too many requests".
//
// The wait is whatever the board asks for in Retry-After, or a growing wait of our
// own when that is longer. Jitter is added so requests refused together do not all
// come back together. A board that asks for more than MAXIMUM_WAIT is not worth
// holding the whole scrape for: it counts as refused, and is read first next time.

import { requestBoard, isRefusalStatus } from './board-request-helpers.js';
import { sleep } from '../utils.js';

const MAXIMUM_ATTEMPTS = 4;
const FIRST_WAIT_MILLISECONDS = 2_000;
const MAXIMUM_WAIT_MILLISECONDS = 60_000;
const JITTER_RATIO = 0.25;

/** Milliseconds to wait after refusal number `attempt` (1 = the first), or null to stop trying. */
export function calculateRetryWait(attempt, retryAfterMilliseconds, random = Math.random) {
  if (retryAfterMilliseconds > MAXIMUM_WAIT_MILLISECONDS) return null;
  const growingWait = FIRST_WAIT_MILLISECONDS * 2 ** (attempt - 1);
  const wait = Math.max(growingWait, retryAfterMilliseconds ?? 0);
  return Math.round(wait * (1 + random() * JITTER_RATIO)); // never earlier than the board asked
}

/** requestBoard, repeated while the board refuses. Throws the last refusal. */
export async function requestBoardWithRetry(url, options = {}, { wait = sleep, random = Math.random } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await requestBoard(url, options);
    } catch (error) {
      if (!isRefusalStatus(error.status) || attempt >= MAXIMUM_ATTEMPTS) throw error;
      const waitMilliseconds = calculateRetryWait(attempt, error.retryAfterMilliseconds, random);
      if (waitMilliseconds === null) throw error;
      await wait(waitMilliseconds);
    }
  }
}
