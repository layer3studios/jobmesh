// The match rules: blockers, skill counts and the check that stops invented facts.
import '../../_helpers/test-db.js'; // sets env before env.js loads; no database is used
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toJobSummary } from '../../../src/services/shared/job-summary-helpers.js';
import { readApplicantFacts, runBlockerChecks } from '../../../src/services/seeker/match/blocker-helpers.js';
import { compareSkills } from '../../../src/services/seeker/match/skill-match-helpers.js';
import { findInventedFacts } from '../../../src/services/seeker/match/resume-fact-check-helpers.js';
import { listResumeLines } from '../../../src/services/seeker/match/resume-fix-service.js';

const PROFILE = {
  skills: [{ name: 'React.js' }, { name: 'Python' }], totalExperienceYears: 0,
  experience: [], projects: [{ name: 'Shop', description: 'Wrote REST APIs with NodeJS', technologies: ['MongoDB'] }],
  education: [{ degree: 'B.Tech', field: 'CSE', institution: 'NIT Trichy' }],
};
const statusOf = (jobFields, countryCodes = ['IN'], profile = PROFILE) => {
  const checks = runBlockerChecks(toJobSummary({ _id: '1', JobTitle: 'Dev', ...jobFields }), readApplicantFacts(profile, countryCodes));
  return Object.fromEntries(checks.map((check) => [check.type, check.status]));
};

test('scraped and employer-posted jobs both say whether they are open', () => {
  const isOpen = (fields) => toJobSummary({ _id: '1', ...fields }).isOpen;
  assert.deepEqual([isOpen({ Status: 'active' }), isOpen({ Status: 'expired' })], [true, false]);
  assert.deepEqual([isOpen({ status: 'active' }), isOpen({ status: 'closed' })], [true, false]);
});

test('country and visa: blocked only when the job itself says so', () => {
  assert.equal(statusOf({ countryCode: 'IN' }).country, 'ok');
  assert.equal(statusOf({ countryCode: 'IN' }).visa, 'ok');
  assert.deepEqual([statusOf({ countryCode: 'DE' }).country, statusOf({ countryCode: 'DE' }).visa], ['check', 'check']);
  assert.equal(statusOf({ countryCode: 'DE', visaSponsorship: 'no' }).visa, 'blocked');
  assert.equal(statusOf({ countryCode: 'DE', visaSponsorship: 'yes' }).visa, 'ok');
  assert.equal(statusOf({ countryCode: 'US', applyScope: 'countries', applyCountryCodes: ['US'] }).country, 'blocked');
  assert.equal(statusOf({ countryCode: 'US', applyScope: 'worldwide' }).country, 'ok');
  assert.equal(statusOf({ countryCode: 'US', applyScope: 'worldwide' }).visa, 'check', 'anyone may apply, but the job is in the US');
  assert.equal(statusOf({ countryCode: 'US', applyScope: 'worldwide', workMode: 'remote' }).visa, 'ok');
  assert.equal(statusOf({ countryCode: 'DE', visaSponsorship: 'unknown' }).visa, 'check');
  assert.equal(statusOf({ Location: 'Remote' }).country, 'unknown');
  assert.equal(statusOf({ countryCode: 'DE' }, []).country, 'check');
});

test('experience: far short is blocked, one year short is worth a look', () => {
  const years = (text) => statusOf({ DescriptionPlain: text }).experience;
  assert.equal(years('You need 5+ years of experience in Java'), 'blocked');
  assert.equal(years('At least 1 year of experience'), 'check');
  assert.equal(years('0-1 years of experience'), 'ok');
  assert.equal(years('We have served banks for 30 years. Bring experience.'), 'unknown');
  assert.equal(years('A friendly team'), 'unknown');
  assert.equal(statusOf({ parsedRequirements: { min_experience_years: 3 } }).experience, 'blocked');
  assert.equal(statusOf({ entryLevel: 'yes' }).experience, 'ok');
  assert.equal(statusOf({ entryLevel: 'no' }).experience, 'check');
  assert.equal(statusOf({ entryLevel: 'no' }, ['IN'], { ...PROFILE, totalExperienceYears: 6 }).experience, 'unknown');
  assert.equal(statusOf({ entryLevel: 'unknown', isEntryLevel: true }).experience, 'unknown');
});

test('degree: the lowest accepted degree counts, and "or equivalent" is not a block', () => {
  const degree = (required_education) => statusOf({ parsedRequirements: { required_education } }).degree;
  assert.equal(degree("Bachelor's or Master's in CS"), 'ok');
  assert.equal(degree('PhD in Physics'), 'blocked');
  assert.equal(degree('Masters degree preferred'), 'check');
  assert.equal(degree(null), 'unknown');
});

test('skills are counted across spellings, projects and sentences', () => {
  const job = toJobSummary({
    _id: '1', JobTitle: 'Dev',
    parsedRequirements: {
      required_skills: ['ReactJS', 'react', 'Node', 'Mongo', 'Kubernetes', 'REST API', 'Good knowledge of Python and React'],
      preferred_skills: ['Docker'],
    },
  });
  const skills = compareSkills(job, PROFILE);
  assert.equal(skills.label, '5 of 6 skills');
  assert.deepEqual(skills.missing, ['Kubernetes']);
  assert.deepEqual(skills.niceToHave.missing, ['Docker']);
  assert.equal(compareSkills(toJobSummary({ _id: '1', JobTitle: 'Chef' }), PROFILE).label, null);
});

test('a rewrite may change words but not facts', () => {
  const source = 'Responsible for writing APIs for the shop in Node.js\nShop, MongoDB';
  const isSafe = (rewrite) => findInventedFacts(rewrite, source).length === 0;
  assert.equal(isSafe('Wrote the Node.js APIs for the shop'), true);
  assert.equal(isSafe('Built Node.js APIs for the shop with MongoDB'), true);
  for (const invented of [
    'Wrote 12 Node.js APIs for the shop', 'Wrote Node.js APIs, cutting load time by half', 'Led the Node.js API team',
    'Wrote Node.js and Kubernetes APIs', 'Wrote Node.js APIs for Amazon', 'Improved the Node.js APIs',
    'Wrote dozens of Node.js APIs', 'Wrote award-winning Node.js APIs', 'Wrote production APIs in Node.js',
  ]) assert.equal(isSafe(invented), false, invented);
  assert.equal(findInventedFacts('Headed the design club', 'Led the design club').length, 0);
});

test('weak lines are found by rule', () => {
  const lines = listResumeLines({
    experience: [{ title: 'Intern', company: 'Acme', responsibilities: ['Responsible for the billing page', 'Fixed 14 bugs in checkout'] }],
  });
  assert.deepEqual(lines.map((line) => line.issues.map((issue) => issue.code)), [['WEAK_OPENING', 'NO_NUMBER'], []]);
});
