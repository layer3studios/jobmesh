// FILE: tests/models/job-index-choice.test.js
// Each search names an index that really exists, reads only that one, and still answers
// when the index is not built yet.
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { col } from '../../src/Db/connection.js';
import { buildJobsQuery } from '../../src/Db/jobs/jobs-query-builder.js';
import {
  CITY_INDEX, COMPANY_NAME_INDEX, COUNTRY_INDEX, FIRST_SEEN_INDEX, NEWEST_INDEX,
  pickCountIndex, pickFeedIndex, readWithIndex, ROLE_INDEX,
} from '../../src/Db/jobs/job-index-choice.js';
import { canRankByRelevance, MAXIMUM_RANKED_JOBS, readRanked } from '../../src/Db/jobs/job-text-ranking.js';
import { getJobsPaginated } from '../../src/Db/jobs/queries.js';
import { ensureJobIndexes } from '../../src/models/shared/job-indexes.js';

const FILTERS = [
  {}, { dateFilter: '7d' }, { company: 'acme' }, { searchText: 'go' }, { countries: ['IN'] }, { cities: ['Pune'] },
  { countries: ['IN'], cities: ['Pune'] }, { workModes: ['remote'] }, { applyScopes: ['worldwide'] }, { applyCountries: ['DE'] },
  { applyScopes: ['worldwide'], applyCountries: ['IN'] },
  { visaSponsorship: ['yes'] }, { entryLevels: ['yes', 'unknown'] }, { opportunityTypes: ['internship'] },
  { payCurrency: 'USD', payMinimum: 50_000 }, { salaryMinLpa: 5 }, { countries: ['US'], workModes: ['remote'], entryLevels: ['yes'] },
];
const JOB_COUNT = 90;

before(async () => {
  await dropCollections('jobs');
  await (await col('jobs')).insertMany(Array.from({ length: JOB_COUNT }, (_, position) => ({
    JobID: `job-${position}`, sourceSite: 'Test Jobs', Status: 'active', Company: 'Acme', JobTitle: `Go developer ${position}`,
    places: [{ countryCode: position % 3 ? 'IN' : 'US', city: position % 2 ? 'Pune' : null }], entryLevelRank: position % 3,
    workMode: position % 5 ? 'on-site' : 'remote', applyScope: position % 7 ? 'unknown' : 'worldwide', applyCountryCodes: [],
    listedAt: new Date(Date.now() - position * 3_600_000), createdAt: new Date(),
  })));
});
after(closeTestDb);

const readEveryPage = async (filters, sort) => {
  const pages = await Promise.all([1, 2, 3, 4, 5].map((page) => getJobsPaginated({ page, limit: 20, sort, filters })));
  return { ids: pages.flatMap(({ jobs }) => jobs.map((job) => job.JobID)), totalJobs: pages[0].totalJobs };
};

test('without the indexes, and with them, a search gives the same jobs in the same order', async () => {
  const cases = [...FILTERS.map((filters) => [filters, 'newest']), [{}, 'entry-level'], [{ countries: ['IN'] }, 'entry-level']];
  const beforeIndexes = [];
  for (const [filters, sort] of cases) beforeIndexes.push(await readEveryPage(filters, sort));
  await ensureJobIndexes();
  for (const [position, [filters, sort]] of cases.entries()) {
    assert.deepEqual(await readEveryPage(filters, sort), beforeIndexes[position], JSON.stringify(filters));
    assert.equal(beforeIndexes[position].ids.length, beforeIndexes[position].totalJobs);
  }
  assert.equal(beforeIndexes[0].totalJobs, JOB_COUNT);
});

test('every named index is one that the server builds', async () => {
  const built = (await (await col('jobs')).indexes()).map(({ key }) => JSON.stringify(key));
  const named = [...FILTERS.flatMap((filters) => [pickFeedIndex(buildJobsQuery(filters)), pickCountIndex(buildJobsQuery(filters))]), pickFeedIndex(buildJobsQuery({}), 'entry-level'),
    NEWEST_INDEX, FIRST_SEEN_INDEX, COUNTRY_INDEX, CITY_INDEX, COMPANY_NAME_INDEX, ROLE_INDEX];
  for (const index of named) assert.ok(built.includes(JSON.stringify(index)), JSON.stringify(index));
});

test('only the named index is considered', async () => {
  const jobs = await col('jobs');
  for (const filters of FILTERS) {
    const query = buildJobsQuery(filters);
    const { queryPlanner } = await jobs.find(query, { hint: pickFeedIndex(query) }).sort({ listedAt: -1, _id: -1 }).explain();
    assert.equal(queryPlanner.rejectedPlans.length, 0, JSON.stringify(filters));
  }
});

test('Mongo chooses for a text search', () => {
  assert.equal(pickFeedIndex(buildJobsQuery({ searchText: 'react' })), null);
  assert.equal(pickCountIndex(buildJobsQuery({ searchText: 'react', payCurrency: 'USD' })), null);
});

test('a search that matches most of the jobs is not ranked, and still answers in full', async () => {
  const countOf = (matches) => ({ countDocuments: async (_query, { limit }) => Math.min(matches, limit) });
  const query = buildJobsQuery({ searchText: 'developer' });
  assert.equal(await canRankByRelevance(countOf(MAXIMUM_RANKED_JOBS), query), true);
  assert.equal(await canRankByRelevance(countOf(MAXIMUM_RANKED_JOBS + 1), query), false);
  assert.equal(await canRankByRelevance(countOf(1), buildJobsQuery({})), false);
  let counted;
  await canRankByRelevance({ countDocuments: async (words) => { counted = words; return 0; } }, buildJobsQuery({ searchText: 'developer', countries: ['IN'] }));
  assert.deepEqual(counted, { $text: { $search: 'developer' } }); // without the other filters
  assert.equal((await readEveryPage({ searchText: 'developer' }, 'relevance')).ids.length, JOB_COUNT);
});

test('ranked searches run one after another, and a failed one does not stop the next', async () => {
  let running = 0; let mostAtOnce = 0;
  const search = (position) => readRanked(async () => {
    running += 1; mostAtOnce = Math.max(mostAtOnce, running);
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    running -= 1;
    if (position === 1) throw new Error('too slow');
    return position;
  });
  const results = await Promise.allSettled([0, 1, 2, 3].map(search));
  assert.deepEqual(results.map(({ status }) => status), ['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
  assert.equal(mostAtOnce, 1);
});

test('another database error is not hidden', async () => {
  const failure = Object.assign(new Error('bad sort'), { code: 2 });
  await assert.rejects(readWithIndex(NEWEST_INDEX, async () => { throw failure; }), /bad sort/);
});
