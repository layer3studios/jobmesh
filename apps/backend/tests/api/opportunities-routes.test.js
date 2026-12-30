// FILE: tests/api/opportunities-routes.test.js
// The curated opportunities: who may change them, what is refused, and what visitors see.
import { connectTestDb, closeTestDb, dropCollections } from '../_helpers/test-db.js'; // MUST be first
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

const { errorHandler } = await import('../../src/middleware/error-handler-middleware.js');
const { adminOpportunitiesRouter } = await import('../../src/api/admin/opportunities-routes.js');
const { publicOpportunitiesRouter } = await import('../../src/api/public/public-opportunities-routes.js');
const { ensureOpportunityIndexes } = await import('../../src/models/explore/opportunity-model.js');
const { seedOpportunities } = await import('../../src/tasks/seed-opportunities-script.js');
const { AUDIT_EVENTS } = await import('../../src/models/dpdp/dpdp-constants.js');

const COLLECTIONS = ['opportunities', 'audit_log'];
const VALID = {
  title: 'Summer research', organization: 'Example University', kind: 'research-programme', opportunityType: 'research',
  officialUrl: 'https://example.edu/summer', summary: 'Two months in a lab.', eligibility: 'Undergraduates.', countryCodes: ['ch'],
};
let database;

const app = express();
app.use(express.json());
// Stands in for requireAdmin, which register-routes.js puts in front of this router.
app.use('/admin', (req, _res, next) => { req.adminUser = { adminUserId: 'a1' }; next(); }, adminOpportunitiesRouter);
app.use('/public', publicOpportunitiesRouter);
app.use(errorHandler);

const add = async (changes = {}) => (await request(app).post('/admin').send({ ...VALID, ...changes }).expect(201)).body.data.opportunity;
const listPublic = async (query = '') => (await request(app).get(`/public${query}`).expect(200)).body.data.opportunities;

before(async () => { database = await connectTestDb(); });
beforeEach(async () => { await dropCollections(...COLLECTIONS); await ensureOpportunityIndexes(); });
after(async () => { await dropCollections(...COLLECTIONS); await closeTestDb(); });

test('an admin adds an opportunity, visitors see it, and the audit log records it', async () => {
  const added = await add({ deadlineAt: '2099-02-01' });
  assert.deepEqual(added.countryCodes, ['CH']);
  assert.equal(added.deadlineAt, '2099-02-01T23:59:59.000Z', 'a day alone means the end of that day');
  assert.equal(added.applyScope, 'unknown', 'who may apply is not guessed');
  assert.ok(added.lastCheckedAt);

  const [listed] = await listPublic();
  assert.equal(listed.title, VALID.title);
  assert.equal('createdBy' in listed, false);
  const [entry] = await database.collection('audit_log').find().toArray();
  assert.equal(entry.event, AUDIT_EVENTS.OPPORTUNITY_CREATED);
});

test('missing and wrong fields are refused by name', async () => {
  const { body } = await request(app).post('/admin').send({
    ...VALID, title: '', officialUrl: 'http://example.edu', deadlineAt: 'soon', countryCodes: ['Switzerland'], applyScope: 'countries',
  }).expect(400);
  assert.deepEqual(Object.keys(body.details).sort(), ['applyCountryCodes', 'countryCodes', 'deadlineAt', 'officialUrl', 'title']);
  await request(app).post('/admin').send({ ...VALID, officialUrl: 'javascript:alert(1)' }).expect(400);
});

test('the same official link cannot be listed twice', async () => {
  await add();
  const other = await add({ officialUrl: 'https://example.edu/winter' });
  await request(app).post('/admin').send(VALID).expect(400);
  await request(app).patch(`/admin/${other._id}`).send({ officialUrl: VALID.officialUrl }).expect(400);
});

test('an edit changes only the fields sent, and an unknown id is a 404', async () => {
  const added = await add({ deadlineAt: '2099-02-01' });
  const { body } = await request(app).patch(`/admin/${added._id}`).send({ deadlineAt: null, deadlineNote: 'Open all year' }).expect(200);
  assert.equal(body.data.opportunity.deadlineAt, null);
  assert.equal(body.data.opportunity.title, VALID.title);
  await request(app).patch(`/admin/${added._id}`).send({ status: 'open' }).expect(400); // not a field: use expire / reopen
  await request(app).patch('/admin/64b000000000000000000000').send({ title: 'x' }).expect(404);
  await request(app).post('/admin/not-an-id/expire').expect(404);
});

test('expired and past-deadline entries are hidden, and can be opened again', async () => {
  const added = await add();
  await add({ officialUrl: 'https://example.edu/past', deadlineAt: '2020-01-01' });
  assert.equal((await listPublic()).length, 1);

  await request(app).post(`/admin/${added._id}/expire`).expect(200);
  assert.equal((await listPublic()).length, 0);
  assert.equal((await request(app).get('/admin?status=expired')).body.data.opportunities.length, 1);

  await request(app).post(`/admin/${added._id}/reopen`).expect(200);
  assert.equal((await listPublic()).length, 1);
});

test('visitors can filter, and the soonest deadline comes first', async () => {
  await add({ title: 'no deadline', applyScope: 'worldwide' });
  await add({ title: 'later', officialUrl: 'https://example.edu/a', deadlineAt: '2099-05-01', applyScope: 'countries', applyCountryCodes: ['IN'] });
  await add({ title: 'sooner', officialUrl: 'https://example.edu/b', deadlineAt: '2099-03-01', kind: 'fellowship', opportunityType: 'internship', countryCodes: [] });
  const titles = async (query) => (await listPublic(query)).map((opportunity) => opportunity.title);
  assert.deepEqual(await titles(''), ['sooner', 'later', 'no deadline']);
  assert.deepEqual(await titles('?applyFrom=IN'), ['later', 'no deadline']);
  assert.deepEqual(await titles('?applyFrom=US'), ['no deadline']);
  assert.deepEqual(await titles('?kind=fellowship'), ['sooner']);
  assert.deepEqual(await titles('?opportunityType=research&country=ch'), ['later', 'no deadline']);
  await request(app).get('/public?kind=other').expect(400);
  await request(app).get('/public?country=Switzerland').expect(400);
});

test('the seed file is valid, adds each entry once, and never undoes an edit', async () => {
  const dryRun = await seedOpportunities({ isDryRun: true });
  assert.equal(await database.collection('opportunities').countDocuments(), 0);
  const firstRun = await seedOpportunities();
  assert.deepEqual(firstRun, dryRun);
  assert.equal(firstRun.added, firstRun.entries);

  await database.collection('opportunities').updateMany({}, { $set: { title: 'edited by an admin' } });
  assert.equal((await seedOpportunities()).alreadyListed, firstRun.entries);
  assert.equal(await database.collection('opportunities').countDocuments({ title: 'edited by an admin' }), firstRun.entries);
});
