// FILE: tests/core/smartrecruiters-paging.test.js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { smartRecruitersConfig } from '../../src/CompanyConfig/smartRecruitersConfig.js';

const fixture = JOB_BOARD_FIXTURES['SmartRecruiters Jobs'];
const FULL_PAGE = Array.from({ length: 100 }, (_, index) => index + 1);
let fakeJobBoards;
before(async () => { fixture.useOneCompany(); fakeJobBoards = await startFakeJobBoards(); });
after(async () => { await fakeJobBoards.stop(); });

const respondWithSecondPage = (secondPage) => fakeJobBoards.setResponder((boardRequest) => (
  boardRequest.path.includes('offset=100') ? secondPage : fixture.respond(FULL_PAGE, boardRequest)));

test('listing a company reads every page and requests no job details', async () => {
  respondWithSecondPage(fixture.respond([101], { path: '' }));
  const page = await smartRecruitersConfig.fetchPage(0);
  assert.equal(page.jobs.length, 101);
  assert.equal(page.readError, null);
  assert.equal(fakeJobBoards.requests.length, 2);
  assert.ok(fakeJobBoards.requests.every(({ path }) => /country=in&language=en/.test(path)));
});

test('a failure on a later page keeps the jobs already listed and reports it', async () => {
  respondWithSecondPage({ status: 429 });
  const page = await smartRecruitersConfig.fetchPage(0);
  assert.equal(page.jobs.length, 100);
  assert.equal(page.readError, 'HTTP 429');
});

test('a second read sees jobs posted since the first', async () => {
  fakeJobBoards.setResponder((boardRequest) => fixture.respond([1], boardRequest));
  assert.equal((await smartRecruitersConfig.fetchPage(0)).jobs.length, 1);
  fakeJobBoards.setResponder((boardRequest) => fixture.respond([1, 2], boardRequest));
  assert.equal((await smartRecruitersConfig.fetchPage(0)).jobs.length, 2);
});

test('details fill in the description and the apply link', async () => {
  fakeJobBoards.setResponder((boardRequest) => fixture.respond([7], boardRequest));
  const details = await smartRecruitersConfig.getDetails({ id: '7', _companyId: 'Acme' });
  assert.match(details.Description, /payments services/);
  assert.equal(details.ApplicationURL, 'https://jobs.smartrecruiters.com/Acme/7-backend-engineer');
});
