// FILE: tests/tasks/scraper-refused-boards.test.js
// A board that answers "too many requests" is read first on the next run, and its
// jobs stay open however many days it keeps refusing.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards, useCompanies } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { col } from '../../src/Db/connection.js';
import { companyBoardTokens } from '../../src/CompanyConfig/greenhouse-boards.js';
import { greenhouseConfig } from '../../src/CompanyConfig/greenhouseConfig.js';
import { findRefusedBoards } from '../../src/models/admin/refused-board-model.js';
import { fetchAllSites } from '../../src/tasks/runScraper.js';

const SITE = 'Greenhouse Jobs';
const TEN_DAYS_AGO = new Date(Date.now() - 10 * 86_400_000);
const board = JOB_BOARD_FIXTURES[SITE];
let fakeJobBoards;
before(async () => { fakeJobBoards = await startFakeJobBoards(); });
beforeEach(async () => {
  useCompanies(companyBoardTokens, 'first', 'second', 'refusing');
  await dropCollections('jobs', 'scrape_runs', 'refused_boards');
});
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });

/** Run one scrape and return the companies in the order they were asked. */
async function scrapeWith(respondToRefusing) {
  fakeJobBoards.setResponder((request) => (
    request.path.includes('/refusing/') ? respondToRefusing : board.respond([1], request)));
  await fetchAllSites(new Map(), 'run', [greenhouseConfig]);
  return fakeJobBoards.requests.map(({ path }) => path.split('/')[3]);
}
const refusedNames = async () => (await findRefusedBoards(SITE)).map(({ name }) => name);

test('a refused board goes to the front of the next run, and leaves the list once read', async () => {
  assert.deepEqual(await scrapeWith({ status: 429 }), ['first', 'second', 'refusing']);
  assert.deepEqual(await refusedNames(), ['refusing']);

  assert.deepEqual(await scrapeWith({ status: 500 }), ['refusing', 'first', 'second']);
  assert.deepEqual(await refusedNames(), ['refusing'], 'still unread, so still first');

  assert.deepEqual(await scrapeWith(board.respond([1])), ['refusing', 'first', 'second']);
  assert.deepEqual(await refusedNames(), []);
  assert.deepEqual(await scrapeWith(board.respond([1])), ['first', 'second', 'refusing']);
});

test('a board that only timed out or broke is not a refused one', async () => {
  await scrapeWith({ status: 500 });
  assert.deepEqual(await refusedNames(), []);
});

test('jobs on a refused board are never closed, even when nobody has seen them for ten days', async () => {
  const jobs = await col('jobs');
  const oldJob = (JobID) => ({ JobID, sourceSite: SITE, Status: 'active', lastSeenAt: TEN_DAYS_AGO, updatedAt: TEN_DAYS_AGO });
  await jobs.insertMany([oldJob('greenhouse_refusing_7'), oldJob('greenhouse_first_7')]);
  await scrapeWith({ status: 429 });
  assert.equal((await jobs.findOne({ JobID: 'greenhouse_refusing_7' })).Status, 'active');
  assert.equal((await jobs.findOne({ JobID: 'greenhouse_first_7' })).Status, 'expired');
});

test('ten days of plain errors still close the job, so a dead board cannot keep jobs for ever', async () => {
  const jobs = await col('jobs');
  await jobs.insertOne({ JobID: 'greenhouse_refusing_7', sourceSite: SITE, Status: 'active', lastSeenAt: TEN_DAYS_AGO });
  await scrapeWith({ status: 500 });
  assert.equal((await jobs.findOne({ JobID: 'greenhouse_refusing_7' })).Status, 'expired');
});
