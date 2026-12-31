// FILE: tests/tasks/scraper-recent-jobs-only.test.js
// Workable lists only its recent jobs. Leaving one out says it is old, not closed.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { col } from '../../src/Db/connection.js';
import { workableConfig } from '../../src/CompanyConfig/workableConfig.js';
import { fetchAllSites } from '../../src/tasks/runScraper.js';

const SITE = 'Workable Jobs';
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000);
let fakeJobBoards;
before(async () => { fakeJobBoards = await startFakeJobBoards(); });
beforeEach(() => dropCollections('jobs', 'scrape_runs', 'refused_boards'));
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });

test('an unlisted job stays open until nothing has confirmed it for a week', async () => {
  const jobs = await col('jobs');
  const savedJob = (JobID, fields) => ({ JobID, sourceSite: SITE, Status: 'active', ...fields });
  await jobs.insertMany([
    savedJob('workable_yesterday', { lastSeenAt: daysAgo(1) }),
    savedJob('workable_validated', { lastSeenAt: daysAgo(20), livenessCheckedAt: daysAgo(1) }),
    savedJob('workable_forgotten', { lastSeenAt: daysAgo(20) }),
  ]);
  fakeJobBoards.setResponder(() => JOB_BOARD_FIXTURES[SITE].respond([1]));
  await fetchAllSites(new Map(), 'run', [workableConfig]);

  const open = await jobs.distinct('JobID', { Status: 'active' });
  assert.deepEqual(open.sort(), ['workable_job-1', 'workable_validated', 'workable_yesterday']);
});
