// The rules behind an alert: what is accepted, when it runs, which jobs match.
import '../../_helpers/test-db.js'; // sets env before env.js loads; no database is used
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateAlert, validateCriteria, buildQueryKey,
} from '../../../src/services/seeker/alerts/alert-validator.js';
import { calculateNextRunAt } from '../../../src/services/seeker/alerts/alert-schedule-helpers.js';
import { buildJobMatcher } from '../../../src/services/seeker/alerts/alert-job-matcher-service.js';
import {
  readJobFacts, readClosesAt, readOffersVisa, toCountryCode,
} from '../../../src/services/shared/job-facts-adapter.js';

const codeOf = (action) => { try { action(); return null; } catch (error) { return error.code; } };
const criteria = (fields) => validateCriteria(fields);

test('an alert is off unless the user turns it on, and gets a readable name', () => {
  const alert = validateAlert({ criteria: { keywords: ' React ', countryCode: 'in' }, timezoneId: 'Asia/Kolkata' });
  assert.equal(alert.isEnabled, false);
  assert.equal(alert.name, 'react · IN');
  assert.equal(alert.frequency, 'daily');
});

test('bad input is refused with a stable code', () => {
  const base = { criteria: { keywords: 'react' }, timezoneId: 'Asia/Kolkata' };
  assert.equal(codeOf(() => validateAlert({ ...base, timezoneId: 'Mars/Base' })), 'INVALID_TIMEZONE');
  assert.equal(codeOf(() => validateAlert({ ...base, timezoneId: undefined })), 'INVALID_TIMEZONE');
  assert.equal(codeOf(() => validateAlert({ ...base, frequency: 'hourly' })), 'INVALID_ALERT');
  assert.equal(codeOf(() => validateAlert({ ...base, sendHour: 24 })), 'INVALID_ALERT');
  assert.equal(codeOf(() => validateCriteria({})), 'EMPTY_ALERT');
  assert.equal(codeOf(() => validateCriteria({ countryCode: 'ZZ' })), 'INVALID_COUNTRY');
  assert.equal(codeOf(() => validateCriteria({ keywords: { $gt: '' } })), 'INVALID_ALERT');
  assert.equal(codeOf(() => validateCriteria({ opportunityType: { $ne: 1 } })), 'INVALID_ALERT');
});

test('the same search typed differently is one query', () => {
  const left = criteria({ keywords: 'React  Developer', city: 'Pune', countryCode: 'IN' });
  const right = criteria({ keywords: 'react developer', city: 'pune', countryCode: 'in' });
  assert.equal(buildQueryKey(left), buildQueryKey(right));
  assert.notEqual(buildQueryKey(left), buildQueryKey({ ...left, isEntryLevelOnly: true }));
});

test('the next run is in the user\'s own time zone, weekly on the chosen day', () => {
  const now = new Date('2027-01-06T03:00:00Z'); // Wednesday 08:30 in Kolkata, Tuesday 22:00 in New York
  const next = (fields) => calculateNextRunAt({ sendHour: 8, ...fields }, now).toISOString();
  assert.equal(next({ timezoneId: 'Asia/Kolkata' }), '2027-01-07T02:30:00.000Z');
  assert.equal(next({ timezoneId: 'America/New_York' }), '2027-01-06T13:00:00.000Z');
  assert.equal(next({ timezoneId: 'Asia/Kolkata', frequency: 'weekly', weekday: 1 }), '2027-01-11T02:30:00.000Z');
  assert.equal(next({ timezoneId: 'Asia/Kolkata', frequency: 'weekly', weekday: 3 }), '2027-01-13T02:30:00.000Z');
});

test('8 in the morning stays 8 across a clock change', () => {
  const dayBeforeChange = new Date('2027-03-13T14:00:00Z');
  assert.equal(
    calculateNextRunAt({ timezoneId: 'America/New_York', sendHour: 8 }, dayBeforeChange).toISOString(),
    '2027-03-14T12:00:00.000Z',
  );
});

test('every word must match, commas mean "or", and java is not javascript', () => {
  const matches = (keywords, JobTitle, techStack = []) => (
    buildJobMatcher(criteria({ keywords }))({ JobTitle, autoTags: { techStack } }));
  assert.equal(matches('software engineer', 'Sales Engineer'), false);
  assert.equal(matches('software engineer', 'Software Engineering Intern'), true);
  assert.equal(matches('designer, react developer', 'Frontend Developer', ['React']), true);
  assert.equal(matches('java', 'JavaScript Developer'), false);
  assert.equal(matches('c++', 'C++ Developer'), true);
  assert.equal(matches('ai', 'Maintenance Technician'), false);
  assert.equal(matches('interns', 'Marketing Internship'), true);
});

test('country and type work with the new fields and without them', () => {
  const inIndia = buildJobMatcher(criteria({ countryCode: 'IN' }));
  assert.equal(inIndia({ countryCode: 'IN' }), true);
  assert.equal(inIndia({ countryCode: 'DE', Location: 'Pune' }), false);
  assert.equal(inIndia({ Location: 'Pune, Maharashtra' }), true);
  assert.equal(inIndia({ Location: 'Remote' }), false);
  const internship = buildJobMatcher(criteria({ opportunityType: 'internship' }));
  assert.equal(internship({ opportunityType: 'internship' }), true);
  assert.equal(internship({ JobTitle: 'Data Intern' }), true);
  assert.equal(internship({ JobTitle: 'International Sales' }), false);
  assert.equal(buildJobMatcher(criteria({ opportunityType: 'job' }))({ JobTitle: 'Engineer' }), true);
});

test('missing job facts read as unknown, never as a yes or a no', () => {
  assert.deepEqual(readJobFacts({}), {
    countryCodes: [], isRemote: false, whoCanApply: null, whoCanApplyQuote: null, offersVisa: null, visaQuote: null,
    isEntryLevel: false, opportunityType: null, closesAt: null,
  });
  assert.equal(readOffersVisa({ visaSponsorship: 'unknown' }), null);
  assert.equal(readOffersVisa({ visaSponsorship: 'no' }), false);
  assert.equal(readClosesAt({ closesAt: 'soon' }), null);
  assert.equal(readClosesAt({ applicationDeadline: new Date(0) }).getTime(), 0); // set by an employer
  assert.equal(toCountryCode('India'), 'IN');
});

test('the facts the jobs pipeline stores are used', () => {
  const facts = readJobFacts({
    places: [{ countryCode: 'GB', city: 'London' }, { countryCode: 'IN', city: 'Pune' }], countryCode: 'GB',
    workMode: 'on-site', IsRemote: true, applyScope: 'countries', applyCountryCodes: ['GB'], applyQuote: 'UK only',
    visaSponsorship: 'yes', visaSponsorshipQuote: 'We sponsor', entryLevel: 'no', isEntryLevel: true,
    opportunityType: 'research',
  });
  assert.deepEqual(facts, {
    countryCodes: ['GB', 'IN'], isRemote: false, whoCanApply: ['GB'], whoCanApplyQuote: 'UK only', offersVisa: true,
    visaQuote: 'We sponsor', isEntryLevel: false, opportunityType: 'research', closesAt: null,
  });
  assert.equal(readJobFacts({ applyScope: 'worldwide' }).whoCanApply, 'worldwide');
  assert.equal(readJobFacts({ applyScope: 'unknown', applyCountryCodes: [] }).whoCanApply, null);
});
