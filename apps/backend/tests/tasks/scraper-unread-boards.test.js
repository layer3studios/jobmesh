// FILE: tests/tasks/scraper-unread-boards.test.js
// A board that could not be read says nothing about its jobs. Closing them as
// "not seen in crawl" is how live listings used to disappear.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards, useCompanies } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { col } from '../../src/Db/connection.js';
import { companyBoardTokens } from '../../src/CompanyConfig/greenhouse-boards.js';
import { companySiteNames } from '../../src/CompanyConfig/lever-companies.js';
import { greenhouseConfig } from '../../src/CompanyConfig/greenhouseConfig.js';
import { leverConfig } from '../../src/CompanyConfig/leverConfig.js';
import { workableConfig } from '../../src/CompanyConfig/workableConfig.js';
import { fetchAllSites } from '../../src/tasks/runScraper.js';

let fakeJobBoards;
before(async () => {
  useCompanies(companyBoardTokens, 'read', 'unread');
  useCompanies(companySiteNames, 'read', 'unread');
  fakeJobBoards = await startFakeJobBoards();
});
beforeEach(async () => { await dropCollections('jobs', 'scrape_runs'); });
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });

const savedJob = (siteName, JobID, extra = {}) => ({
  JobID, sourceSite: siteName, Status: 'active', updatedAt: new Date(), ApplicationURL: 'https://example.com', ...extra,
});

/** Scrape one site and return each saved job's Status, plus the recorded run. */
async function scrapeOnce(siteConfig, savedJobs, respond) {
  const jobs = await col('jobs');
  await jobs.insertMany(savedJobs);
  fakeJobBoards.setResponder(respond);
  await fetchAllSites(new Map([[siteConfig.siteName, new Set(savedJobs.map((job) => job.JobID))]]), 'run', [siteConfig]);
  const statuses = Object.fromEntries((await jobs.find().toArray()).map((job) => [job.JobID, job.Status]));
  return { statuses, run: await (await col('scrape_runs')).findOne({ runId: 'run' }) };
}

const greenhouseJobs = [
  savedJob('Greenhouse Jobs', 'greenhouse_read_1'), savedJob('Greenhouse Jobs', 'greenhouse_read_2'),
  savedJob('Greenhouse Jobs', 'greenhouse_unread_3'),
];
const greenhouseBoard = JOB_BOARD_FIXTURES['Greenhouse Jobs'];

for (const [label, failure] of [
  ['a rate limit', { status: 429 }], ['a server error', { status: 503 }],
  ['a bot wall', { status: 403 }], ['an HTML page instead of JSON', { text: '<html></html>' }],
  ['JSON of another shape', { json: { error: 'maintenance' } }],
]) {
  test(`${label} on one board leaves its jobs open and closes only the other board's missing job`, async () => {
    const { statuses, run } = await scrapeOnce(greenhouseConfig, greenhouseJobs, (request) => (
      request.path.includes('/unread/') ? failure : greenhouseBoard.respond([1], request)));
    assert.deepEqual(statuses, {
      greenhouse_read_1: 'active', greenhouse_read_2: 'expired', greenhouse_unread_3: 'active',
    });
    assert.equal(run.scrapedSuccessfully, true);
    assert.deepEqual([run.boardsRead, run.boardsFailed], [1, 1]);
    assert.match(run.errorMessage, /^1 of 2 boards not fully read: unread \(/);
  });
}

test('a board that is really gone (404) does have its jobs closed', async () => {
  const { statuses } = await scrapeOnce(greenhouseConfig, greenhouseJobs, (request) => (
    request.path.includes('/unread/') ? { status: 404 } : greenhouseBoard.respond([1], request)));
  assert.equal(statuses.greenhouse_unread_3, 'expired');
});

test('when no board can be read, nothing is closed and the run is recorded as failed', async () => {
  const { statuses, run } = await scrapeOnce(greenhouseConfig, greenhouseJobs, () => ({ status: 500 }));
  assert.ok(Object.values(statuses).every((status) => status === 'active'));
  assert.equal(run.scrapedSuccessfully, false);
  assert.deepEqual([run.boardsRead, run.boardsFailed], [0, 2]);
});

test('a job that cannot be processed is not mistaken for a closed one', async () => {
  const { statuses, run } = await scrapeOnce(greenhouseConfig, greenhouseJobs, (request) => {
    if (request.path.includes('/unread/')) {
      const board = greenhouseBoard.respond([3], request);
      board.json.jobs[0].metadata = [{ name: null }]; // makes the company reader throw
      return board;
    }
    return greenhouseBoard.respond([1, 2], request);
  });
  assert.equal(statuses.greenhouse_unread_3, 'active');
  assert.match(run.errorMessage, /could not be processed/);
});

test('Lever jobs are matched to their company by link, since the JobID has none', async () => {
  const link = (company, number) => ({ ApplicationURL: `https://jobs.lever.co/${company}/job-${number}` });
  const { statuses } = await scrapeOnce(leverConfig, [
    savedJob('Lever Jobs', 'lever_job-1', link('read', 1)), savedJob('Lever Jobs', 'lever_job-2', link('read', 2)),
    savedJob('Lever Jobs', 'lever_job-3', link('unread', 3)),
  ], (request) => (request.path.includes('/unread') ? { status: 429 } : JOB_BOARD_FIXTURES['Lever Jobs'].respond([1], request)));
  assert.deepEqual(statuses, { 'lever_job-1': 'active', 'lever_job-2': 'expired', 'lever_job-3': 'active' });
});

test('a Workable search that breaks off closes nothing, because any job could be on the missing page', async () => {
  const { statuses } = await scrapeOnce(workableConfig, [
    savedJob('Workable Jobs', 'workable_job-1'), savedJob('Workable Jobs', 'workable_job-9'),
  ], ({ path }) => {
    if (path.includes('pageToken')) return { status: 429 };
    const firstPage = JOB_BOARD_FIXTURES['Workable Jobs'].respond([1]);
    firstPage.json.nextPageToken = 'second';
    return firstPage;
  });
  assert.deepEqual(statuses, { 'workable_job-1': 'active', 'workable_job-9': 'active' });
});

test('one bad morning does not close old records, which have never had a lastSeenAt', async () => {
  const oldJobs = greenhouseJobs.map((job) => ({ ...job, updatedAt: new Date('2026-01-01') }));
  const { statuses } = await scrapeOnce(greenhouseConfig, oldJobs, () => ({ status: 503 }));
  assert.ok(Object.values(statuses).every((status) => status === 'active'));
});

test('a job closed by an earlier bad crawl re-opens when its board lists it again', async () => {
  const closedJob = savedJob('Greenhouse Jobs', 'greenhouse_read_1', { Status: 'expired', expiredReason: 'not seen in crawl' });
  const { statuses, run } = await scrapeOnce(greenhouseConfig, [closedJob], (request) => (
    request.path.includes('/unread/') ? { status: 404 } : greenhouseBoard.respond([1], request)));
  assert.equal(statuses.greenhouse_read_1, 'active');
  assert.equal(run.newJobs, 0);
});
