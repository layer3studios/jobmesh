// The privacy export and erasure cover every seeker collection, and only one user's.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import { closeTestDb } from '../../_helpers/test-db.js';
import {
  dropSeekerCollections, insertSeeker, insertJob, cookieFor, buildSeekerApp,
} from '../../_helpers/seeker-fixtures.js';
import { col } from '../../../src/Db/connection.js';
import { ensureJobIndexes } from '../../../src/models/shared/job-indexes.js';
import { ensureSeekerFeatureIndexes } from '../../../src/models/seeker/seeker-feature-indexes.js';
import dpdpRouter from '../../../src/api/dpdp/dpdp-routes.js';
import { submitRightsRequest } from '../../../src/services/dpdp/rights-request-service.js';
import { fulfillErasureRequest } from '../../../src/services/dpdp/erasure-service.js';
import { createAlert } from '../../../src/services/seeker/alerts/alert-service.js';
import { sweepDueAlerts } from '../../../src/services/seeker/alerts/alert-sweep-service.js';
import { saveReminderSettings } from '../../../src/services/seeker/user-email/reminder-settings-service.js';

const reset = () => dropSeekerCollections('rights_requests', 'audit_log', 'contacts');
beforeEach(async () => { await reset(); await ensureJobIndexes(); await ensureSeekerFeatureIndexes(); });
after(async () => { await reset(); await closeTestDb(); });

async function insertSeekerWithData() {
  const user = await insertSeeker();
  await createAlert(user._id.toString(), { criteria: { keywords: 'react' }, timezoneId: 'Asia/Kolkata', isEnabled: true });
  await saveReminderSettings(user._id.toString(), { hasFollowUpReminders: true, timezoneId: 'Asia/Kolkata' });
  return user;
}

const app = buildSeekerApp('/dpdp', dpdpRouter);

test('the signed-in export holds my records and nobody else\'s', async () => {
  await insertJob();
  const user = await insertSeekerWithData();
  await insertSeekerWithData();
  await sweepDueAlerts({ now: new Date(Date.now() + 2 * 86_400_000) });
  const { status, body } = await request(app).get('/dpdp/export').set('Cookie', cookieFor(user));
  assert.equal(status, 200);
  assert.equal(body.account.email, user.email);
  assert.equal(body.account.emailPreferences.hasFollowUpReminders, true);
  assert.deepEqual(
    [body.jobAlerts.length, body.alertAndReminderEmails.length, body.itemsAlreadyEmailed.length], [1, 1, 1],
  );
  assert.equal((await request(app).get('/dpdp/export')).status, 401);
});

test('an erasure request removes my records and leaves other users alone', async () => {
  await insertJob();
  const user = await insertSeekerWithData();
  const other = await insertSeekerWithData();
  await sweepDueAlerts({ now: new Date(Date.now() + 2 * 86_400_000) });
  const { request: { id } } = await submitRightsRequest({
    userId: user._id.toString(), contactEmail: user.email, requestType: 'erasure', ipAddress: '1.2.3.4', userAgent: 'test',
  });
  const summary = await fulfillErasureRequest(id, { now: new Date(Date.now() + 7 * 86_400_000 + 1000) });
  assert.equal(summary.seekerRecordsDeleted, 3);
  for (const name of ['job_alerts', 'user_emails', 'user_email_items']) {
    const rows = await (await col(name)).find().toArray();
    assert.deepEqual(rows.map((row) => row.userId.toString()), [other._id.toString()], name);
  }
  assert.equal(await (await col('users')).findOne({ _id: user._id }), null);
});
