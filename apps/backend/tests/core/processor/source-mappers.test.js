// FILE: tests/core/processor/source-mappers.test.js
// What each source's mapper reads, with inputs shaped like the real API answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapAshbyJob, mapGreenhouseJob, mapLeverJob, mapRecruiteeJob, mapWorkableJob,
} from '../../../src/core/processor/mappers/index.js';
import { readSmartRecruitersLocation } from '../../../src/CompanyConfig/smartrecruiters-extractors.js';

test('Workable: the place comes from the location, never from the publishing state', () => {
  const job = mapWorkableJob({
    id: 'a', title: 'Developer', state: 'published', workplace: 'on_site', created: '2026-12-01T00:00:00Z',
    locations: ['TELECOMMUTE', 'Pune, Maharashtra, India'], location: { city: 'Pune', subregion: 'Maharashtra', countryName: 'India' },
    description: '<p>Build.</p>', requirementsSection: '<ul><li>1 year of Java</li></ul>',
  }, 'Acme', 'Workable Jobs');
  assert.deepEqual([job.Location, job.AllLocations, job.WorkplaceType, job.IsRemote],
    ['Pune, Maharashtra, India', ['Pune, Maharashtra, India'], 'on-site', false]);
  assert.match(job.Description, /1 year of Java/);
  const withoutList = mapWorkableJob({ state: 'published', location: { city: 'Pune', countryName: 'India' } }, 'Acme', 'x');
  assert.equal(withoutList.Location, 'Pune, India');
});

test('Ashby: posted date, every location with its country, and pay', () => {
  const job = mapAshbyJob({
    title: 'Engineer', publishedAt: '2026-11-05T02:20:02.702+00:00', isRemote: true, workplaceType: 'Hybrid',
    location: 'HQ', address: { postalAddress: { addressCountry: 'United States' } },
    secondaryLocations: [{ location: 'London', address: { postalAddress: { addressCountry: 'United Kingdom' } } }],
    compensation: { summaryComponents: [
      { compensationType: 'Salary', interval: '1 YEAR', currencyCode: 'USD', minValue: 100_000, maxValue: 120_000 },
      { compensationType: 'EquityPercentage', minValue: 1, maxValue: 2 },
    ] },
  }, 'Acme', 'Ashby Jobs');
  assert.equal(job.PostedDate.toISOString(), '2026-11-05T02:20:02.702Z');
  assert.deepEqual(job.AllLocations, ['HQ, United States', 'London']);
  assert.deepEqual([job.WorkplaceType, job.IsRemote], ['hybrid', false], 'isRemote is true for hybrid jobs too');
  assert.deepEqual([job.SalaryMin, job.SalaryMax, job.SalaryCurrency, job.SalaryInterval], [100_000, 120_000, 'USD', 'year']);
});

test('Greenhouse: first_published is the date, updated_at never is, and a city is not on-site', () => {
  const raw = { id: 1, title: 'Engineer', updated_at: '2026-12-29T00:00:00Z', location: { name: 'Pune' } };
  assert.equal(mapGreenhouseJob(raw, 'Acme', 'x').PostedDate, null);
  const job = mapGreenhouseJob({ ...raw, first_published: '2026-10-01T00:00:00Z', location: { name: 'Remote' },
    offices: [{ name: 'Dublin', location: 'Dublin, Ireland' }],
    pay_input_ranges: [{ min_cents: 5_000_000, max_cents: 6_000_000, currency_type: 'EUR', title: 'Annual Salary' }] }, 'Acme', 'x');
  assert.equal(job.PostedDate.toISOString(), '2026-10-01T00:00:00.000Z');
  assert.deepEqual(job.AllLocations, ['Remote', 'Dublin, Ireland']);
  assert.deepEqual([job.WorkplaceType, job.SalaryMin, job.SalaryMax, job.SalaryInterval], ['remote', 50_000, 60_000, 'year']);
  assert.equal(mapGreenhouseJob(raw, 'Acme', 'x').WorkplaceType, null);
});

test('Lever: the requirement lists are part of the description', () => {
  const job = mapLeverJob({
    text: 'Engineer', createdAt: 1_790_000_000_000, country: 'DE', workplaceType: 'onsite',
    categories: { location: 'Head office', allLocations: ['Head office', 'Munich'] },
    description: '<p>About us</p>', lists: [{ text: 'You have', content: '<li>2 years of Go</li>' }],
    salaryRange: { min: 1, max: 2, currency: 'EUR', interval: 'per-year-salary' },
  }, 'Acme', 'Lever Jobs');
  assert.match(job.Description, /About us[\s\S]*You have[\s\S]*2 years of Go/);
  assert.deepEqual(job.AllLocations, ['Head office, Germany', 'Munich']);
  assert.deepEqual([job.WorkplaceType, job.SalaryInterval], ['on-site', 'year']);
});

test('Recruitee: the country comes from its code and the contract from its prefix', () => {
  const job = mapRecruiteeJob({
    title: 'Engineer', employment_type_code: 'fulltime_permanent',
    locations: [{ city: 'Amsterdam', country_code: 'NL', country: 'Nederland' }],
  }, 'Acme', 'Recruitee Jobs');
  assert.equal(job.Location, 'Amsterdam');
  assert.equal(job.ContractType, 'Full-time');
});

test('SmartRecruiters: no place is invented when the posting names none', () => {
  assert.equal(readSmartRecruitersLocation({ location: { city: 'Leeds', country: 'gb' } }), 'Leeds');
  assert.equal(readSmartRecruitersLocation({ location: { remote: true } }), 'Remote');
  assert.equal(readSmartRecruitersLocation({}), null);
});
