// FILE: tests/tasks/scraper-source-isolation.test.js
// One broken source must not cost the sources after it their scrape.
import '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { col } from '../../src/Db/connection.js';
import { fetchAllSites } from '../../src/tasks/runScraper.js';

before(async () => { await dropCollections('jobs', 'scrape_runs'); });
after(async () => { await closeTestDb(); });

const healthySite = {
  siteName: 'Healthy Jobs',
  limit: 1,
  ignoreLengthCheck: true,
  getTotal: () => 1,
  fetchPage: async () => ({ jobs: [{ id: 1 }], readError: null }),
  getJobs: (page) => page.jobs,
  extractJobID: (job) => `healthy_${job.id}`,
  extractJobTitle: () => 'Backend Engineer',
  extractCompany: () => 'Acme',
  extractLocation: () => 'Pune, India',
  extractDescription: () => 'Build the payments services.',
  extractURL: () => 'https://jobs.example.com/1',
};

test('a source that throws is recorded and the next source still runs', async () => {
  // A malformed existing-ID entry makes scrapeSite reject outright.
  const existingIDsMap = { get: (siteName) => { if (siteName === 'Broken Jobs') throw new Error('boom'); return new Set(); } };
  const { totalNewJobCount } = await fetchAllSites(existingIDsMap, 'run-1', [
    { ...healthySite, siteName: 'Broken Jobs' }, healthySite,
  ]);

  assert.equal(totalNewJobCount, 1);
  const runs = await (await col('scrape_runs')).find({ runId: 'run-1' }).sort({ siteName: 1 }).toArray();
  assert.deepEqual(runs.map((run) => [run.siteName, run.scrapedSuccessfully, run.errorMessage]), [
    ['Broken Jobs', false, 'boom'],
    ['Healthy Jobs', true, null],
  ]);
});
