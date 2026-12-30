// FILE: tests/tasks/migrate-job-facts.test.js
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { col } from '../../src/Db/connection.js';
import { migrateJobFacts } from '../../src/tasks/migrate-job-facts-script.js';
import { NOT_ENGLISH_REASON, recordJobSightings } from '../../src/Db/jobs/index.js';

const ENGLISH = '<p>You will work with our team on the software that our customers use. We cannot sponsor visas for this role.</p>';
const GERMAN = '<p>Wir suchen dich für unser Team in Berlin. Du arbeitest mit den Kollegen an der Software und bist für die Qualität der Produkte und den Kontakt zu unseren Kunden zuständig.</p>';
const POSTED_AT = new Date('2026-11-01');
const oldJob = (JobID, fields) => ({
  JobID, sourceSite: 'Lever Jobs', Status: 'active', JobTitle: 'Software Engineer', Company: 'Acme', Location: 'Pune',
  AllLocations: [], Description: ENGLISH, PostedDate: POSTED_AT, createdAt: new Date('2026-11-20'), ...fields,
});
let fakeJobBoards;
let jobs;
before(async () => { fakeJobBoards = await startFakeJobBoards(); jobs = await col('jobs'); });
beforeEach(async () => {
  await dropCollections('jobs');
  await jobs.insertMany([
    oldJob('plain'), oldJob('undated', { PostedDate: null }), oldJob('german', { Description: GERMAN }),
    oldJob('workable_broken', { sourceSite: 'Workable Jobs', Location: 'published', AllLocations: ['published'] }),
    { companyId: 'c1', title: 'Employer posting', status: 'open' },
  ]);
});
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });
const find = (JobID) => jobs.findOne({ JobID });

test('a dry run counts everything and changes nothing', async () => {
  const before = await jobs.find().sort({ _id: 1 }).toArray();
  const summary = await migrateJobFacts({ isDryRun: true });
  assert.deepEqual([summary.read, summary.updated, summary.closedNotEnglish, summary.placesMissing], [4, 0, 1, 1]);
  assert.deepEqual(await jobs.find().sort({ _id: 1 }).toArray(), before);
});

test('it adds the facts, closes other languages, leaves employer postings alone, and can be repeated', async () => {
  assert.equal((await migrateJobFacts()).updated, 4);
  const plain = await find('plain');
  assert.deepEqual([plain.countryCode, plain.city, plain.visaSponsorship, plain.workMode], ['IN', 'Pune', 'no', 'unknown']);
  assert.deepEqual([plain.listedAt, (await find('undated')).listedAt], [POSTED_AT, new Date('2026-11-20')]);
  const german = await find('german');
  assert.deepEqual([german.Status, german.expiredReason], ['expired', NOT_ENGLISH_REASON]);
  const broken = await find('workable_broken');
  assert.deepEqual([broken.Location, broken.places], ['N/A', []]);
  assert.deepEqual(Object.keys(await jobs.findOne({ companyId: 'c1' })).sort(), ['_id', 'companyId', 'status', 'title']);
  const secondRun = await migrateJobFacts();
  assert.deepEqual([secondRun.read, secondRun.placesMissing], [1, 1], 'only the job without a place is left');
  await recordJobSightings('Lever Jobs', ['german']);
  assert.equal((await find('german')).Status, 'expired', 'the next scrape does not re-open it');
});

test('with --refetch-places the real place comes from Workable', async () => {
  fakeJobBoards.setResponder(() => ({ json: { id: 'broken', workplace: 'hybrid', locations: ['Chennai, Tamil Nadu, India'] } }));
  const summary = await migrateJobFacts({ shouldRefetchPlaces: true });
  assert.equal(summary.placesRefetched, 1);
  const { Location, countryCode, city, workMode } = await find('workable_broken');
  assert.deepEqual([Location, countryCode, city, workMode], ['Chennai, Tamil Nadu, India', 'IN', 'Chennai', 'hybrid']);
  assert.equal((await migrateJobFacts()).read, 0, 'nothing is left for a second run');
});
