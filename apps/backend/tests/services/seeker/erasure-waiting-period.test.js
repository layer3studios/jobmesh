// The 7 days between asking for deletion and losing the account: the person can cancel,
// gets no email, and neither the nightly job nor an admin's click deletes them by accident.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

import { closeTestDb } from '../../_helpers/test-db.js';
import {
  cookieFor, createFakeSender, dropSeekerCollections, insertJob, insertSeeker,
} from '../../_helpers/seeker-fixtures.js';
import { col } from '../../../src/Db/connection.js';
import { JWT_SECRET } from '../../../src/env.js';
import { registerRoutes } from '../../../src/register-routes.js';
import { ensureContactIndexes } from '../../../src/models/public/contact-model.js';
import { ensureJobIndexes } from '../../../src/models/shared/job-indexes.js';
import { ensureSeekerFeatureIndexes } from '../../../src/models/seeker/seeker-feature-indexes.js';
import { findOldErasureRequests } from '../../../src/scripts/report-old-erasure-requests.js';
import { fulfillErasureRequest } from '../../../src/services/dpdp/erasure-service.js';
import { withSuppressionGuard } from '../../../src/services/email/suppression-guard.js';
import { createAlert } from '../../../src/services/seeker/alerts/alert-service.js';
import { runUserEmailSweep } from '../../../src/services/seeker/user-email/user-email-worker.js';
import { processErasureRequests } from '../../../src/tasks/process-erasure-requests.js';

const DAY = 86_400_000;
const COLLECTIONS = ['rights_requests', 'audit_log', 'contacts', 'consents', 'admin_users', 'data_export_requests'];
const app = express();
registerRoutes(app);

beforeEach(async () => { await dropSeekerCollections(...COLLECTIONS); await ensureContactIndexes(); await ensureJobIndexes(); await ensureSeekerFeatureIndexes(); });
after(async () => { await dropSeekerCollections(...COLLECTIONS); await closeTestDb(); });

const askForErasure = (user) => request(app).post('/api/dpdp/rights-requests').set('Cookie', cookieFor(user)).send({ requestType: 'erasure' });
const cancel = (user, id) => request(app).post(`/api/dpdp/rights-requests/${id}/cancel`).set('Cookie', cookieFor(user));
const daysFromNow = (days) => new Date(Date.now() + days * DAY);
const hasAccount = async (user) => Boolean(await (await col('users')).findOne({ _id: user._id }));
const makeOlder = async (days) => (await col('rights_requests')).updateMany({}, { $set: { submittedAt: daysFromNow(-days) } });
const sweep = (now, sender) => runUserEmailSweep({ now }, {
  isFeatureEnabled: async () => true, isEmailConfigured: () => true, dailyCap: 100, sendEmail: sender.sendEmail,
});

test('the nightly job waits seven days, then deletes', async () => {
  const user = await insertSeeker();
  const { status, body } = await askForErasure(user);
  assert.equal(status, 201);
  assert.equal(new Date(body.request.cancellableUntil) - new Date(body.request.submittedAt), 7 * DAY);
  assert.equal((await processErasureRequests({ now: daysFromNow(6.9) })).processed, 0);
  assert.equal(await hasAccount(user), true);
  assert.equal((await processErasureRequests({ now: daysFromNow(7.1) })).processed, 1);
  assert.equal(await hasAccount(user), false);
});

test('cancelling keeps the account for good, and is written down', async () => {
  const user = await insertSeeker();
  const { body } = await askForErasure(user);
  const again = await askForErasure(user);
  assert.deepEqual([again.status, again.body.request.id], [200, body.request.id], 'one request at a time');
  // Two clicks at once can still make two requests: cancelling one must cancel both.
  await (await col('rights_requests')).insertOne({ userId: user._id, requestType: 'erasure', status: 'submitted', contactEmail: user.email, submittedAt: daysFromNow(-9), dueBy: daysFromNow(80) });
  const cancelled = await cancel(user, body.request.id);
  assert.deepEqual([cancelled.status, cancelled.body.request.status], [200, 'cancelled']);
  assert.equal((await processErasureRequests({ now: daysFromNow(30) })).processed, 0);
  assert.equal(await hasAccount(user), true);
  assert.equal(await (await col('audit_log')).countDocuments({ event: 'erasure_cancelled', actorId: user._id }), 1);
  assert.equal((await cancel(user, body.request.id)).status, 409);
  assert.equal((await askForErasure(user)).status, 201, 'they can ask again later');
});

