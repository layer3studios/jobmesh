// FILE: tests/api/explore-routes.test.js
// The explore API on a real (test) database: map, company pages, funding, YC, salaries.
import { connectTestDb, closeTestDb, dropCollections } from '../_helpers/test-db.js'; // MUST be first
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

const { errorHandler } = await import('../../src/middleware/error-handler-middleware.js');
const { publicExploreRouter } = await import('../../src/api/public/public-explore-routes.js');
const { adminFundedStartupsRouter } = await import('../../src/api/admin/funded-startups-routes.js');
const { clearJobMapCache } = await import('../../src/services/explore/job-map-service.js');
const { clearCompanyProfileCache } = await import('../../src/services/explore/company-profile-service.js');
const { clearSalaryCache } = await import('../../src/services/explore/salary-service.js');
const { ensureJobIndexes, createJobModel } = await import('../../src/models/shared/job-model.js');
const { ensureFundedStartupIndexes } = await import('../../src/models/explore/funded-startup-model.js');
const { ensureHiringEmailIndexes } = await import('../../src/models/explore/hiring-email-model.js');
const { collectFromJobPosts, collectFromCompanySites } = await import('../../src/services/explore/hiring-email-collector.js');

const COLLECTIONS = ['jobs', 'yc_companies', 'funded_startups', 'hiring_emails', 'audit_log'];
const WEEK = 7 * 86_400_000;
let database;
let jobCount = 0;

const app = express();
app.use(express.json());
app.use('/admin', (req, _res, next) => { req.adminUser = { adminUserId: 'a1' }; next(); }, adminFundedStartupsRouter);
app.use('/explore', publicExploreRouter);
app.use(errorHandler);
const read = async (path) => (await request(app).get(`/explore${path}`).expect(200)).body.data;

/** A job made the way the scraper makes one, then changed. */
function createJob(mapped = {}, changes = {}) {
  jobCount += 1;
  return {
    ...createJobModel({
      JobID: `ashby_acme_${jobCount}`, JobTitle: `Software Engineer ${jobCount}`, Company: 'Acme Labs', Location: 'Pune, India',
      ApplicationURL: `https://jobs.example/${jobCount}`, Description: '<p>Build things.</p>', PostedDate: new Date(), ...mapped,
    }, 'Ashby Jobs'),
    Status: 'active', ...changes,
  };
}
const addJobs = (...jobs) => database.collection('jobs').insertMany(jobs);
const YC_ACME = {
  slug: 'acme', name: 'Acme Labs', nameKey: 'acmelabs', ycUrl: 'https://www.ycombinator.com/companies/acme', website: 'https://acme.com',
  countryCodes: ['IN'], isHiring: true, isListed: true, status: 'Active',
  boards: [{ sourceSite: 'Ashby Jobs', name: 'acme', savedJobField: 'JobID', savedJobPrefix: 'ashby_acme_' }],
};
const ROUND = {
  companyName: 'Acme Labs', roundType: 'seed', amount: 2_500_000, currency: 'USD', announcedAt: '2026-11-03',
  sourceUrl: 'https://acme.com/blog/seed', sourceName: 'Acme Labs blog', countryCodes: ['IN'],
};

before(async () => { database = await connectTestDb(); });
beforeEach(async () => {
  await dropCollections(...COLLECTIONS);
  await Promise.all([ensureJobIndexes(), ensureFundedStartupIndexes(), ensureHiringEmailIndexes()]);
  clearJobMapCache(); clearCompanyProfileCache(); clearSalaryCache();
});
after(async () => { await dropCollections(...COLLECTIONS); await closeTestDb(); });

