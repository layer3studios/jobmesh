// FILE: tests/services/quiet-source-alert-service.test.js
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { recordScrapeRun } from '../../src/models/admin/scrape-run-model.js';
import { setAlertSettings, getAlertSettings } from '../../src/models/admin/alert-settings-model.js';
import { alertOnQuietSources, findQuietReason } from '../../src/services/admin/quiet-source-alert-service.js';

const COLLECTIONS = ['scrape_runs', 'alert_settings', 'audit_log'];
const NOW = new Date('2026-12-30T07:00:00Z');
const hoursAfter = (hours) => new Date(NOW.getTime() + hours * 3_600_000);
const run = (hoursAgo, newJobs, extra = {}) => ({ startedAt: hoursAfter(-hoursAgo), newJobs, boardsRead: 5, ...extra });

before(async () => { await dropCollections(...COLLECTIONS); });
beforeEach(async () => { await dropCollections(...COLLECTIONS); });
after(async () => { await closeTestDb(); });

test('what counts as quiet', () => {
  assert.equal(findQuietReason([], NOW), null);
  assert.equal(findQuietReason([run(1, 0), run(25, 3)], NOW), null, 'one quiet day is normal');
  assert.match(findQuietReason([run(1, 0), run(25, 0), run(49, 9)], NOW), /two days/);
  assert.equal(findQuietReason([run(1, 0), run(2, 0)], NOW), null, 'two runs in one morning are not two days');
  assert.match(findQuietReason([run(1, 0, { boardsRead: 0, errorMessage: 'HTTP 503' })], NOW), /no boards.*HTTP 503/);
  assert.equal(findQuietReason([run(1, 4, { boardsRead: undefined })], NOW), null, 'older rows have no board count');
});

/** Two recipients, one dead source and one healthy one. */
async function setUp() {
  await setAlertSettings({ alertsEnabled: true, alertEmails: ['a@example.com', 'b@example.com'] }, null);
  await recordScrapeRun({ siteName: 'Dead Jobs', startedAt: hoursAfter(-1), boardsRead: 0, errorMessage: '<b>HTTP 503</b>' });
  await recordScrapeRun({ siteName: 'Healthy Jobs', startedAt: hoursAfter(-1), boardsRead: 3, newJobs: 7 });
}
function mailbox(result = { sent: true }) {
  const emails = [];
  return { emails, sendEmail: async (email) => { emails.push(email); return result; } };
}
const SITES = ['Dead Jobs', 'Healthy Jobs'];

test('each recipient is told about the quiet source only', async () => {
  await setUp();
  const { emails, sendEmail } = mailbox();
  assert.deepEqual(await alertOnQuietSources(SITES, { sendEmail, now: NOW }), { sent: true, siteNames: ['Dead Jobs'] });
  assert.deepEqual(emails.map((email) => email.to), ['a@example.com', 'b@example.com']);
  assert.match(emails[0].text, /Dead Jobs: read no boards/);
  assert.doesNotMatch(emails[0].text, /Healthy Jobs/);
  assert.doesNotMatch(emails[0].html, /<b>/);
});

test('the cooldown is per source, and leaves the AI budget alert alone', async () => {
  await setUp();
  const { emails, sendEmail } = mailbox();
  await alertOnQuietSources(SITES, { sendEmail, now: NOW });
  assert.equal((await alertOnQuietSources(SITES, { sendEmail, now: hoursAfter(24) })).reason, 'nothing_quiet');

  await recordScrapeRun({ siteName: 'Healthy Jobs', startedAt: hoursAfter(24), boardsRead: 0 });
  assert.deepEqual((await alertOnQuietSources(SITES, { sendEmail, now: hoursAfter(25) })).siteNames, ['Healthy Jobs']);
  assert.deepEqual((await alertOnQuietSources(SITES, { sendEmail, now: hoursAfter(73) })).siteNames, ['Dead Jobs']);
  assert.equal(emails.length, 6);
  assert.equal((await getAlertSettings()).lastAlertSentAt, null);
});

test('an email that did not go out does not start the cooldown', async () => {
  await setUp();
  const failing = mailbox({ sent: false, code: 'EMAIL_NOT_CONFIGURED' });
  assert.equal((await alertOnQuietSources(SITES, { ...failing, now: NOW })).reason, 'email_not_sent');
  assert.equal((await alertOnQuietSources(SITES, { ...mailbox(), now: NOW })).sent, true);
});

test('missing settings, no recipients, no email key and a broken database never throw', async () => {
  assert.equal((await alertOnQuietSources(SITES)).reason, 'alerts_disabled');
  await setAlertSettings({ alertsEnabled: true }, null);
  assert.equal((await alertOnQuietSources(SITES)).reason, 'no_recipients');
  await setUp();
  const unconfigured = (email) => import('../../src/services/email/send-email-service.js')
    .then(({ sendTransactionalEmail }) => sendTransactionalEmail(email, { getEmailClient: () => null }));
  assert.equal((await alertOnQuietSources(SITES, { sendEmail: unconfigured, now: NOW })).reason, 'email_not_sent');
  const failure = async () => { throw new Error('database down'); };
  assert.equal((await alertOnQuietSources(SITES, { getSettings: failure })).reason, 'error');
});
