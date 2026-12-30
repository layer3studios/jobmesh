// FILE: tests/core/scraper-daily-refresh.test.js
// The server runs for weeks and scrapes every morning in the same process, so a
// job posted on day two must be found without a restart.
import '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { SITES_CONFIG } from '../../src/config.js';
import { scrapeSite } from '../../src/core/scraperEngine.js';
import { loadAllExistingIDs } from '../../src/Db/jobs/index.js';
import { col } from '../../src/Db/connection.js';

let fakeJobBoards;
before(async () => {
  await dropCollections('jobs');
  fakeJobBoards = await startFakeJobBoards();
});
after(async () => {
  await fakeJobBoards.stop();
  await closeTestDb();
});

async function scrapeDay(siteConfig, fixture, jobNumbers) {
  fakeJobBoards.setResponder((boardRequest) => fixture.respond(jobNumbers, boardRequest));
  await scrapeSite(siteConfig, await loadAllExistingIDs());
  const savedJobs = await (await col('jobs')).find({ sourceSite: siteConfig.siteName }).toArray();
  return savedJobs.map((job) => job.JobID).sort();
}

const refreshedSites = ['Greenhouse Jobs', 'Ashby Jobs', 'Lever Jobs', 'Recruitee Jobs', 'Workday Jobs', 'Personio Jobs', 'Workable Jobs'];
for (const siteConfig of SITES_CONFIG.filter((site) => refreshedSites.includes(site.siteName))) {
  test(`${siteConfig.siteName}: a job posted on day two is saved without a restart`, async () => {
    const fixture = JOB_BOARD_FIXTURES[siteConfig.siteName];
    fixture.useOneCompany();

    assert.deepEqual(await scrapeDay(siteConfig, fixture, [1]), [fixture.jobIdFor(1)]);
    assert.deepEqual(await scrapeDay(siteConfig, fixture, [1, 2]), [fixture.jobIdFor(1), fixture.jobIdFor(2)]);
  });
}
