// FILE: tests/models/job-feed-indexes.test.js
// Proof, from Mongo's own explain(), that each feed filter uses its index: no scan of
// the collection, no sort in memory, and hardly more documents read than returned.
import '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { col } from '../../src/Db/connection.js';
import { ensureJobIndexes } from '../../src/models/shared/job-model.js';
import { buildJobsQuery } from '../../src/Db/jobs/jobs-query-builder.js';
import { FEED_SORTS } from '../../src/Db/jobs/queries.js';

const JOB_COUNT = 6_000;
const PAGE_SIZE = 20;
const pick = (values, position) => values[position % values.length];
const COUNTRIES = [['IN', 'Pune'], ['IN', 'Bengaluru'], ['US', 'Austin'], ['GB', 'London'], ['DE', 'Berlin'], ['IE', 'Dublin'], ['SG', null]];

function buildJob(position) {
  const [countryCode, city] = pick(COUNTRIES, position);
  return {
    JobID: `job-${position}`, sourceSite: 'Test Jobs', Status: position % 5 === 0 ? 'expired' : 'active',
    JobTitle: `Developer ${position}`, places: [{ countryCode, city }],
    workMode: pick(['unknown', 'remote', 'unknown', 'hybrid', 'on-site'], position * 3 + (position >> 4)),
    applyScope: pick(['unknown', 'unknown', 'countries', 'worldwide'], position >> 2),
    applyCountryCodes: position % 11 === 2 ? [countryCode] : [],
    visaSponsorship: pick(['unknown', 'unknown', 'no', 'unknown', 'yes'], position >> 1),
    entryLevelRank: pick([1, 2, 2, 0], position >> 3),
    opportunityType: pick(['job', 'job', 'job', 'internship', 'job', 'research', 'apprenticeship'], position >> 2),
    payCurrency: position % 9 === 4 ? 'USD' : null, payYearlyMinimum: position % 9 === 4 ? 50_000 : null,
    payYearlyMaximum: position % 9 === 4 ? 60_000 + position : null,
    listedAt: new Date(Date.now() - ((position * 7_919) % JOB_COUNT) * 3_600_000),
  };
}

before(async () => {
  await dropCollections('jobs');
  await ensureJobIndexes();
  await (await col('jobs')).insertMany(Array.from({ length: JOB_COUNT }, (_, position) => buildJob(position)));
});
after(closeTestDb);

function listStages(plan) {
  const children = [plan.inputStage, ...(plan.inputStages ?? []), plan.queryPlan].filter(Boolean);
  return [plan, ...children.flatMap(listStages)];
}

async function explain(filters, sort) {
  const jobs = await col('jobs');
  const { queryPlanner, executionStats } = await jobs.find(buildJobsQuery(filters)).sort(FEED_SORTS[sort]).limit(PAGE_SIZE).explain('executionStats');
  const stages = listStages(queryPlanner.winningPlan);
  return {
    stageNames: stages.map((stage) => stage.stage), indexNames: [...new Set(stages.map((stage) => stage.indexName).filter(Boolean))],
    documentsRead: executionStats.totalDocsExamined, returned: executionStats.nReturned,
  };
}

const CASES = [
  ['no filter', {}, 'Status_1_listedAt_-1__id_-1'],
  ['new this week', { dateFilter: '7d' }, 'Status_1_listedAt_-1__id_-1'],
  ['country', { countries: ['IE'] }, 'Status_1_places.countryCode_1_listedAt_-1__id_-1'],
  ['several countries', { countries: ['IE', 'SG'] }, 'Status_1_places.countryCode_1_listedAt_-1__id_-1'],
  ['city in a country', { countries: ['IN'], cities: ['Pune'] }, 'Status_1_places.city_1_places.countryCode_1_listedAt_-1__id_-1'],
  ['work mode', { workModes: ['remote'] }, 'Status_1_workMode_1_listedAt_-1__id_-1'],
  ['visa', { visaSponsorship: ['yes'] }, 'Status_1_visaSponsorship_1_listedAt_-1__id_-1'],
  ['job type', { opportunityTypes: ['apprenticeship'] }, 'Status_1_opportunityType_1_listedAt_-1__id_-1'],
  ['worldwide', { applyScopes: ['worldwide'] }, 'Status_1_applyScope_1_listedAt_-1__id_-1'],
  ['entry-level', { entryLevels: ['yes'] }, 'Status_1_entryLevelRank_1_listedAt_-1__id_-1'],
  ['entry-level first', {}, 'Status_1_entryLevelRank_1_listedAt_-1__id_-1', 'entry-level'],
];
for (const [name, filters, indexName, sort = 'newest'] of CASES) {
  test(`${name}: walks its index in the feed's order`, async () => {
    const { stageNames, indexNames, documentsRead, returned } = await explain(filters, sort);
    assert.deepEqual(indexNames, [indexName]);
    assert.equal(stageNames.includes('COLLSCAN') || stageNames.includes('SORT'), false, stageNames.join(' > '));
    assert.equal(returned, PAGE_SIZE);
    assert.ok(documentsRead <= PAGE_SIZE + 1, `${documentsRead} documents read`);
  });
}

test('who can apply: both halves of the "or" use an index', async () => {
  const { stageNames, documentsRead } = await explain({ applyScopes: ['worldwide'], applyCountries: ['DE'] }, 'newest');
  assert.equal(stageNames.includes('COLLSCAN') || stageNames.includes('SORT'), false, stageNames.join(' > '));
  assert.ok(documentsRead <= PAGE_SIZE * 2 + 2, `${documentsRead} documents read`);
});

test('pay: an index finds the jobs, and never the whole collection', async () => {
  const { stageNames, documentsRead } = await explain({ payCurrency: 'USD', payMinimum: 65_500 }, 'newest');
  assert.equal(stageNames.includes('COLLSCAN'), false);
  assert.ok(documentsRead < JOB_COUNT / 10, `${documentsRead} documents read`);
});
