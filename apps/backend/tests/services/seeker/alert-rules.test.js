// The rules behind an alert: what is accepted, when it runs, which jobs match.
import '../../_helpers/test-db.js'; // sets env before env.js loads; no database is used
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateAlert, validateCriteria, buildQueryKey,
} from '../../../src/services/seeker/alerts/alert-validator.js';
import { calculateNextRunAt } from '../../../src/services/seeker/alerts/alert-schedule-helpers.js';
import { buildKeywordMatcher } from '../../../src/services/seeker/alerts/alert-job-matcher-service.js';
import { describeStatedFacts } from '../../../src/services/email/templates/job-item-helpers.js';
import { readJobFacts, readClosesAt, toCountryCode } from '../../../src/services/shared/job-facts-adapter.js';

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
  assert.equal(codeOf(() => validateCriteria({ opportunityType: 'gig' })), 'INVALID_ALERT');
  assert.equal(codeOf(() => validateCriteria({ canApplyFrom: 'ZZ' })), 'INVALID_COUNTRY');
  assert.equal(codeOf(() => validateCriteria({ isVisaSponsoredOnly: 'yes' })), 'INVALID_ALERT');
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
    buildKeywordMatcher(criteria({ keywords }).keywords)({ JobTitle, autoTags: { techStack } }));
  assert.equal(matches('software engineer', 'Sales Engineer'), false);
  assert.equal(matches('software engineer', 'Software Engineering Intern'), true);
  assert.equal(matches('designer, react developer', 'Frontend Developer', ['React']), true);
  assert.equal(matches('java', 'JavaScript Developer'), false);
  assert.equal(matches('c++', 'C++ Developer'), true);
  assert.equal(matches('ai', 'Maintenance Technician'), false);
  assert.equal(matches('interns', 'Marketing Internship'), true);
});

test('missing or unsettled job facts read as unknown, never as a yes or a no', () => {
  const unknown = {
    countryCodes: [], workMode: null, isRemote: null, whoCanApply: null, whoCanApplyQuote: null, offersVisa: null,
    visaQuote: null, isEntryLevel: null, entryLevelQuote: null, opportunityType: null, closesAt: null, closesAtQuote: null,
  };
  assert.deepEqual(readJobFacts({}), unknown);
  // The older guesses on the same job must not answer for a fact that is unknown.
  assert.deepEqual(readJobFacts({
    places: [{ countryCode: null, city: 'Cambridge' }], countryCode: null, Location: 'Cambridge', AllLocations: ['Pune'],
    workMode: 'unknown', IsRemote: true, WorkplaceType: 'remote', applyScope: 'unknown', applyCountryCodes: [],
    visaSponsorship: 'unknown', entryLevel: 'unknown', isEntryLevel: true, autoTags: { experienceBand: 'Fresher (0-1y)' },
    closesAt: null,
  }), unknown);
  assert.equal(readClosesAt({ closesAt: 'soon' }), null);
  assert.equal(toCountryCode('India'), 'IN');
});

test('the facts the jobs pipeline stores are used', () => {
  const closesAt = new Date('2027-01-15T23:59:59Z');
  assert.deepEqual(readJobFacts({
    places: [{ countryCode: 'GB', city: 'London' }, { countryCode: 'IN', city: 'Pune' }], countryCode: 'GB',
    workMode: 'on-site', IsRemote: true, applyScope: 'countries', applyCountryCodes: ['GB'], applyQuote: 'UK only',
    visaSponsorship: 'yes', visaSponsorshipQuote: 'We sponsor', entryLevel: 'no', entryLevelQuote: '5+ years', isEntryLevel: true,
    opportunityType: 'research', closesAt, closesAtQuote: 'Apply by 15 January 2027',
  }), {
    countryCodes: ['GB', 'IN'], workMode: 'on-site', isRemote: false, whoCanApply: ['GB'], whoCanApplyQuote: 'UK only',
    offersVisa: true, visaQuote: 'We sponsor', isEntryLevel: false, entryLevelQuote: '5+ years', opportunityType: 'research',
    closesAt, closesAtQuote: 'Apply by 15 January 2027',
  });
  assert.equal(readJobFacts({ applyScope: 'worldwide' }).whoCanApply, 'worldwide');
});

test('a job posted here is read from what the employer filled in', () => {
  const facts = readJobFacts({ location: 'Pune, India', workplaceType: 'hybrid', applicationDeadline: new Date('2027-02-01') });
  assert.deepEqual([facts.countryCodes, facts.workMode, facts.isRemote, facts.isEntryLevel], [['IN'], 'hybrid', false, null]);
  assert.equal(facts.closesAt.toISOString().slice(0, 10), '2027-02-01');
});

test('an alert email states only what the posting says', () => {
  assert.equal(describeStatedFacts({ workMode: 'unknown', visaSponsorship: 'unknown', entryLevel: 'unknown', opportunityType: 'job' }), null);
  assert.equal(describeStatedFacts({
    opportunityType: 'internship', workMode: 'remote', entryLevel: 'yes', visaSponsorship: 'no', applyScope: 'countries',
    applyCountryCodes: ['IN'], closesAt: new Date('2027-01-15T23:59:59Z'),
  }), 'Internship · Remote · Entry level · No visa sponsorship · Only for people in India · Closes 15 January 2027');
  assert.equal(describeStatedFacts({ entryLevel: 'no', applyScope: 'worldwide' }), 'Open to people in any country');
});
