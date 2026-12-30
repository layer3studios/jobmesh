// FILE: tests/core/workable-paging.test.js
// Workable is one search per country paged by token, so its paging position is
// state that a new run must never inherit.
import '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { workableConfig, createCountrySearch } from '../../src/CompanyConfig/workableConfig.js';
import { scrapeSite } from '../../src/core/scraperEngine.js';

const fixture = JOB_BOARD_FIXTURES['Workable Jobs'];
let fakeJobBoards;
before(async () => { await dropCollections('jobs'); fakeJobBoards = await startFakeJobBoards(); });
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });

/** Two search pages; the second answers with `secondPageStatus`. */
function respondWithTwoPages(secondPageStatus) {
  fakeJobBoards.setResponder(({ path }) => {
    if (path.includes('pageToken=second')) return { ...fixture.respond([2]), status: secondPageStatus };
    const firstPage = fixture.respond([1]);
    firstPage.json.nextPageToken = 'second';
    return firstPage;
  });
}
const requestedPaths = () => fakeJobBoards.requests.map(({ path }) => path.split('?')[1]);

test('the search follows its token to the last page and then stops', async () => {
  respondWithTwoPages(200);
  const { seenJobIds } = await scrapeSite(workableConfig, new Map());
  assert.deepEqual([...seenJobIds], ['workable_job-1', 'workable_job-2']);
  assert.deepEqual(requestedPaths(), ['location=India&day_range=14', 'location=India&day_range=14&pageToken=second']);
});

test('a run after a failed one starts again from the first page', async () => {
  respondWithTwoPages(500); // not a refusal, so it is not retried
  await scrapeSite(workableConfig, new Map());
  assert.equal(fakeJobBoards.requests.length, 2, 'the failed page ends the run');

  respondWithTwoPages(200);
  await scrapeSite(workableConfig, new Map());
  assert.deepEqual(requestedPaths(), ['location=India&day_range=14', 'location=India&day_range=14&pageToken=second']);
});

test('every country is searched, and one that fails does not end the run', async () => {
  fakeJobBoards.setResponder(({ path }) => (path.includes('location=Ireland')
    ? { ...fixture.respond([1]), status: 500 }
    : { json: { jobs: [{ id: 'g', title: 'Developer', locations: ['Berlin, Germany'] }, { id: 'f', locations: ['Paris, France'] }] } }));
  const search = createCountrySearch(['IE', 'DE']);
  await assert.rejects(search.fetchPage(0));
  assert.equal(search.getTotal(), 2, 'Germany is still to come');
  const { jobs, readError } = await search.fetchPage(1);
  assert.deepEqual([jobs.map((job) => job.id), readError, search.getTotal()], [['g'], null, 2]);
});
