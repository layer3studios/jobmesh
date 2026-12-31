// FILE: tests/core/job-facts.test.js
// The rules that read facts from a posting. Most sentences come from real postings; each
// answer must bring its proof, and anything unclear must stay "unknown".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJobFacts, getListedDate } from '../../src/core/jobFacts/index.js';
import { detectPostingLanguage, isEnglishPosting } from '../../src/core/jobFacts/language.js';

const factsOf = (description, fields = {}) => readJobFacts({ JobTitle: 'Software Engineer', Location: 'Pune, India', Description: `<p>${description}</p>`, ...fields });
/** Every sentence must give the answer, and prove it with its own words. */
function check(name, answers, fields) {
  for (const [sentence, answer] of Object.entries(answers)) {
    const facts = factsOf(sentence, fields);
    assert.equal(facts[name], answer, sentence);
    const quote = facts[`${name === 'applyScope' ? 'apply' : name}Quote`];
    if (answer === 'unknown') assert.equal(quote, null, sentence);
    else assert.ok(sentence.includes(quote) || Object.values(fields ?? {}).some((value) => String(value).includes(quote)), `${sentence} → ${quote}`);
  }
}

test('visa sponsorship', () => check('visaSponsorship', {
  'Please note we are unable to provide relocation or visa sponsorship for this position.': 'no',
  'Right to work in Australia without sponsorship': 'no',
  'Legally authorized to work in the EU without sponsorship.': 'no',
  'Visa sponsorship is available for exceptional candidates willing to relocate.': 'yes',
  'We sponsor visas for this role.': 'yes',
  'Will you now or in the future require sponsorship for a visa?': 'unknown',
  'We may sponsor visas on a case-by-case basis.': 'unknown',
  'You will organise the sponsorship of our events.': 'unknown',
  'Visa Sponsorship': 'unknown',
  'We build payment software for Visa and Mastercard.': 'unknown',
}));

test('entry-level', () => check('entryLevel', {
  '0-2 years of experience in Java.': 'yes',
  '1 to 3 years of relevant experience.': 'yes',
  'No prior experience required.': 'yes',
  '5+ years of experience writing production code.': 'no',
  'At least 2 years of experience with React.': 'no',
  'Our company has 20 years of experience in banking.': 'unknown',
  '3+ years of experience with Go is a plus.': 'unknown',
  'You will mentor fresh graduates.': 'unknown',
}));

test('entry-level from the title, and from what the source says', () => {
  const entryLevelOf = (JobTitle, fields) => factsOf('Build software.', { JobTitle, ...fields }).entryLevel;
  assert.deepEqual(['Software Engineer Intern', 'Junior Developer', 'Senior Engineer', 'Tech Lead', 'Member of Technical Staff'].map((title) => entryLevelOf(title)),
    ['yes', 'yes', 'no', 'no', 'unknown']);
  assert.equal(entryLevelOf('Engineer', { sourceSeniority: 'entry_level' }), 'yes');
  assert.equal(factsOf('5+ years of experience.', { JobTitle: 'Junior Developer' }).entryLevel, 'no', 'the years asked for win');
});

test('work mode', () => {
  const nowhere = { Location: 'Pune, India', WorkplaceType: null };
  check('workMode', {
    'We use a hybrid work model of 3 days in the office per week.': 'hybrid',
    'This is an in-office role.': 'on-site',
    'This is a fully remote position.': 'remote',
    'This role is not remote.': 'unknown',
    'You will support remote customers.': 'unknown',
  }, nowhere);
  assert.equal(factsOf('Build.', { WorkplaceType: 'on-site', ATSPlatform: 'greenhouse' }).workMode, 'unknown', 'old Greenhouse rows guessed on-site');
  assert.equal(factsOf('Build.', { Location: 'Remote - India' }).workMode, 'remote');
});

test('who can apply', () => {
  const scopeOf = (sentence, fields) => { const facts = factsOf(sentence, fields); return [facts.applyScope, facts.applyCountryCodes.join()]; };
  assert.deepEqual(scopeOf('Must be based in Germany with willingness to travel.'), ['countries', 'DE']);
  assert.deepEqual(scopeOf('You are authorized to work in the US or Canada.'), ['countries', 'CA,US']);
  assert.deepEqual(scopeOf('U.S. citizenship required.'), ['countries', 'US']);
  assert.deepEqual(scopeOf('We accept candidates from all over the world.'), ['worldwide', '']);
  assert.deepEqual(scopeOf('Our customers are based all over the world.'), ['unknown', '']);
  assert.deepEqual(scopeOf('Work from anywhere for 4 weeks a year.'), ['unknown', '']);
  assert.deepEqual(scopeOf('Teams work together in real time from anywhere in the world.'), ['unknown', '']);
  assert.deepEqual(scopeOf('Contact us to apply.'), ['unknown', ''], 'an office in Pune does not say who may apply');
  assert.deepEqual(scopeOf('Build.', { Location: 'Remote - Germany' }), ['countries', 'DE']);
  assert.deepEqual(scopeOf('Build.', { Location: 'Remote (Worldwide)' }), ['worldwide', '']);
  assert.deepEqual(scopeOf('Build.', { Location: 'Berlin', WorkplaceType: 'remote', JobTitle: 'Engineer (100% Remote, Worldwide)' }), ['worldwide', '']);
  assert.deepEqual(scopeOf('Build.', { JobTitle: 'Head of Worldwide Sales' }), ['unknown', '']);
});

