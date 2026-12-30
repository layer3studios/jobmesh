// Saved-search and reminder routes, and the public unsubscribe link.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

import { closeTestDb } from '../_helpers/test-db.js';
import {
  dropSeekerCollections, insertSeeker, insertJob, cookieFor, buildSeekerApp,
} from '../_helpers/seeker-fixtures.js';
import alertRouter from '../../src/api/seeker/seeker-alert-routes.js';
import { registerRoutes } from '../../src/register-routes.js';
import { createEmailUnsubscribeRouter } from '../../src/api/public/email-unsubscribe-routes.js';
import { createUnsubscribeToken } from '../../src/services/email/unsubscribe-token-helpers.js';
import { getAlertForUser } from '../../src/models/seeker/job-alert-model.js';

const BODY = { criteria: { keywords: 'react', countryCode: 'IN' }, timezoneId: 'Asia/Kolkata' };
const app = buildSeekerApp('/alerts', alertRouter);
const publicApp = express().use('/email', createEmailUnsubscribeRouter());

const call = (method, path, user, body) => {
  const pending = request(app)[method](`/alerts${path}`);
  if (user) pending.set('Cookie', cookieFor(user));
  return body === undefined ? pending : pending.send(body);
};

beforeEach(async () => { await dropSeekerCollections(); });
after(async () => { await dropSeekerCollections(); await closeTestDb(); });

test('every route needs a login', async () => {
  for (const [method, path] of [['get', '/'], ['post', '/'], ['post', '/preview'], ['get', '/reminder-settings']]) {
    assert.equal((await call(method, path, null)).status, 401);
  }
});

test('create, read, turn on, change and delete an alert', async () => {
  const user = await insertSeeker();
  const created = await call('post', '/', user, BODY);
  assert.equal(created.status, 201);
  assert.equal(created.body.data.isEnabled, false);
  assert.equal(created.body.data.nextRunAt, null);

  const path = `/${created.body.data.id}`;
  const enabled = await call('patch', path, user, { isEnabled: true });
  assert.ok(new Date(enabled.body.data.nextRunAt) > new Date());
  const changed = await call('patch', path, user, { criteria: { city: 'Pune' } });
  assert.deepEqual(
    [changed.body.data.criteria.city, changed.body.data.criteria.keywords, changed.body.data.isEnabled],
    ['Pune', 'react', true],
  );
  assert.equal((await call('get', '/', user)).body.data.length, 1);
  assert.equal((await call('delete', path, user)).status, 200);
  assert.equal((await call('get', path, user)).status, 404);
});

test('another user cannot read, change or delete it', async () => {
  const owner = await insertSeeker();
  const stranger = await insertSeeker();
  const path = `/${(await call('post', '/', owner, BODY)).body.data.id}`;
  for (const [method, body] of [['get'], ['patch', { isEnabled: true }], ['delete']]) {
    assert.equal((await call(method, path, stranger, body)).status, 404);
  }
  assert.deepEqual((await call('get', '/', stranger)).body.data, []);
  assert.equal((await call('get', '/not-an-id', owner)).status, 404);
});

test('a user can save ten alerts and no more', async () => {
  const user = await insertSeeker();
  for (let index = 0; index < 10; index += 1) {
    assert.equal((await call('post', '/', user, { ...BODY, criteria: { keywords: `skill ${index}` } })).status, 201);
  }
  const refused = await call('post', '/', user, BODY);
  assert.deepEqual([refused.status, refused.body.code], [409, 'ALERT_LIMIT_REACHED']);
});

test('preview shows what the search finds without saving it', async () => {
  const user = await insertSeeker();
  await insertJob();
  await insertJob({ Location: 'Berlin, Germany' });
  const { body } = await call('post', '/preview', user, { criteria: { countryCode: 'IN' } });
  assert.equal(body.data.matchCount, 1);
  assert.equal(body.data.jobs[0].title, 'React Developer');
  assert.deepEqual((await call('get', '/', user)).body.data, []);
});

test('reminders are off by default and need a time zone to turn on', async () => {
  const user = await insertSeeker();
  assert.deepEqual((await call('get', '/reminder-settings', user)).body.data, {
    hasClosingSoonReminders: false, hasFollowUpReminders: false, timezoneId: null,
  });
  const refused = await call('put', '/reminder-settings', user, { hasFollowUpReminders: true });
  assert.equal(refused.body.code, 'INVALID_TIMEZONE');
  const saved = await call('put', '/reminder-settings', user, { hasFollowUpReminders: true, timezoneId: 'Europe/Berlin' });
  assert.equal(saved.body.data.hasFollowUpReminders, true);
});

test('opening the link changes nothing; pressing the button, or Gmail\'s, unsubscribes', async () => {
  const user = await insertSeeker();
  const { id } = (await call('post', '/', user, { ...BODY, isEnabled: true })).body.data;
  const token = createUnsubscribeToken({ userId: user._id, scope: 'all' });
  const isEnabled = async () => (await getAlertForUser(user._id, id)).isEnabled;

  const page = await request(publicApp).get('/email/unsubscribe').query({ token });
  assert.equal(page.status, 200);
  assert.match(page.text, /<form method="post">/);
  assert.equal(await isEnabled(), true);

  const oneClick = await request(publicApp).post('/email/unsubscribe').query({ token })
    .type('form').send('List-Unsubscribe=One-Click');
  assert.equal(oneClick.status, 200);
  assert.equal(await isEnabled(), false);
});

test('the page\'s button works through the whole app, CORS included', async () => {
  const user = await insertSeeker();
  const wholeApp = express();
  registerRoutes(wholeApp);
  const token = createUnsubscribeToken({ userId: user._id, scope: 'all' });
  const page = await request(wholeApp).get('/api/public/email/unsubscribe').query({ token });
  assert.equal(page.headers['referrer-policy'], 'same-origin'); // "no-referrer" would send Origin: null
  const pressed = await request(wholeApp).post('/api/public/email/unsubscribe').query({ token })
    .set('Origin', 'https://api.jobmesh.in').type('form').send('');
  assert.equal(pressed.status, 200);
});

test('a forged or edited link does nothing', async () => {
  const user = await insertSeeker();
  const { id } = (await call('post', '/', user, { ...BODY, isEnabled: true })).body.data;
  const [, signature] = createUnsubscribeToken({ userId: user._id, scope: 'alert', alertId: 'x' }).split('.');
  const payload = Buffer.from(JSON.stringify({ userId: String(user._id), scope: 'all' })).toString('base64url');
  for (const token of [`${payload}.${signature}`, `${payload}.`, 'nonsense', '']) {
    assert.equal((await request(publicApp).post('/email/unsubscribe').query({ token })).status, 400);
  }
  assert.equal((await getAlertForUser(user._id, id)).isEnabled, true);
});
