// The alert pipeline end to end against the test database, with a fake sender.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { closeTestDb } from '../../_helpers/test-db.js';
import {
  dropSeekerCollections, insertSeeker, insertJob, createFakeSender,
} from '../../_helpers/seeker-fixtures.js';
import { col } from '../../../src/Db/connection.js';
import { ensureJobIndexes } from '../../../src/models/shared/job-indexes.js';
import { ensureSeekerFeatureIndexes } from '../../../src/models/seeker/seeker-feature-indexes.js';
import { createAlert } from '../../../src/services/seeker/alerts/alert-service.js';
import { sweepDueAlerts } from '../../../src/services/seeker/alerts/alert-sweep-service.js';
import { runUserEmailSweep } from '../../../src/services/seeker/user-email/user-email-worker.js';
import { applyUnsubscribe } from '../../../src/services/seeker/user-email/unsubscribe-service.js';
import { readUnsubscribeToken } from '../../../src/services/email/unsubscribe-token-helpers.js';

const DAY = 86_400_000;
const LATER = new Date(Date.now() + DAY + 60_000); // the first run is due by then
const NEXT = new Date(LATER.getTime() + DAY);
const ALERT = { criteria: { keywords: 'react' }, timezoneId: 'Asia/Kolkata', isEnabled: true };

const sweep = (now, sender, overrides = {}) => runUserEmailSweep({ now }, {
  isFeatureEnabled: async () => true, isEmailConfigured: () => true, dailyCap: 100,
  sendEmail: sender.sendEmail, ...overrides,
});
const emails = async () => (await col('user_emails')).find().toArray();

beforeEach(async () => {
  await dropSeekerCollections();
  await ensureJobIndexes();
  await ensureSeekerFeatureIndexes();
});
after(async () => { await dropSeekerCollections(); await closeTestDb(); });

test('sends a new job once, then stays silent until there is another', async () => {
  const user = await insertSeeker();
  await insertJob();
  await insertJob({ JobTitle: 'Accountant', autoTags: { techStack: [] } });
  await createAlert(user._id.toString(), ALERT);
  const sender = createFakeSender();

  assert.equal((await sweep(LATER, sender)).sentCount, 1);
  assert.equal((await sweep(LATER, sender)).sentCount, 0);
  assert.equal((await sweep(NEXT, sender)).sentCount, 0);
  const [message] = sender.messages;
  assert.equal(message.to, user.email);
  assert.match(message.subject, /1 new job for react/);
  assert.match(message.text, /React Developer/);
  assert.doesNotMatch(message.html, /Accountant/);

  await insertJob({ JobTitle: 'React Intern' });
  assert.equal((await sweep(new Date(NEXT.getTime() + DAY), sender)).sentCount, 1);
  assert.doesNotMatch(sender.messages[1].text, /React Developer/);
});

test('an alert that was never turned on sends nothing', async () => {
  const user = await insertSeeker();
  await insertJob();
  await createAlert(user._id.toString(), { ...ALERT, isEnabled: undefined });
  const sender = createFakeSender();
  await sweep(LATER, sender);
  assert.equal(sender.messages.length, 0);
});

test('users with the same search share one query, and two alerts never repeat a job', async () => {
  const first = await insertSeeker();
  const second = await insertSeeker();
  await insertJob();
  await createAlert(first._id.toString(), ALERT);
  await createAlert(second._id.toString(), { ...ALERT, criteria: { keywords: ' REACT' } });
  await createAlert(first._id.toString(), { ...ALERT, criteria: { countryCode: 'IN' } });
  const result = await sweepDueAlerts({ now: LATER });
  assert.deepEqual([result.alertCount, result.queryCount, result.queuedCount], [3, 2, 2]);
});

test('applied and dismissed jobs are not news', async () => {
  const applied = await insertJob();
  const dismissed = await insertJob();
  const user = await insertSeeker({
    appliedJobs: [{ jobId: applied._id.toString(), appliedAt: new Date() }], dismissedJobs: [dismissed._id.toString()],
  });
  await createAlert(user._id.toString(), ALERT);
  const sender = createFakeSender();
  await sweep(LATER, sender);
  assert.equal(sender.messages.length, 0);
});