test('the map counts a job once per country and once per city, open jobs only', async () => {
  await addJobs(
    createJob({ Location: 'Pune, India', AllLocations: ['Pune, India', 'Bangalore, India', 'Berlin, Germany'] }),
    createJob({ JobTitle: 'Software Engineer Intern' }),
    createJob({ Location: 'Remote, India', Company: 'Other' }),
    createJob({}, { Status: 'expired' }),
    createJob({}, { adminHiddenAt: new Date() }),
  );
  const { countries } = await read('/map');
  assert.deepEqual(countries.map(({ countryCode, openJobs, entryLevelJobs }) => [countryCode, openJobs, entryLevelJobs]), [['IN', 3, 1], ['DE', 1, 0]]);
  assert.equal(countries[0].name, 'India');
  assert.ok(countries[0].latitude > 8 && countries[0].latitude < 35 && countries[0].longitude > 68 && countries[0].longitude < 97);

  const india = await read('/map?country=in');
  assert.deepEqual(india.cities.map(({ city, openJobs }) => [city, openJobs]), [['Pune', 2], ['Bengaluru', 1]]);
  assert.ok(Math.abs(india.cities[0].latitude - 18.5) < 0.3);
  assert.equal(india.jobsWithoutCity, 1);

  const pune = await read('/map?country=IN&city=Poona');
  assert.equal(pune.companyCount, 1);
  assert.deepEqual(pune.companies, [{ companyKey: 'acmelabs', companyName: 'Acme Labs', openJobs: 2, entryLevelJobs: 1 }]);
  await request(app).get('/explore/map?city=Pune').expect(400);
  await request(app).get('/explore/map?country=Indja').expect(400);
});

test('a company page joins its jobs, trend, YC entry, funding and hiring addresses', async () => {
  const now = Date.now();
  await addJobs(
    createJob({ Description: '<p>Send your CV to careers@acmelabs.com</p>' }, { scrapedAt: new Date(now - 20 * WEEK) }),
    createJob(), createJob(),
    createJob({}, { Status: 'expired', listedAt: new Date(now - 6 * WEEK) }),
  );
  await database.collection('yc_companies').insertOne({ ...YC_ACME });
  await request(app).post('/admin').send(ROUND).expect(201);
  await collectFromJobPosts();
  await collectFromCompanySites({ readSite: async () => [{ email: 'jobs@acme.com', quote: 'Write to jobs@acme.com', sourceUrl: 'https://acme.com/careers' }] });

  const { company } = await read('/companies/Acme%20Labs');
  assert.equal(company.companyKey, 'acmelabs');
  assert.equal('_id' in company, false);
  assert.deepEqual([company.openJobs, company.latestJobs.length], [3, 3]);
  assert.deepEqual([company.hiringTrend.direction, company.hiringTrend.newJobsLast4Weeks, company.hiringTrend.newJobsPrevious4Weeks], ['growing', 3, 1]);
  assert.equal(company.yc.ycUrl, YC_ACME.ycUrl);
  assert.equal(company.fundingRounds[0].amount, 2_500_000);
  assert.equal('createdBy' in company.fundingRounds[0], false);
  assert.deepEqual(company.hiringEmails.map(({ email, sourceType }) => [email, sourceType]).sort(), [['careers@acmelabs.com', 'job-post'], ['jobs@acme.com', 'company-site']]);
  await request(app).get('/explore/companies/nobody').expect(404);
});

test('a YC company with the same name but another board is not shown as this company', async () => {
  await addJobs(createJob());
  await database.collection('yc_companies').insertOne({ ...YC_ACME, boards: [] });
  await collectFromCompanySites({ readSite: async () => [{ email: 'jobs@acme.com', quote: 'x', sourceUrl: 'https://acme.com' }] });
  const { company } = await read('/companies/acmelabs');
  assert.equal(company.yc, null);
  assert.deepEqual(company.hiringEmails, []);
});

test('a site is checked once a month, and one that fails does not stop the others', async () => {
  await database.collection('yc_companies').insertMany([
    { ...YC_ACME }, { ...YC_ACME, slug: 'broken', website: 'https://broken.com' },
    { ...YC_ACME, slug: 'closed', isHiring: false }, { ...YC_ACME, slug: 'gone', isListed: false },
  ]);
  const readSite = async ({ slug }) => { if (slug === 'broken') throw new Error('HTTP 500'); return []; };
  assert.deepEqual(await collectFromCompanySites({ readSite }), { sitesRead: 1, sitesFailed: 1, saved: 0 });
  assert.deepEqual(await collectFromCompanySites({ readSite }), { sitesRead: 0, sitesFailed: 0, saved: 0 });
});

