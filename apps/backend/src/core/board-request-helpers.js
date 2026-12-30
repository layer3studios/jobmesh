// FILE: src/core/board-request-helpers.js
// One HTTP request to a public job board, with a deadline that covers the body.
//
// Clearing the timer once the headers arrive is not enough: a board that sends
// "200 OK" and then stalls would hold the whole scrape open forever. The timer
// here is only cleared after the body has been read.

import fetch from 'node-fetch';

const DEFAULT_TIMEOUT_MILLISECONDS = 30_000;
/** The board itself is gone, which is an answer rather than a failure. */
const BOARD_GONE_STATUSES = new Set([404, 410]);

/** The board is there but will not answer now: too many requests, or overloaded. */
const REFUSAL_STATUSES = new Set([429, 503]);

const TIMEOUT_REASON = 'request timed out';

export const isRefusalStatus = (status) => REFUSAL_STATUSES.has(status);

/** The same question for a recorded reason, such as "HTTP 429". */
export const isRefusalReason = (reason) => isRefusalStatus(Number(/^HTTP (\d+)$/.exec(reason ?? '')?.[1]));

/** Retry-After is a number of seconds or a date. Null when absent or unreadable. */
export function parseRetryAfter(headerValue, now = Date.now()) {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  const milliseconds = Number.isFinite(seconds) ? seconds * 1000 : new Date(headerValue).getTime() - now;
  return Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : null;
}

function createStatusError(response) {
  const error = new Error(`HTTP ${response.status}`);
  error.status = response.status;
  error.retryAfterMilliseconds = parseRetryAfter(response.headers.get('retry-after'));
  return error;
}

function parseJson(bodyText) {
  try {
    return JSON.parse(bodyText);
  } catch {
    throw new Error('response is not valid JSON');
  }
}

/**
 * Request a board and return its parsed body.
 *
 * Returns null when the board no longer exists (404/410). Throws on anything
 * that leaves the board's contents unknown: a timeout, any other error status,
 * or a body that cannot be parsed. Callers must never read a throw as "no jobs".
 */
export async function requestBoard(url, {
  method = 'GET',
  headers = {},
  body,
  timeoutMilliseconds = DEFAULT_TIMEOUT_MILLISECONDS,
  isText = false,
  maximumBytes = 0, // 0: no limit
} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMilliseconds);
  try {
    const response = await fetch(url, { method, headers, body, signal: controller.signal, size: maximumBytes });
    const bodyText = await response.text();
    if (BOARD_GONE_STATUSES.has(response.status)) return null;
    if (!response.ok) throw createStatusError(response);
    return isText ? bodyText : parseJson(bodyText);
  } catch (error) {
    if (controller.signal.aborted) throw new Error(TIMEOUT_REASON);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** The list a board must contain, or a throw when the response has another shape. */
export function assertJobList(jobList, fieldName) {
  if (!Array.isArray(jobList)) throw new Error(`response has no "${fieldName}" list`);
  return jobList;
}
