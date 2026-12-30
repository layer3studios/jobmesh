// Reminder emails: saved jobs closing soon and applications due a follow-up.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { closeTestDb } from '../../_helpers/test-db.js';
import {
  dropSeekerCollections, insertSeeker, insertJob, createFakeSender,
} from '../../_helpers/seeker-fixtures.js';
import { ensureSeekerFeatureIndexes } from '../../../src/models/seeker/seeker-feature-indexes.js';
import { saveReminderSettings } from '../../../src/services/seeker/user-email/reminder-settings-service.js';
import { runUserEmailSweep } from '../../../src/services/seeker/user-email/user-email-worker.js';
import { resolveFollowUpDueAt, isFollowUpDue } from '../../../src/services/seeker/user-email/follow-up-helpers.js';

const DAY = 86_400_000;
const START = new Date();
const LATER = new Date(START.getTime() + DAY + 60_000);
const daysFromNow = (days) => new Date(START.getTime() + days * DAY);

const sweep = (now, sender) => runUserEmailSweep({ now }, {
  isFeatureEnabled: async () => true, isEmailConfigured: () => true, dailyCap: 100, sendEmail: sender.sendEmail,
});
const turnOn = (user, fields) => saveReminderSettings(user._id.toString(), { timezoneId: 'Asia/Kolkata', ...fields });
const savedJob = (job) => ({ jobId: job._id.toString(), note: '', addedAt: START });
const application = (job, appliedAt, stage = 'applied') => ({
  jobId: job._id.toString(), jobTitle: job.JobTitle, company: job.Company, appliedAt, stage, stageUpdatedAt: appliedAt,
});

beforeEach(async () => { await dropSeekerCollections(); await ensureSeekerFeatureIndexes(); });
after(async () => { await dropSeekerCollections(); await closeTestDb(); });

test('one email carries both kinds, and neither is repeated', async () => {
  const closing = await insertJob({ JobTitle: 'Closing Job', closesAt: daysFromNow(3) });
  const farOff = await insertJob({ JobTitle: 'Later Job', closesAt: daysFromNow(20) });
  const waiting = await insertJob({ JobTitle: 'Waiting Job' });
  const user = await insertSeeker({
    comeBackTo: [savedJob(closing), savedJob(farOff)], appliedJobs: [application(waiting, daysFromNow(-5))],
  });
  await turnOn(user, { hasClosingSoonReminders: true, hasFollowUpReminders: true });
  const sender = createFakeSender();
  await sweep(LATER, sender);
  await sweep(new Date(LATER.getTime() + DAY), sender);
  assert.equal(sender.messages.length, 1);
  const [{ subject, text }] = sender.messages;
  assert.equal(subject, '1 saved job closes soon, 1 application is due a follow-up');
  assert.match(text, /Closing Job/);
  assert.match(text, /Waiting Job/);
  assert.doesNotMatch(text, /Later Job/);
});

test('only the reminders that are on are sent, and none by default', async () => {
  const closing = await insertJob({ closesAt: daysFromNow(3) });
  const lists = { comeBackTo: [savedJob(closing)] };
  await insertSeeker(lists);
  const user = await insertSeeker(lists);
  await turnOn(user, { hasFollowUpReminders: true });
  const sender = createFakeSender();
  await sweep(LATER, sender);
  assert.equal(sender.messages.length, 0);
});

test('a saved job already applied to, or already closed, is not a reminder', async () => {
  const applied = await insertJob({ closesAt: daysFromNow(3) });
  const closed = await insertJob({ closesAt: daysFromNow(3), Status: 'expired' });
  const user = await insertSeeker({
    comeBackTo: [savedJob(applied), savedJob(closed)], appliedJobs: [application(applied, START)],
  });
  await turnOn(user, { hasClosingSoonReminders: true });
  const sender = createFakeSender();
  await sweep(LATER, sender);
  assert.equal(sender.messages.length, 0);
});

test('a follow-up is due five days after applying, only while waiting for a reply', () => {
  const appliedAt = daysFromNow(-5);
  const dueAt = resolveFollowUpDueAt({ stage: 'applied', appliedAt });
  assert.equal(dueAt.getTime(), START.getTime());
  assert.equal(isFollowUpDue(dueAt, START), true);
  assert.equal(isFollowUpDue(dueAt, daysFromNow(-1)), false);
  assert.equal(isFollowUpDue(dueAt, daysFromNow(60)), false);
  assert.equal(resolveFollowUpDueAt({ stage: 'offer', appliedAt }), null);
  assert.equal(resolveFollowUpDueAt({ stage: 'applied', appliedAt: new Date(0) }), null);
  assert.equal(resolveFollowUpDueAt({ stage: 'applied', appliedAt }, { followedUpAt: START }), null);
});
