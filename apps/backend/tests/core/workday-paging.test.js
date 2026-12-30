// FILE: tests/core/workday-paging.test.js
// A Workday board is listed 20 jobs at a time, so it can fail halfway through.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { workdayConfig } from '../../src/CompanyConfig/workdayConfig.js';

const fixture = JOB_BOARD_FIXTURES['Workday Jobs'];
const FIRST_PAGE = Array.from({ length: 20 }, (_, index) => index + 1);
let fakeJobBoards;
before(async () => { fixture.useOneCompany(); fakeJobBoards = await startFakeJobBoards(); });
after(async () => { await fakeJobBoards.stop(); });

function respondWithSecondPage(secondPage) {
  fakeJobBoards.setResponder((boardRequest) => {
    if (JSON.parse(boardRequest.body).offset > 0) return secondPage;
    const firstPage = fixture.respond(FIRST_PAGE, boardRequest);
    firstPage.json.total = 21;
    return firstPage;
  });
}

test('every page of the board is read', async () => {
  respondWithSecondPage(fixture.respond([21], { method: 'POST' }));
  const page = await workdayConfig.fetchPage(0);
  assert.equal(page.jobs.length, 21);
  assert.equal(page.readError, null);
});

test('a failure on a later page keeps the jobs already listed and reports it', async () => {
  respondWithSecondPage({ status: 500 });
  const page = await workdayConfig.fetchPage(0);
  assert.equal(page.jobs.length, 20);
  assert.equal(page.readError, 'HTTP 500');
});
