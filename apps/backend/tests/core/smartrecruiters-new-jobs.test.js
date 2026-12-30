// FILE: tests/core/smartrecruiters-new-jobs.test.js
// SmartRecruiters needs one extra request per job for its description and apply
// link, so that request must be spent only on new jobs worth keeping.
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { startFakeJobBoards } from '../_helpers/fake-job-boards.js';
import { JOB_BOARD_FIXTURES } from '../_helpers/job-board-fixtures.js';
import { col } from '../../src/Db/connection.js';
import { smartRecruitersConfig } from '../../src/CompanyConfig/smartRecruitersConfig.js';
import { scrapeSite } from '../../src/core/scraperEngine.js';

const fixture = JOB_BOARD_FIXTURES['SmartRecruiters Jobs'];
const isDetailRequest = ({ path }) => /\/postings\/\d+/.test(path);
let fakeJobBoards;
before(async () => { fixture.useOneCompany(); fakeJobBoards = await startFakeJobBoards(); });
beforeEach(async () => { await dropCollections('jobs'); });
after(async () => { await fakeJobBoards.stop(); await closeTestDb(); });

test('details are requested only for new jobs that pass the title filters', async () => {
  fakeJobBoards.setResponder((boardRequest) => {
    const response = fixture.respond([1, 2, 3], boardRequest);
    if (!isDetailRequest(boardRequest)) response.json.content[2].name = 'Office Receptionist';
    return response;
  });
  const existingIDsMap = new Map([[smartRecruitersConfig.siteName, new Set(['sr_Acme_1'])]]);
  const { newJobCount, seenJobIds } = await scrapeSite(smartRecruitersConfig, existingIDsMap);

  assert.deepEqual(fakeJobBoards.requests.filter(isDetailRequest).map(({ path }) => path.split('/').at(-1)), ['2']);
  assert.equal(newJobCount, 1);
  assert.equal(seenJobIds.size, 3, 'every listed job still counts as seen');

  const savedJob = await (await col('jobs')).findOne({ JobID: 'sr_Acme_2' });
  assert.equal(savedJob.ApplicationURL, 'https://jobs.smartrecruiters.com/Acme/2-backend-engineer');
  assert.match(savedJob.Description, /payments services/);
  assert.equal(savedJob.Company, 'Acme');
  assert.equal(savedJob.Location, 'Pune, India');
});

test('a job whose details fail is not saved half-empty, and is retried next run', async () => {
  let areDetailsDown = true;
  fakeJobBoards.setResponder((boardRequest) => (
    isDetailRequest(boardRequest) && areDetailsDown ? { status: 500 } : fixture.respond([1], boardRequest)));
  assert.equal((await scrapeSite(smartRecruitersConfig, new Map())).newJobCount, 0);
  areDetailsDown = false;
  assert.equal((await scrapeSite(smartRecruitersConfig, new Map())).newJobCount, 1);
});