test('places: the main one is in a covered country, and an unclear city has no country', () => {
  const facts = factsOf('Build.', { Location: 'San Francisco', AllLocations: ['San Francisco', 'Pune'] });
  assert.deepEqual([facts.countryCode, facts.city, facts.locationQuote, facts.places.length], ['IN', 'Pune', 'Pune', 2]);
  assert.deepEqual(factsOf('Build.', { Location: 'Cambridge' }).places, [{ countryCode: null, city: 'Cambridge' }]);
});

test('pay: only when stated, always per year, and "$" is the dollar of the job’s country', () => {
  const payOf = (sentence, Location) => { const facts = factsOf(sentence, { Location }); return facts.payCurrency && [facts.payCurrency, facts.payYearlyMinimum, facts.payYearlyMaximum]; };
  assert.deepEqual(payOf('The base salary is $120,000 - $150,000 per year.', 'Austin, TX'), ['USD', 120_000, 150_000]);
  assert.deepEqual(payOf('The base salary is $120,000 - $150,000 per year.', 'Sydney, Australia'), ['AUD', 120_000, 150_000]);
  assert.equal(payOf('The base salary is $120,000 - $150,000 per year.', 'Remote'), null);
  assert.deepEqual(payOf('Salary: ₹6 - 9 LPA', 'Pune'), ['INR', 600_000, 900_000]);
  assert.deepEqual(payOf('Pay: £15 - £18 per hour', 'London, UK'), ['GBP', 31_200, 37_440]);
  assert.equal(payOf('We raised $50,000,000 in funding per year.', 'Austin, TX'), null);
  assert.equal(payOf('Referral bonus of $5,000 per year.', 'Austin, TX'), null);
});

test('job type', () => {
  const typeOf = (JobTitle, ContractType) => factsOf('Build.', { JobTitle, ContractType }).opportunityType;
  assert.deepEqual([typeOf('Software Engineer'), typeOf('Software Intern'), typeOf('Engineer', 'Internship'), typeOf('Software Apprentice'),
    typeOf('Postdoctoral Researcher'), typeOf('Research Intern'), typeOf('Internal Tools Engineer')],
  ['job', 'internship', 'internship', 'apprenticeship', 'research', 'internship', 'job']);
});

test('language is decided by the text, and by the source only when the text is too short', () => {
  const english = 'You will work with our team on the software that our customers use, and you are responsible for the quality of what we ship to them.';
  const german = 'Du arbeitest mit unserem Team an der Software und bist für die Qualität der Produkte und den Kontakt zu unseren Kunden zuständig, die wir betreuen.';
  assert.equal(detectPostingLanguage('Engineer (m/w/d)', english), 'english');
  assert.equal(detectPostingLanguage('Software Engineer', german), 'other');
  assert.equal(detectPostingLanguage('ソフトウェアエンジニア', english), 'other');
  assert.deepEqual([isEnglishPosting('Engineer', 'Build.', 'de'), isEnglishPosting('Engineer', 'Build.', 'en-GB'), isEnglishPosting('Engineer', 'Build.')], [false, true, true]);
});

test('the sort date is never in the future', () => {
  const now = new Date('2026-12-30');
  assert.deepEqual(getListedDate({ PostedDate: '2027-01-10' }, now), now);
  assert.deepEqual(getListedDate({ createdAt: '2026-12-01' }, now), new Date('2026-12-01'));
});

test('closing date: a full date next to the words, or the source\'s own field', () => {
  const closesOn = (sentence, fields) => factsOf(sentence, { PostedDate: '2026-12-01', ...fields }).closesAt?.toISOString().slice(0, 10) ?? null;
  for (const [sentence, day] of Object.entries({
    'Apply by 15 January 2027.': '2027-01-15',
    'Application deadline: January 5th, 2027': '2027-01-05',
    'Applications close on 2027-02-28.': '2027-02-28',
    'The last date to apply is 1st of Feb 2027.': '2027-02-01',
    'Applications will be accepted until March 3, 2027.': '2027-03-03',
    'Applications will be accepted until at least January 10, 2027.': null, // the earliest day, not the day
    'Apply by 01/02/2027.': null, // two different days
    'Apply by 15 January.': null,
    'Apply by 31 February 2027.': null,
    'Application deadline: 15 January 2025': null, // from an earlier round
    'You will help teams meet deadlines. The role starts on 15 January 2027.': null,
    'Apply today to join a team that has been building payment software since the launch on 15 January 2027.': null,
  })) assert.equal(closesOn(sentence), day, sentence);
  assert.equal(closesOn('Apply by 15 January 2027.</p><p>Applications close on 20 January 2027.'), null, 'it names two days');
  assert.equal(closesOn('Build.', { sourceClosingDate: '2027-01-05T23:45:00-05:00' }), '2027-01-05');
  assert.equal(factsOf('Apply by 15 January 2027.', { PostedDate: '2026-12-01' }).closesAtQuote, 'Apply by 15 January 2027.');
});
