// FILE: tests/services/hiring-email-reader.test.js
// Which published addresses may be stored. Sentences are from real postings, names changed.
import '../_helpers/test-db.js'; // MUST be first: sets the environment, nothing connects
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readHiringEmails } from '../../src/services/explore/hiring-email-reader.js';
import { readClosedPaths, findHiringPages, readCompanySite } from '../../src/services/explore/company-site-reader.js';
import { describeHiringTrend } from '../../src/services/explore/hiring-trend.js';
import { calculatePercentile } from '../../src/services/explore/salary-service.js';

const ACME = { companyName: 'Acme Labs' };
const readAddresses = (text, company = ACME) => readHiringEmails(text, company).map((hit) => hit.email);

test('keeps a role address of the company, with the words around it', () => {
  assert.deepEqual(readHiringEmails("<p>If you're keen to know more, please reach out to us at – Jobs@acme.com.au</p>", ACME), [
    { email: 'jobs@acme.com.au', quote: "If you're keen to know more, please reach out to us at – Jobs@acme.com.au" },
  ]);
  assert.deepEqual(readAddresses('Send your CV to careers.india@acmelabs.io or recruitment@acme.co.uk.'), ['careers.india@acmelabs.io', 'recruitment@acme.co.uk']);
  assert.deepEqual(readAddresses('<a class="x" href="mailto:careers@acme.com?subject=Hi">Write to us</a>'), ['careers@acme.com']);
});

test('never keeps a person, whatever the sentence says', () => {
  for (const address of ['tina.example@acme.com', 'tina@acme.com', 'hr.tina@acme.com', 'tina.hr@acme.com', 'tina-careers@acme.com']) {
    assert.deepEqual(readAddresses(`Send your CV to ${address}`), [], address);
  }
});

test('leaves out addresses that are not for applying', () => {
  for (const sentence of [
    'If you require a reasonable accommodation to apply for a job, please contact us at hr@acme.com.',
    'If you have questions about how AI is used in this process, contact hr@acme.com.',
    'Asked for money? Report it immediately to careers@acme.com.',
    'For your personal data rights write to recruitment@acme.com.',
  ]) assert.deepEqual(readAddresses(sentence), [], sentence);
  assert.deepEqual(readAddresses('<p>We offer accommodations for disabilities.</p><p>Contact careers@acme.com.</p>'), [], 'the sentence before counts');
  assert.deepEqual(readAddresses('Questions? info@acme.com, support@acme.com'), []);
});

test('leaves out other domains: agencies, free mail and look-alikes', () => {
  assert.deepEqual(readAddresses('Apply: jobs@staffing.com, acmejobs@gmail.com, jobs@gmail.com, careers@notacme.com'), []);
  assert.deepEqual(readAddresses('Apply: jobs@tryacme.dev', { companyName: 'Acme', websiteHost: 'tryacme.dev' }), ['jobs@tryacme.dev']);
});

test('robots.txt and same-site links decide which pages are read', async () => {
  assert.deepEqual(readClosedPaths('User-agent: Googlebot\nDisallow: /a\n\nUser-agent: X\nUser-agent: *\nDisallow: /careers # no\nDisallow:\nAllow: /b'), ['/careers']);
  const home = '<a href="/careers">Careers</a> <a href="https://jobs.example/acme">Jobs</a> <a href="/about">About</a> <a href="/team">Join us</a> <a href="/contact">Contact</a>';
  assert.deepEqual(findHiringPages(home, 'https://www.acme.com/'), ['https://www.acme.com/careers', 'https://www.acme.com/team']);

  const pages = { '/robots.txt': 'User-agent: *\nDisallow: /team', '/': home, '/careers': 'Write to jobs@acme.com', '/team': 'Write to careers@acme.com' };
  const requested = [];
  const request = async (url) => { const { pathname } = new URL(url); requested.push(pathname); return pages[pathname]; };
  const hits = await readCompanySite({ name: 'Acme', website: 'https://www.acme.com' }, { request, wait: async () => {} });
  assert.deepEqual(hits.map((hit) => [hit.email, hit.sourceUrl]), [['jobs@acme.com', 'https://www.acme.com/careers']]);
  assert.deepEqual(requested, ['/robots.txt', '/', '/careers']);
  for (const website of ['http://127.0.0.1/', 'http://localhost:3000', '', 'not a link']) {
    assert.deepEqual(await readCompanySite({ name: 'Acme', website }, { request: () => assert.fail('must not be requested') }), []);
  }
});

test('the hiring trend is unknown until the board has been watched for eight weeks', () => {
  const now = new Date('2026-12-30T00:00:00Z');
  const rows = [{ _id: 0, newJobs: 6 }, { _id: 3, newJobs: 2 }, { _id: 4, newJobs: 1 }, { _id: 7, newJobs: 2 }];
  const long = new Date('2026-01-01');
  const trend = describeHiringTrend(rows, long, now);
  assert.equal(trend.direction, 'growing');
  assert.deepEqual([trend.newJobsLast4Weeks, trend.newJobsPrevious4Weeks], [8, 3]);
  assert.deepEqual(trend.weeks.map((week) => week.newJobs), [2, 0, 0, 1, 2, 0, 0, 6]);
  assert.equal(describeHiringTrend(rows, new Date('2026-12-20'), now).direction, 'unknown');
  assert.equal(describeHiringTrend([{ _id: 1, newJobs: 1 }], long, now).direction, 'steady', 'one job is not a trend');
  assert.equal(describeHiringTrend([{ _id: 5, newJobs: 9 }], long, now).direction, 'slowing');
});

test('percentiles', () => {
  assert.equal(calculatePercentile([30, 10, 20], 0.5), 20);
  assert.equal(calculatePercentile([10, 20, 30, 40], 0.25), 18);
  assert.equal(calculatePercentile([10], 0.75), 10);
});
