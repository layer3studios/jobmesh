// FILE: tests/core/company-page-helpers.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompanyPages } from '../../src/core/company-page-helpers.js';
import { shouldContinuePaging } from '../../src/core/pagination.js';

/** Walk every page the way the engine does. */
async function readAllPages(pages) {
  const jobs = [];
  let companyIndex = 0;
  let hasMore = true;
  while (hasMore) {
    const pageJobs = pages.getJobs(await pages.fetchPage(companyIndex));
    jobs.push(...pageJobs);
    hasMore = shouldContinuePaging(pages, pageJobs, companyIndex, pages.limit, 0);
    companyIndex += pages.limit;
  }
  return jobs;
}

test('every company is read once, including the ones after an empty board', async () => {
  const boards = { first: ['a'], empty: [], gone: null, last: ['b', 'c'] };
  const readCompanies = [];
  const pages = createCompanyPages({
    companies: Object.keys(boards),
    describeBoard: (name) => ({ name }), readCompany: async (company) => { readCompanies.push(company); return boards[company]; },
  });
  assert.deepEqual(await readAllPages(pages), ['a', 'b', 'c']);
  assert.deepEqual(readCompanies, ['first', 'empty', 'gone', 'last']);
});

test('a second pass reads the boards again instead of reusing the first pass', async () => {
  let board = ['monday'];
  const pages = createCompanyPages({ companies: ['acme'], describeBoard: (name) => ({ name }), readCompany: async () => board });
  assert.deepEqual(await readAllPages(pages), ['monday']);
  board = ['monday', 'tuesday'];
  assert.deepEqual(await readAllPages(pages), ['monday', 'tuesday']);
});

test('the pause falls between companies, never before the first', async () => {
  let pauseCount = 0;
  const pages = createCompanyPages({
    companies: ['a', 'b', 'c'],
    describeBoard: (name) => ({ name }), readCompany: async () => [],
    delayMilliseconds: () => { pauseCount += 1; return 0; },
  });
  await readAllPages(pages);
  assert.equal(pauseCount, 2);
});

test('a board that cannot be read is a throw, not an empty page', async () => {
  const pages = createCompanyPages({ companies: ['acme'], describeBoard: (name) => ({ name }), readCompany: async () => { throw new Error('HTTP 503'); } });
  await assert.rejects(() => pages.fetchPage(0), /HTTP 503/);
});

test('a board that broke off partway keeps its jobs and says so', async () => {
  const pages = createCompanyPages({
    companies: ['acme'], describeBoard: (name) => ({ name }), readCompany: async () => ({ jobs: ['a'], readError: 'HTTP 503' }),
  });
  assert.deepEqual(await pages.fetchPage(0), { jobs: ['a'], readError: 'HTTP 503' });
});
