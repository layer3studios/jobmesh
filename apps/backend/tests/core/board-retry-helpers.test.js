// FILE: tests/core/board-retry-helpers.test.js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { parseRetryAfter, isRefusalReason } from '../../src/core/board-request-helpers.js';
import { calculateRetryWait, requestBoardWithRetry } from '../../src/core/board-retry-helpers.js';

const BOARD_URL = 'https://boards.example.com/acme';
let fakeJobBoards;
before(async () => { fakeJobBoards = await startFakeJobBoards(); });
after(async () => { await fakeJobBoards.stop(); });

/** Answer with these responses in turn, and record the waits instead of waiting. */
async function requestWithResponses(responses) {
  const queue = [...responses];
  fakeJobBoards.setResponder(() => queue.shift());
  const waits = [];
  const options = { wait: async (milliseconds) => { waits.push(milliseconds); }, random: () => 0 };
  const board = await requestBoardWithRetry(BOARD_URL, {}, options).catch((error) => error);
  return { board, waits };
}

test('Retry-After is read as seconds or as a date', () => {
  assert.equal(parseRetryAfter('30'), 30_000);
  assert.equal(parseRetryAfter('Wed, 30 Dec 2026 10:01:00 GMT', Date.parse('2026-12-30T10:00:00Z')), 60_000);
  assert.equal(parseRetryAfter('Wed, 30 Dec 2026 09:00:00 GMT', Date.parse('2026-12-30T10:00:00Z')), 0);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter('soon'), null);
});

test('only "too many requests" and "overloaded" count as a refusal', () => {
  assert.deepEqual(['HTTP 429', 'HTTP 503', 'HTTP 500', 'request timed out', null].map(isRefusalReason), [true, true, false, false, false]);
});

test('waits grow, jitter only adds, and the board\'s own wait is respected', () => {
  assert.deepEqual([1, 2, 3].map((attempt) => calculateRetryWait(attempt, null, () => 0)), [2_000, 4_000, 8_000]);
  assert.equal(calculateRetryWait(1, null, () => 1), 2_500);
  assert.equal(calculateRetryWait(1, 20_000, () => 0), 20_000);
  assert.equal(calculateRetryWait(1, 600_000), null, 'ten minutes is a refusal, not a pause');
});

test('a board that answers after two refusals is read', async () => {
  const { board, waits } = await requestWithResponses([
    { status: 429, headers: { 'Retry-After': '7' } }, { status: 429 }, { json: { total: 1 } },
  ]);
  assert.deepEqual(board, { total: 1 });
  assert.deepEqual(waits, [7_000, 4_000]);
});

test('a board that keeps refusing throws after four attempts', async () => {
  const { board, waits } = await requestWithResponses(Array(5).fill({ status: 429 }));
  assert.equal(board.message, 'HTTP 429');
  assert.equal(waits.length, 3);
  assert.equal(fakeJobBoards.requests.length, 4);
});

test('other errors are not repeated', async () => {
  const { board, waits } = await requestWithResponses([{ status: 500 }, { json: {} }]);
  assert.equal(board.message, 'HTTP 500');
  assert.deepEqual(waits, []);
});