test('nobody can cancel for someone else, after the seven days, or once it has started', async () => {
  const user = await insertSeeker();
  const { id } = (await askForErasure(user)).body.request;
  assert.equal((await cancel(await insertSeeker(), id)).status, 404);
  assert.equal((await cancel(user, 'nonsense')).status, 404);
  await (await col('rights_requests')).updateOne({}, { $set: { status: 'in_progress' } });
  assert.equal((await cancel(user, id)).status, 409);
  await (await col('rights_requests')).updateOne({}, { $set: { status: 'submitted' } });
  await makeOlder(7.1);
  assert.equal((await cancel(user, id)).body.code, 'NOT_CANCELLABLE');
});

test('an admin must confirm to delete someone who can still cancel', async () => {
  const user = await insertSeeker();
  const { id } = (await askForErasure(user)).body.request;
  const { insertedId } = await (await col('admin_users')).insertOne({ email: 'a@jobmesh.in', isActive: true });
  const post = (path, body, cookie = `jm_admin_token=${jwt.sign({ adminUserId: String(insertedId) }, JWT_SECRET)}`) => (
    request(app).post(`/api/admin/dpdp/rights-requests/${path}`).set('Cookie', cookie).send(body));

  assert.equal((await post(`${id}/fulfil`, {}, cookieFor(user))).status, 401);
  const refused = await post(`${id}/fulfil`);
  assert.deepEqual([refused.status, refused.body.code], [409, 'ERASURE_WAITING_PERIOD']);
  assert.ok(refused.body.details.cancellableUntil);
  assert.equal((await post(`${id}/fulfil`, { isWaitingPeriodSkipped: 'true' })).status, 409, 'only a real true confirms');
  const all = await post('fulfil-all');
  assert.deepEqual([all.body.total, all.body.waitingCount], [0, 1]);
  await assert.rejects(fulfillErasureRequest(id, { isWaitingPeriodSkipped: true }), { code: 'ERASURE_WAITING_PERIOD' });
  assert.equal(await hasAccount(user), true);

  assert.equal((await post(`${id}/fulfil`, { isWaitingPeriodSkipped: true })).status, 200);
  assert.equal(await hasAccount(user), false);
  const entry = await (await col('audit_log')).findOne({ event: 'erasure_completed' });
  assert.deepEqual([entry.actorType, entry.metadata.isWaitingPeriodSkipped], ['admin', true]);
});

test('emails stop at once, and alerts carry on after a cancellation', async () => {
  const user = await insertSeeker({ email: 'Asha@Example.com' });
  await createAlert(String(user._id), { criteria: { keywords: 'react' }, timezoneId: 'Asia/Kolkata', isEnabled: true });
  await insertJob();
  const { id } = (await askForErasure(user)).body.request;

  const sender = createFakeSender();
  await sweep(daysFromNow(1.1), sender);
  assert.equal(sender.messages.length, 0);
  const provider = { emails: { send: async () => ({ data: { id: '1' } }) } };
  const send = async (to) => (await withSuppressionGuard(provider, { isSuppressed: async () => false }).emails.send({ to })).error?.name ?? 'sent';
  assert.equal(await send('asha@example.com'), 'erasure_pending');
  assert.equal(await send('Asha Rao <ASHA@example.com>'), 'erasure_pending');
  assert.equal(await send('someone@example.com'), 'sent');

  assert.equal((await cancel(user, id)).status, 200);
  assert.equal(await send('asha@example.com'), 'sent');
  await sweep(daysFromNow(2.2), sender);
  assert.equal(sender.messages.length, 1, 'the job held back is sent now');
  assert.equal((await (await col('job_alerts')).findOne()).isEnabled, true);
});

test('old requests marked done are only reported, never carried out', async () => {
  const user = await insertSeeker();
  const old = { requestType: 'erasure', status: 'fulfilled', submittedAt: daysFromNow(-200), fulfilledAt: daysFromNow(-190), dueBy: daysFromNow(-110) };
  const { insertedId } = await (await col('rights_requests')).insertOne({ ...old, userId: user._id, contactEmail: user.email });
  await (await col('rights_requests')).insertOne({ ...old, userId: (await insertSeeker())._id, contactEmail: null }); // erased by the current code
  const [row, ...others] = await findOldErasureRequests();
  assert.deepEqual([row.requestId, row.hasAccount, others.length], [String(insertedId), true, 0]);
  assert.equal((await processErasureRequests({ now: daysFromNow(400) })).processed, 0);
  assert.equal((await fulfillErasureRequest(insertedId)).alreadyFulfilled, true);
  assert.equal(await hasAccount(user), true);
});
