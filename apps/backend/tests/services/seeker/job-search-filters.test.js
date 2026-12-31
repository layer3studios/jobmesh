// Every filter a user can choose must change the result. A filter that is ignored gives
// no error, it just emails people the wrong jobs. The jobs carry the older fields and
// the stored facts, so this holds before and after the jobs pipeline's migration.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';

import { closeTestDb } from '../../_helpers/test-db.js';
import { dropSeekerCollections, insertJob } from '../../_helpers/seeker-fixtures.js';
import { ensureJobIndexes } from '../../../src/models/shared/job-indexes.js';
import { searchJobs } from '../../../src/services/mcp/mcp-job-service.js';
import { findNewJobsForCriteria } from '../../../src/services/seeker/alerts/alert-job-matcher-service.js';

const WANTED = {
  JobTitle: 'React Intern', Location: 'Pune, India', places: [{ countryCode: 'IN', city: 'Pune' }], countryCode: 'IN',
  WorkplaceType: 'Remote', workMode: 'remote', isEntryLevel: true, entryLevel: 'yes', entryLevelRank: 0,
  opportunityType: 'internship',
};
const OTHERS = {
  keywords: { JobTitle: 'Sales Intern', autoTags: { techStack: [] } },
  countryCode: { Location: 'Pune, Germany', places: [{ countryCode: 'DE', city: 'Pune' }], countryCode: 'DE' },
  city: { Location: 'Mumbai, India', places: [{ countryCode: 'IN', city: 'Mumbai' }] },
  workMode: { WorkplaceType: 'On-site', workMode: 'on-site' },
  isEntryLevelOnly: { isEntryLevel: false, entryLevel: 'no', entryLevelRank: 2 },
  opportunityType: { JobTitle: 'React Developer', opportunityType: 'job' },
};
const FILTERS = {
  keywords: 'react', countryCode: 'IN', city: 'Pune', workMode: 'remote', isEntryLevelOnly: true, opportunityType: 'internship',
};

before(async () => {
  await dropSeekerCollections();
  await ensureJobIndexes();
  await insertJob({ ...WANTED, Company: 'wanted' });
  for (const [name, fields] of Object.entries(OTHERS)) await insertJob({ ...WANTED, ...fields, Company: name });
});
after(async () => { await dropSeekerCollections(); await closeTestDb(); });

/** All jobs except the one that differs in this filter. */
const expectedFor = (name) => ['wanted', ...Object.keys(OTHERS).filter((other) => other !== name)].sort();

for (const [name, value] of Object.entries(FILTERS)) {
  test(`alerts: ${name} leaves out the job that does not match`, async () => {
    const jobs = await findNewJobsForCriteria({ [name]: value });
    assert.deepEqual(jobs.map((job) => job.Company).sort(), expectedFor(name));
  });
  if (name === 'opportunityType') continue; // not a search_jobs input
  test(`search_jobs: ${name} leaves out the job that does not match`, async () => {
    const { jobs } = await searchJobs({ [name]: value, page: 1, limit: 10 });
    assert.deepEqual(jobs.map((job) => job.company).sort(), expectedFor(name));
  });
}

test('all filters together find only what matches them all', async () => {
  assert.deepEqual((await findNewJobsForCriteria(FILTERS)).map((job) => job.Company), ['wanted']);
  // search_jobs has no type filter, so the job that differs only in type stays.
  const { jobs } = await searchJobs({ ...FILTERS, page: 1, limit: 10 });
  assert.deepEqual(jobs.map((job) => job.company).sort(), ['opportunityType', 'wanted']);
});
