// FILE: tests/tasks/scraper-new-job-memory.test.js
// New jobs are counted, not carried around: only their JobIDs cross into the
// parse phase, and only when that phase is going to run.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { greenhouseConfig } from '../../src/CompanyConfig/greenhouseConfig.js';
import { scrapeSite } from '../../src/core/scraperEngine.js';
import { runParsePhase } from '../../src/tasks/scraper-parse-phase.js';

const fixture = JOB_BOARD_FIXTURES['Greenhouse Jobs'];
let fakeJobBoards;
before(async () => {
  fixture.useOneCompany();
  fakeJobBoards = await startFakeJobBoards();
  fakeJobBoards.setResponder((boardRequest) => fixture.respond([1, 2], boardRequest));
});
beforeEach(async () => { await dropCollections('jobs'); });
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });

test('with the parse phase off, new jobs are only counted', async () => {
  const { newJobs, newJobCount } = await scrapeSite(greenhouseConfig, new Map());
  assert.equal(newJobCount, 2);
  assert.deepEqual(newJobs, []);
});

test('with it on, JobIDs are handed over and each job is loaded when it is parsed', async () => {
  const { newJobs } = await scrapeSite(greenhouseConfig, new Map(), { shouldCollectNewJobs: true });
  assert.deepEqual(newJobs, [{ JobID: 'greenhouse_acme_1' }, { JobID: 'greenhouse_acme_2' }]);

  const parsedJobs = [];
  const result = await runParsePhase([...newJobs, { JobID: 'deleted-since' }], {
    enabled: true,
    isFeatureEnabled: async () => true,
    getClient: () => ({}),
    extractAndStoreRequirements: async (job) => { parsedJobs.push(job); },
  });
  assert.deepEqual(parsedJobs.map((job) => job.JobID), ['greenhouse_acme_1', 'greenhouse_acme_2']);
  assert.ok(parsedJobs.every((job) => job.JobTitle && job.Company && job.Description));
  assert.deepEqual(result, { parsed: 2, skipped: 0, failed: 1 });
});
