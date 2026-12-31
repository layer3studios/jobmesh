// FILE: tests/services/yc-import.test.js
// The YC import: what is kept, which boards are matched, and that a list that is down
// or incomplete never costs us what we already have.
import { connectTestDb, closeTestDb, dropCollections } from '../_helpers/test-db.js'; // MUST be first
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const { importYcCompanies } = await import('../../src/services/explore/yc-import-service.js');
const { ensureYcCompanyIndexes } = await import('../../src/models/explore/yc-company-model.js');
const { SITES_CONFIG } = await import('../../src/config.js');
const { indexBoards } = await import('../../src/services/explore/yc-board-matcher.js');

const BATCHES = 'https://yc-oss.github.io/api/batches';
const company = (name, changes = {}) => ({
  slug: name.toLowerCase().replaceAll(' ', '-'), name, url: `https://www.ycombinator.com/companies/${name}`,
  website: `https://www.${name.toLowerCase()}.com`, all_locations: 'Bengaluru, India; Remote', status: 'Active',
  batch: 'Winter 2012', isHiring: true, team_size: 5, tags: ['SaaS'], long_description: 'long', ...changes,
});
const createSite = (siteName, boardNames) => ({
  siteName, listBoards: () => boardNames.map((name) => ({ name, savedJobField: 'JobID', savedJobPrefix: `${siteName}_${name.split('/')[0]}_` })),
});
const siteConfigs = [createSite('Ashby Jobs', ['Gusto', 'tempo']), createSite('Workday Jobs', ['acme/Careers']), { siteName: 'Workable Jobs' }];
let companies;
let jobs;

/** A saved posting of a board. `text` is where a website may be named. */
const posting = (sourceSite, boardName, text) => ({
  sourceSite, JobID: `${sourceSite}_${boardName}_${text}`, ApplicationURL: `https://boards.example/${boardName}`, Description: `<p>${text}</p>`,
});

/** Answers like the list does. A batch given as an Error fails to load. */
const createRequest = (batches) => async (url) => {
  if (url.endsWith('meta.json')) {
    return { batches: Object.fromEntries(Object.entries(batches).map(([name, list]) => [name, { name, count: list.length ?? 1, api: `${BATCHES}/${name}.json` }])) };
  }
  const list = batches[/batches\/(.+)\.json$/.exec(url)[1]];
  if (list instanceof Error) throw list;
  return list;
};
const runImport = (batches, options = {}) => importYcCompanies({ request: createRequest(batches), siteConfigs, wait: async () => {}, ...options });

before(async () => {
  const database = await connectTestDb();
  companies = database.collection('yc_companies');
  jobs = database.collection('jobs');
});
beforeEach(async () => {
  await dropCollections('yc_companies', 'jobs');
  await ensureYcCompanyIndexes();
  await jobs.insertMany([
    posting('Ashby Jobs', 'Gusto', 'Read more on https://www.gusto.com/about.'),
    posting('Ashby Jobs', 'tempo', 'See tempo.co and mytempo.com'),
    posting('Workday Jobs', 'acme', 'Write to hr@acme.com'),
  ]);
});
after(async () => { await dropCollections('yc_companies', 'jobs'); await closeTestDb(); });

test('keeps the few fields we need, with the link back to YC', async () => {
  await runImport({ w12: [company('Gusto')] });
  const saved = await companies.findOne({ slug: 'gusto' });
  assert.equal(saved.ycUrl, 'https://www.ycombinator.com/companies/Gusto');
  assert.deepEqual(saved.countryCodes, ['IN']);
  assert.equal(saved.batch, 'Winter 2012');
  assert.equal('long_description' in saved, false);
});

test('a board is matched only when one of its postings names the exact website', async () => {
  const summary = await runImport({
    w12: [company('Gusto'), company('Acme Labs', { slug: 'acme', website: 'http://acme.com' }), company('Tempo')],
    s12: [company('Tempo', { slug: 'tempo-2', website: 'https://tempo.new' }), company('No Site', { website: '' })],
  });
  assert.equal(summary.matchedCount, 2);
  const boardsOf = async (slug) => (await companies.findOne({ slug })).boards.map((board) => `${board.sourceSite} ${board.name}`);
  assert.deepEqual(await boardsOf('gusto'), ['Ashby Jobs Gusto']);
  assert.deepEqual(await boardsOf('acme'), ['Workday Jobs acme/Careers']);
  assert.deepEqual(await boardsOf('tempo'), [], 'tempo.co is not tempo.com');
  assert.deepEqual(await boardsOf('tempo-2'), []);
  assert.equal((await companies.findOne({ slug: 'gusto' })).boards[0].proofUrl, 'https://boards.example/Gusto');
});

test('a company that shut down gets no board, and loses the one it had', async () => {
  await runImport({ w12: [company('Gusto')] });
  await runImport({ w12: [company('Gusto', { status: 'Inactive' })] });
  assert.deepEqual((await companies.findOne({ slug: 'gusto' })).boards, []);
});

test('when the list is down the saved companies stay as they are', async () => {
  await runImport({ w12: [company('Gusto')] });
  const before = await companies.findOne({ slug: 'gusto' });
  const summary = await runImport({}, { request: async () => { throw new Error('HTTP 503'); } });
  assert.equal(summary.isListDown, true);
  assert.deepEqual(await companies.findOne({ slug: 'gusto' }), before);
});

test('one failed batch keeps its old companies, boards included, and nothing is marked as gone', async () => {
  await runImport({ w12: [company('Gusto')], s12: [company('Acme')] });
  const summary = await runImport({ w12: new Error('timeout'), s12: [company('Acme', { one_liner: 'new' })] });
  assert.deepEqual(summary.failedBatches, ['w12']);
  const gusto = await companies.findOne({ slug: 'gusto' });
  assert.equal(gusto.isListed, true);
  assert.equal(gusto.boards.length, 1);
  assert.equal((await companies.findOne({ slug: 'acme' })).oneLiner, 'new');
});

test('a company that left the list is marked, not deleted', async () => {
  await runImport({ w12: [company('Gusto'), company('Acme')] });
  const summary = await runImport({ w12: [company('Gusto')] });
  assert.equal(summary.unlistedCount, 1);
  assert.equal((await companies.findOne({ slug: 'acme' })).isListed, false);
});

test('every source with one board per company lists its boards', () => {
  const sources = new Set([...indexBoards(SITES_CONFIG).values()].flat().map((board) => board.sourceSite));
  assert.equal(sources.size, SITES_CONFIG.filter((siteConfig) => siteConfig.prioritizeBoards).length);
  assert.ok(sources.size >= 6);
});
