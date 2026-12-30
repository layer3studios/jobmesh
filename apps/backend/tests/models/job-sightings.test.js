// FILE: tests/models/job-sightings.test.js
// lastSeenAt, re-opening, and the stale clean-up that depends on them.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { col } from '../../src/Db/connection.js';
import { recordJobSightings, expireStaleJobs, saveJobs } from '../../src/Db/jobs/index.js';

const SITE = 'Greenhouse Jobs';
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000);
const ACME_UNREAD = [{ savedJobField: 'JobID', savedJobPrefix: 'greenhouse_acme_' }];

before(async () => { await dropCollections('jobs'); });
beforeEach(async () => { await dropCollections('jobs'); });
after(async () => { await closeTestDb(); });

const savedJob = (JobID, extra = {}) => ({ JobID, sourceSite: SITE, Status: 'active', updatedAt: daysAgo(60), ...extra });
const insertJobs = async (...jobs) => (await col('jobs')).insertMany(jobs);
const findJob = async (JobID) => (await col('jobs')).findOne({ JobID });
const activeJobIds = async () => (await (await col('jobs')).find({ Status: 'active' }).toArray()).map((job) => job.JobID).sort();

test('every job seen is stamped, across batches, and nothing else is', async () => {
  const jobIds = Array.from({ length: 1201 }, (_, index) => `greenhouse_acme_${index}`);
  await insertJobs(...jobIds.map((JobID) => savedJob(JobID)), savedJob('greenhouse_acme_unseen'));
  await recordJobSightings(SITE, jobIds);
  assert.equal(await (await col('jobs')).countDocuments({ lastSeenAt: { $exists: true } }), 1201);
  assert.equal((await findJob('greenhouse_acme_unseen')).lastSeenAt, undefined);
});

test('a new job starts with lastSeenAt', async () => {
  await saveJobs([{ JobID: 'greenhouse_acme_1', sourceSite: SITE, Status: 'active' }]);
  assert.ok((await findJob('greenhouse_acme_1')).lastSeenAt instanceof Date);
});

test('an expired job back on its board is re-opened, whatever expired it', async () => {
  await insertJobs(
    savedJob('greenhouse_acme_1', { Status: 'expired', expiredAt: daysAgo(2), expiredReason: 'not seen in crawl' }),
    savedJob('greenhouse_acme_2', { Status: 'expired', expiredAt: daysAgo(90), expiredReason: 'greenhouse 404' }),
  );
  assert.equal(await recordJobSightings(SITE, ['greenhouse_acme_1', 'greenhouse_acme_2']), 2);
  for (const JobID of ['greenhouse_acme_1', 'greenhouse_acme_2']) {
    const job = await findJob(JobID);
    assert.equal(job.Status, 'active');
    assert.equal('expiredAt' in job || 'expiredReason' in job, false);
  }
});

test('an admin-hidden job stays hidden and closed', async () => {
  const adminHiddenAt = daysAgo(3);
  await insertJobs(savedJob('greenhouse_acme_1', { Status: 'expired', expiredReason: 'not seen in crawl', adminHiddenAt }));
  assert.equal(await recordJobSightings(SITE, ['greenhouse_acme_1']), 0);
  const job = await findJob('greenhouse_acme_1');
  assert.equal(job.Status, 'expired');
  assert.deepEqual(job.adminHiddenAt, adminHiddenAt);
});

test('native employer postings are never touched, even with a matching JobID', async () => {
  const nativePosting = { source: 'native', status: 'closed', Status: 'expired', JobID: 'greenhouse_acme_1', updatedAt: daysAgo(60) };
  await insertJobs(nativePosting);
  await recordJobSightings(SITE, ['greenhouse_acme_1']);
  await expireStaleJobs(SITE);
  assert.deepEqual(await findJob('greenhouse_acme_1'), nativePosting); // insertMany added its _id
});

test('a job seen yesterday is not stale, however old its document is', async () => {
  await insertJobs(savedJob('greenhouse_acme_1', { lastSeenAt: daysAgo(1) }));
  assert.equal(await expireStaleJobs(SITE, { isCutShort: true }), 0);
});

test('a job nobody has seen for a week is stale, even behind a failing board', async () => {
  await insertJobs(savedJob('greenhouse_acme_1', { lastSeenAt: daysAgo(8) }));
  assert.equal(await expireStaleJobs(SITE, { unreadBoards: ACME_UNREAD }), 1);
});

test('a recent validator check that found the job open keeps it open', async () => {
  await insertJobs(savedJob('greenhouse_acme_1', { lastSeenAt: daysAgo(8), livenessCheckedAt: daysAgo(1) }));
  assert.equal(await expireStaleJobs(SITE), 0);
});

test('old records fall back to updatedAt, but never for a board this run did not read', async () => {
  await insertJobs(savedJob('greenhouse_acme_1'), savedJob('greenhouse_other_2'), savedJob('greenhouse_other_3', { updatedAt: daysAgo(1) }));
  assert.equal(await expireStaleJobs(SITE, { isCutShort: true }), 0, 'a run that broke off closes none of them');
  assert.equal(await expireStaleJobs(SITE, { unreadBoards: ACME_UNREAD }), 1);
  assert.deepEqual(await activeJobIds(), ['greenhouse_acme_1', 'greenhouse_other_3']);
});
