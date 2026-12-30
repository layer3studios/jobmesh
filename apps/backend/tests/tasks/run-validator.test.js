// FILE: tests/tasks/run-validator.test.js
// The validator's effect on jobs, and the page links it sends to search engines.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';

// Read when env.js loads, so src modules are imported after these lines.
process.env.PUBLIC_PROFILE_BASE_URL = 'https://jobmesh.test';
process.env.INDEXNOW_KEY = 'test-key-12345678';
const { col } = await import('../../src/Db/connection.js');
const { runValidator } = await import('../../src/tasks/runValidator.js');

const originalFetch = globalThis.fetch;
let submittedUrls;
let onLivenessCheck;

before(() => {
  // Greenhouse job 404 is gone; any other job is live. Nothing reaches the network.
  globalThis.fetch = async (url, options) => {
    if (String(url).includes('indexnow')) {
      submittedUrls.push(...JSON.parse(options.body).urlList);
      return new Response('', { status: 200 });
    }
    await onLivenessCheck(String(url));
    return new Response('{}', { status: String(url).endsWith('/404') ? 404 : 200 });
  };
});
beforeEach(async () => {
  submittedUrls = [];
  onLivenessCheck = async () => {};
  await dropCollections('jobs', 'validator_runs');
});
after(async () => { globalThis.fetch = originalFetch; await closeTestDb(); });

async function insertJob(number, extra = {}) {
  const { insertedId } = await (await col('jobs')).insertOne({
    JobID: `greenhouse_acme_${number}`, sourceSite: 'Greenhouse Jobs', Status: 'active',
    ApplicationURL: `https://boards.greenhouse.io/acme/jobs/${number}`, ...extra,
  });
  return insertedId;
}
const findJob = async (_id) => (await col('jobs')).findOne({ _id });
const recentlyExpired = { Status: 'expired', expiredReason: 'not seen in crawl', expiredAt: new Date() };

test('a job its source no longer has is expired, and a live one is confirmed', async () => {
  const deadId = await insertJob(404);
  const liveId = await insertJob(1);
  const summary = await runValidator({ source: 'cli' });
  assert.deepEqual([summary.dead, summary.live, summary.expired], [1, 1, 1]);
  assert.equal((await findJob(deadId)).Status, 'expired');
  assert.ok((await findJob(liveId)).livenessCheckedAt);
});

test('a job a crawl closed by mistake is re-opened', async () => {
  const wronglyExpiredId = await insertJob(1, recentlyExpired);
  const summary = await runValidator({ source: 'cli' });
  assert.equal(summary.resurrected, 1);
  assert.equal((await findJob(wronglyExpiredId)).Status, 'active');
});

test('changed jobs are submitted by the _id their page uses, and unchanged ones are not', async () => {
  const deadId = await insertJob(404);
  await insertJob(1);
  const reopenedId = await insertJob(2, recentlyExpired);
  await runValidator({ source: 'cli' });
  assert.deepEqual(submittedUrls.sort(), [
    `https://jobmesh.test/jobs/${deadId}`, `https://jobmesh.test/jobs/${reopenedId}`,
  ].sort());
});

test('a job somebody else closed during the sweep is not submitted', async () => {
  const deadId = await insertJob(404);
  const { insertedId: closedMeanwhileId } = await (await col('jobs')).insertOne({
    JobID: 'greenhouse_other_404', sourceSite: 'Greenhouse Jobs', Status: 'active',
    ApplicationURL: 'https://boards.greenhouse.io/other/jobs/404',
  });
  onLivenessCheck = async (url) => {
    if (url.includes('/other/')) await (await col('jobs')).updateOne({ _id: closedMeanwhileId }, { $set: { Status: 'removed' } });
  };
  await runValidator({ source: 'cli' });
  assert.deepEqual(submittedUrls, [`https://jobmesh.test/jobs/${deadId}`]);
});
