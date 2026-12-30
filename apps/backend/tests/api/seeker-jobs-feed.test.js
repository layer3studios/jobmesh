// FILE: tests/api/seeker-jobs-feed.test.js
// The job feed's filters and orders, through the real route and a real database.
import '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { col } from '../../src/Db/connection.js';
import { jobsApiRouter } from '../../src/api/seeker/seeker-jobs-routes.js';
import { clearJobFacetsCache } from '../../src/Db/jobs/job-facet-queries.js';
import { errorHandler } from '../../src/middleware/error-handler-middleware.js';
import { createJobModel, ensureJobIndexes } from '../../src/models/shared/job-model.js';

const daysAgo = (days) => new Date(Date.now() - days * 86_400_000);
const saveable = (title, days, fields) => createJobModel({
  JobID: title, JobTitle: title, Company: 'Acme', ApplicationURL: `https://example.com/${title}`,
  Description: '<p>We build software for schools.</p>', PostedDate: daysAgo(days), ...fields,
}, 'Test Jobs');

const JOBS = [
  saveable('Pune Intern', 20, { Location: 'Pune, India', WorkplaceType: 'on-site' }),
  saveable('Austin Engineer', 1, { Location: 'Austin, TX; New York, NY', WorkplaceType: 'hybrid',
    Description: '<p>5+ years of experience.</p><p>We cannot sponsor visas.</p>',
    SalaryMin: 100_000, SalaryMax: 130_000, SalaryCurrency: 'USD', SalaryInterval: 'year' }),
  saveable('Berlin Developer', 3, { Location: 'Berlin, Germany',
    Description: '<p>Visa sponsorship is available.</p><p>1 year of experience with Java.</p>' }),
  saveable('Worldwide Developer', 9, { Location: 'Remote (Worldwide)', WorkplaceType: 'remote' }),
  saveable('India Remote Tester', 30, { Location: 'Remote, India', WorkplaceType: 'remote',
    SalaryMin: 600_000, SalaryMax: 900_000, SalaryCurrency: 'INR', SalaryInterval: 'year' }),
];
const app = express().use('/jobs', jobsApiRouter).use(errorHandler);
const titlesFor = async (query) => {
  const response = await request(app).get(`/jobs?${query}`);
  assert.equal(response.status, 200, `${query}: ${JSON.stringify(response.body)}`);
  return response.body.jobs.map((job) => job.JobTitle.split(' ')[0]);
};

before(async () => {
  await dropCollections('jobs');
  await ensureJobIndexes();
  await (await col('jobs')).insertMany([...JOBS, { ...saveable('Hidden Developer', 0), adminHiddenAt: new Date() }]);
  clearJobFacetsCache();
});
after(closeTestDb);

test('newest first by default; entry-level first when asked; best match first when searching', async () => {
  assert.deepEqual(await titlesFor(''), ['Austin', 'Berlin', 'Worldwide', 'Pune', 'India']);
  assert.deepEqual(await titlesFor('sort=entry-level'), ['Berlin', 'Pune', 'Worldwide', 'India', 'Austin']);
  assert.deepEqual(await titlesFor('search=india tester developer'), ['India', 'Berlin', 'Worldwide', 'Pune']);
  assert.deepEqual(await titlesFor('limit=2&page=2'), ['Worldwide', 'Pune']);
});

test('every filter is applied by the database', async () => {
  const cases = {
    'newThisWeek=true': ['Austin', 'Berlin'], 'date=30d&country=IN': ['Pune'],
    'country=us': ['Austin'], 'country=DE,IN': ['Berlin', 'Pune', 'India'],
    'city=New York': ['Austin'], 'city=Pune&country=US': [], 'locations=pune': ['Pune'],
    'workMode=remote': ['Worldwide', 'India'], 'workMode=unknown': ['Berlin'], 'workplace=hybrid,on-site': ['Austin', 'Pune'],
    'remote=true': ['Worldwide', 'India'],
    'whoCanApply=IN': ['Worldwide', 'India'], 'whoCanApply=US': ['Worldwide'], 'whoCanApply=worldwide': ['Worldwide'],
    'visaSponsorship=yes': ['Berlin'], 'visaSponsorship=no': ['Austin'],
    'entryLevel=yes': ['Berlin', 'Pune'], 'entryLevel=no': ['Austin'], 'entryLevel=yes,unknown&workMode=remote': ['Worldwide', 'India'],
    'opportunityType=internship': ['Pune'],
    'payCurrency=USD': ['Austin'], 'payCurrency=USD&payMin=125000': ['Austin'], 'payCurrency=USD&payMin=140000': [],
    'payCurrency=USD&payMax=90000': [], 'salaryMin=7': ['India'], 'salaryMin=10': [],
  };
  for (const [query, titles] of Object.entries(cases)) assert.deepEqual(await titlesFor(query), titles, query);
});

test('a value the feed does not know is refused, never ignored', async () => {
  for (const query of ['workMode=moon', 'country=ZZ', 'whoCanApply=nobody', 'visaSponsorship=maybe', 'sort=random',
    'opportunityType=gig', 'payMin=5', 'payCurrency=USD&payMin=abc']) {
    assert.equal((await request(app).get(`/jobs?${query}`)).status, 400, query);
  }
});

test('a job card carries its facts with the words that prove them, and no private fields', async () => {
  const { body } = await request(app).get('/jobs?visaSponsorship=no');
  const [job] = body.jobs;
  assert.equal(job.visaSponsorshipQuote, 'We cannot sponsor visas.');
  assert.equal(job.entryLevelQuote, '5+ years of experience.');
  assert.deepEqual(job.places.map(({ countryCode, city }) => [countryCode, city]), [['US', 'Austin'], ['US', 'New York']]);
  assert.ok(job.places.every((place) => Number.isFinite(place.latitude) && Number.isFinite(place.longitude)));
  assert.equal('Description' in job || 'JobID' in job || 'factsVersion' in job, false);
});

test('each choice offered next to the filters counts exactly what its filter returns', async () => {
  const { body } = await request(app).get('/jobs/facets');
  assert.deepEqual(body.countries.map(({ countryCode, name, count }) => [countryCode, name, count]),
    [['IN', 'India', 2], ['DE', 'Germany', 1], ['US', 'United States', 1]]);
  for (const { city, count } of body.cities) assert.equal((await titlesFor(`city=${city}`)).length, count, city);
  for (const { value, count } of body.workModes) assert.equal((await titlesFor(`workMode=${value}`)).length, count, value);
});
