// FILE: tests/core/board-request-helpers.test.js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { requestBoard, assertJobList } from '../../src/core/board-request-helpers.js';

const BOARD_URL = 'https://boards.example.com/acme';
let fakeJobBoards;
before(async () => { fakeJobBoards = await startFakeJobBoards(); });
after(async () => { await fakeJobBoards.stop(); });

test('returns parsed JSON, or the raw text when asked', async () => {
  fakeJobBoards.setResponder(() => ({ json: { jobs: [1] } }));
  assert.deepEqual(await requestBoard(BOARD_URL), { jobs: [1] });
  fakeJobBoards.setResponder(() => ({ text: '<jobs/>' }));
  assert.equal(await requestBoard(BOARD_URL, { isText: true }), '<jobs/>');
});

test('a board that no longer exists is null', async () => {
  for (const status of [404, 410]) {
    fakeJobBoards.setResponder(() => ({ status }));
    assert.equal(await requestBoard(BOARD_URL), null);
  }
});

test('rate limits, server errors and broken JSON all throw', async () => {
  for (const status of [403, 429, 500, 503]) {
    fakeJobBoards.setResponder(() => ({ status }));
    await assert.rejects(() => requestBoard(BOARD_URL), new RegExp(`HTTP ${status}`));
  }
  fakeJobBoards.setResponder(() => ({ text: '<html>blocked</html>' }));
  await assert.rejects(() => requestBoard(BOARD_URL), /not valid JSON/);
});

test('the deadline also covers a body that stalls after the headers', async () => {
  fakeJobBoards.setResponder(() => ({ isStalled: true }));
  await assert.rejects(() => requestBoard(BOARD_URL, { timeoutMilliseconds: 150 }), /timed out/);
});

test('assertJobList rejects a response of the wrong shape', () => {
  assert.deepEqual(assertJobList([], 'jobs'), []);
  assert.throws(() => assertJobList(undefined, 'jobs'), /no "jobs" list/);
});