test('funding rounds: checked, listed newest first, edited and removed', async () => {
  const { body: refused } = await request(app).post('/admin').send({ ...ROUND, sourceUrl: 'https://www.crunchbase.com/x', amount: -1, announcedAt: '2099-01-01' }).expect(400);
  assert.deepEqual(Object.keys(refused.details).sort(), ['amount', 'announcedAt', 'sourceUrl']);
  const { body } = await request(app).post('/admin').send(ROUND).expect(201);
  await request(app).post('/admin').send({ ...ROUND, sourceUrl: 'https://news.example/acme' }).expect(400); // same round
  await request(app).post('/admin').send({ ...ROUND, companyName: 'Newer', announcedAt: '2026-12-01', countryCodes: ['US'] }).expect(201);
  assert.deepEqual((await read('/funded-startups')).startups.map((startup) => startup.companyName), ['Newer', 'Acme Labs']);
  assert.equal((await read('/funded-startups?country=IN')).totalStartups, 1);

  const id = body.data.startup._id;
  const { body: edited } = await request(app).patch(`/admin/${id}`).send({ companyName: 'Acme' }).expect(200);
  assert.equal(edited.data.startup.companyKey, 'acme');
  await request(app).delete(`/admin/${id}`).expect(200);
  await request(app).delete(`/admin/${id}`).expect(404);
  assert.equal(await database.collection('audit_log').countDocuments({ event: /^funded_startup_/ }), 4);
});

test('salaries come only from stated pay, need five postings, and count a repeated posting once', async () => {
  const pay = (minimum, maximum, changes = {}) => createJob({}, {
    payCurrency: 'INR', payYearlyMinimum: minimum, payYearlyMaximum: maximum, autoTags: { roleCategory: 'Backend' }, ...changes,
  });
  const repeated = { JobTitle: 'Same job' };
  await addJobs(pay(10, 20), pay(20, 30), pay(30, 40), pay(40, 50, repeated), pay(40, 50, repeated), createJob({}, { autoTags: { roleCategory: 'Backend' } }));
  assert.deepEqual((await read('/salaries')).salaries, [], 'four different postings are too few');

  await addJobs(...Array.from({ length: 5 }, (_, step) => pay(step + 1, 9, { autoTags: { roleCategory: 'Other' } })));
  await addJobs(pay(50, 60, { Status: 'expired', companyKey: 'other' }), pay(1, 2, { listedAt: new Date('2020-01-01') }));
  clearSalaryCache();
  const { salaries, minimumSampleSize } = await read('/salaries?country=IN&role=backend');
  assert.equal(minimumSampleSize, 5);
  assert.deepEqual(salaries, [{
    roleCategory: 'Backend', countryCode: 'IN', countryName: 'India', currency: 'INR',
    typicalMinimum: 30, typicalMaximum: 40, median: 35, lowerQuarter: 25, upperQuarter: 45, sampleSize: 5, companyCount: 2,
  }]);
  assert.deepEqual((await read('/salaries?country=US')).salaries, []);
  await request(app).get('/explore/salaries?entryLevel=maybe').expect(400);
});

test('YC companies can be listed, by country, hiring, and with a job board here', async () => {
  await database.collection('yc_companies').insertMany([
    { ...YC_ACME }, { ...YC_ACME, slug: 'us', name: 'US Co', countryCodes: ['US'], boards: [] }, { ...YC_ACME, slug: 'gone', isListed: false },
  ]);
  assert.equal((await read('/yc-companies')).totalCompanies, 2);
  const { companies } = await read('/yc-companies?country=IN&isHiring=true&hasJobBoard=true');
  assert.deepEqual(companies.map((company) => [company.slug, company.hasJobBoard]), [['acme', true]]);
});

test('company pages and the map are served by indexes', async () => {
  await addJobs(...Array.from({ length: 30 }, () => createJob()));
  const plan = await database.collection('jobs').find({ Status: 'active', companyKey: 'acmelabs' }).explain();
  assert.match(JSON.stringify(plan.queryPlanner.winningPlan), /"companyKey":1/);
});