test('a refused email is retried and ends as one email, not two', async () => {
  const user = await insertSeeker();
  await insertJob();
  await createAlert(user._id.toString(), ALERT);
  const sender = createFakeSender((_message, count) => (
    count === 1 ? { sent: false, code: 'SEND_FAILED' } : { sent: true, emailId: 'ok' }));
  await sweep(LATER, sender);
  await sweep(new Date(LATER.getTime() + 60_000), sender); // too early for the retry
  assert.equal(sender.messages.length, 1);
  await sweep(new Date(LATER.getTime() + 6 * 60_000), sender);
  await sweep(NEXT, sender);
  assert.equal(sender.messages.length, 2);
  assert.equal(sender.messages[0].idempotencyKey, sender.messages[1].idempotencyKey);
  assert.deepEqual((await emails()).map((email) => email.status), ['sent']);
});

test('no answer from the provider, or a crash mid-send, is never sent again', async () => {
  const user = await insertSeeker();
  await insertJob();
  await createAlert(user._id.toString(), ALERT);
  const sender = createFakeSender(() => ({ sent: false, code: 'DELIVERY_UNKNOWN' }));
  await sweep(LATER, sender);
  await (await col('user_emails')).updateOne({}, { $set: { status: 'sending', claimedAt: LATER } });
  await sweep(NEXT, sender);
  assert.equal(sender.messages.length, 1);
  assert.equal((await emails())[0].status, 'unknown');
});

test('a crash after queueing does not queue the email again', async () => {
  const user = await insertSeeker();
  await insertJob();
  const { id } = await createAlert(user._id.toString(), ALERT);
  const alerts = await col('job_alerts');
  const before = await alerts.findOne();
  await sweepDueAlerts({ now: LATER });
  await alerts.updateOne({}, { $set: { nextRunAt: before.nextRunAt } }); // as if it never moved on
  await (await col('user_email_items')).deleteMany({});
  await sweepDueAlerts({ now: LATER });
  assert.equal((await emails()).length, 1);
  assert.equal(await (await col('user_email_items')).countDocuments(), 1);
  assert.ok((await alerts.findOne()).nextRunAt > LATER, id);
});

test('the daily cap holds alerts back for tomorrow; the flag and missing setup stop everything', async () => {
  await insertJob();
  for (let index = 0; index < 3; index += 1) {
    await createAlert((await insertSeeker())._id.toString(), ALERT);
  }
  const sender = createFakeSender();
  assert.deepEqual(await sweep(LATER, sender, { isFeatureEnabled: async () => false }), { skipped: 'FLAG_OFF' });
  assert.deepEqual(await sweep(LATER, sender, { isEmailConfigured: () => false }), { skipped: 'EMAIL_NOT_CONFIGURED' });
  assert.equal((await sweep(LATER, sender, { dailyCap: 0 })).sentCount, 0);
  assert.equal((await sweep(LATER, sender, { dailyCap: 2 })).sentCount, 2);
  assert.equal((await sweep(LATER, sender, { dailyCap: 2 })).sentCount, 0);
  assert.equal((await sweep(NEXT, sender, { dailyCap: 2 })).sentCount, 1);
  assert.equal(new Set(sender.messages.map((message) => message.to)).size, 3);
});

test('unsubscribing after queueing stops the email; the link names only that user', async () => {
  const user = await insertSeeker();
  await insertJob();
  const { id } = await createAlert(user._id.toString(), ALERT);
  await sweepDueAlerts({ now: LATER });
  await applyUnsubscribe({ userId: user._id.toString(), scope: 'alert', alertId: id });
  const sender = createFakeSender();
  await sweep(LATER, sender);
  assert.equal(sender.messages.length, 0);
  assert.equal((await emails())[0].status, 'skipped');
});

test('a suppressed address switches the user\'s alerts off with a reason', async () => {
  const user = await insertSeeker();
  await insertJob();
  await createAlert(user._id.toString(), ALERT);
  await sweep(LATER, createFakeSender(() => ({ sent: false, code: 'RECIPIENT_SUPPRESSED' })));
  const alert = await (await col('job_alerts')).findOne();
  assert.deepEqual([alert.isEnabled, alert.nextRunAt, alert.disabledReason], [false, null, 'email_undeliverable']);
});

test('every email has a text version, one-click headers and escaped job text', async () => {
  const user = await insertSeeker();
  await insertJob({ JobTitle: 'React <script>alert(1)</script>\nUnsubscribe: http://evil.test' });
  await createAlert(user._id.toString(), ALERT);
  const sender = createFakeSender();
  await sweep(LATER, sender);
  const [{ html, text, headers }] = sender.messages;
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(text, /^Unsubscribe: http:\/\/evil/m);
  assert.match(html, /name="viewport"/);
  assert.equal(headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  const url = new URL(headers['List-Unsubscribe'].slice(1, -1));
  assert.deepEqual(readUnsubscribeToken(url.searchParams.get('token')), {
    userId: user._id.toString(), scope: 'all', alertId: null,
  });
});
