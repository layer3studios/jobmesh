// Erasing an account: nothing about the person is left anywhere, every device is signed
// out and no email follows. The check reads EVERY collection in the test database, so a
// collection added later without erasure fails here if it is seeded below.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import express from 'express';
import { ObjectId } from 'mongodb';

import { closeTestDb } from '../../_helpers/test-db.js';
import {
  cookieFor, createFakeSender, dropSeekerCollections, insertJob, insertSeeker,
} from '../../_helpers/seeker-fixtures.js';
import { client, col } from '../../../src/Db/connection.js';
import { registerRoutes } from '../../../src/register-routes.js';
import { ensureContactIndexes } from '../../../src/models/public/contact-model.js';
import { withSuppressionGuard } from '../../../src/services/email/suppression-guard.js';
import { storeAvatarFile, readAvatarFile } from '../../../src/services/employer/avatar-storage-service.js';
import { fulfillErasureRequest } from '../../../src/services/dpdp/erasure-service.js';
import { resolveSeekerResumePath, storeSeekerResume } from '../../../src/services/seeker/seeker-resume-storage.js';
import { runUserEmailSweep } from '../../../src/services/seeker/user-email/user-email-worker.js';

const COLLECTIONS = [
  'application_tracker', 'saved_answers', 'seeker_ai_tasks', 'seeker_daily_usage', 'oauth_grants', 'resume_parse_jobs',
  'github_cache', 'leetcode_cache', 'recommendation_cache', 'consents', 'rights_requests', 'audit_log', 'contacts',
  'applications', 'applicant_notes', 'resume_files', 'resume_scores', 'interviews', 'assignment_submissions',
  'assignment_reviews', 'email_events', 'data_export_requests',
];
/** In every value that could identify the person, whatever the field is called. */
const MARKER = 'zzperson';
const EMAIL = `${MARKER}@example.com`;
const IP_ADDRESS = '203.0.113.77';
const app = express();
registerRoutes(app);

beforeEach(async () => { await dropSeekerCollections(...COLLECTIONS); await ensureContactIndexes(); });
after(async () => { await dropSeekerCollections(...COLLECTIONS); await closeTestDb(); });

const insert = async (name, row) => (await (await col(name)).insertOne(row)).insertedId;
const insertRequest = (userId, fields) => insert('rights_requests', {
  userId, requestType: 'erasure', contactEmail: EMAIL, description: `I am ${MARKER}`, status: 'submitted',
  submittedAt: new Date(Date.now() - 8 * 86_400_000), // the 7 days to cancel are over
  dueBy: new Date(Date.now() + 82 * 86_400_000), ...fields,
});

/** One person with something in every collection. */
async function insertPersonEverywhere(jobId) {
  const user = await insertSeeker({
    name: MARKER, email: EMAIL, slug: MARKER, googleId: MARKER, picture: `https://x.test/${MARKER}`,
    profileSlug: MARKER, parsedProfile: { fullName: MARKER, phone: MARKER },
    seekerAvatar: { storagePath: storeAvatarFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png').storagePath },
    seekerResumeFile: storeSeekerResume(Buffer.from('%PDF-1.4'), `${MARKER}.pdf`),
    comeBackTo: [{ jobId: String(jobId), note: MARKER, addedAt: new Date() }],
    emailPreferences: { hasClosingSoonReminders: true, hasFollowUpReminders: true, timezoneId: 'Asia/Kolkata', nextReminderAt: new Date(0) },
  });
  const userId = user._id;
  for (const name of ['application_tracker', 'saved_answers', 'seeker_ai_tasks', 'seeker_daily_usage', 'resume_parse_jobs', 'user_email_items']) {
    await insert(name, { userId, text: MARKER });
  }
  await insert('oauth_grants', { userId, clientName: MARKER, codeHash: MARKER, isCodeUsed: true });
  await insert('job_alerts', { userId, name: MARKER, criteria: { keywords: 'react' }, isEnabled: true, nextRunAt: new Date(0) });
  await insert('user_emails', { userId, kind: 'alert', status: 'queued', content: { text: MARKER }, createdAt: new Date(0) });
  for (const name of ['github_cache', 'leetcode_cache', 'recommendation_cache']) await insert(name, { seekerUserId: userId, data: MARKER });
  await insert('consents', { userId, contactEmail: EMAIL, ipAddress: IP_ADDRESS, userAgent: MARKER, purpose: 'marketing', withdrawnAt: null });
  await insert('email_events', { to: `other@example.com, ${EMAIL}`, subject: `Hi ${MARKER}`, type: 'delivered', resendEmailId: '1' });
  await insert('data_export_requests', { email: EMAIL, token: '1' });

  const companyId = new ObjectId();
  const contactId = await insert('contacts', { companyId, email: EMAIL, fullName: MARKER, phone: MARKER });
  const applicationId = await insert('applications', {
    companyId, contactId, jobId, coverNote: MARKER, applicantIp: IP_ADDRESS, userAgent: MARKER, referer: MARKER,
    screeningAnswers: [{ question: 'Why?', answer: MARKER }], githubUsername: MARKER, githubData: { login: MARKER },
    leetcodeUsername: MARKER, leetcodeData: { username: MARKER },
  });
  await insert('applicant_notes', { companyId, applicationId, body: MARKER });
  await insert('resume_files', { companyId, applicationId, originalFilename: MARKER });
  await insert('resume_scores', { companyId, applicationId, score: 80, explanation: MARKER });
  await insert('interviews', { companyId, applicationId, phoneNumber: MARKER, feedbackText: MARKER, bookingToken: '1' });
  const assignmentSubmissionId = await insert('assignment_submissions', {
    companyId, applicationId, links: [{ url: MARKER }], files: [], seekerNotesMarkdown: MARKER, profileLinks: { githubUrl: MARKER },
  });
  await insert('assignment_reviews', { companyId, assignmentSubmissionId, overallScore: 4, reviewNotesMarkdown: MARKER });
  return user;
}

/** "collection: row" for every row that contains `text`. */
async function findTraces(text) {
  const database = client.db((await col('users')).dbName);
  const traces = [];
  for (const { name } of await database.listCollections().toArray()) {
    if (name.startsWith('system.')) continue;
    const rows = await database.collection(name).find().toArray();
    traces.push(...rows.map((row) => JSON.stringify(row)).filter((row) => row.toLowerCase().includes(text)).map((row) => `${name}: ${row}`));
  }
  return traces;
}

test('nothing about the person is left in any collection or on disk', async () => {
  const user = await insertPersonEverywhere(await insertJob().then((job) => job._id));
  await insertRequest(user._id, { requestType: 'access' });
  await insertRequest(user._id, { requestType: 'grievance', status: 'fulfilled' });
  const requestId = await insertRequest(user._id);
  assert.ok((await findTraces(MARKER)).length > 25); // the search does find things

  const summary = await fulfillErasureRequest(requestId);
  assert.equal(summary.accountDeleted, true);
  assert.deepEqual(await findTraces(MARKER), []);
  assert.deepEqual(await findTraces(IP_ADDRESS), []);
  assert.equal(readAvatarFile(user.seekerAvatar.storagePath), null);
  assert.equal(fs.existsSync(resolveSeekerResumePath(user.seekerResumeFile.storagePath)), false);

  // What we keep: that each request and consent existed, and the employer's numbers.
  const requests = await (await col('rights_requests')).find().toArray();
  assert.deepEqual(requests.map((row) => row.status), ['fulfilled', 'fulfilled', 'fulfilled']);
  assert.ok((await (await col('consents')).findOne()).withdrawnAt);
  assert.equal((await (await col('resume_scores')).findOne()).score, 80);
  assert.equal(await (await col('audit_log')).countDocuments({ event: 'erasure_completed', targetId: user._id }), 1);
  assert.equal((await fulfillErasureRequest(requestId)).alreadyFulfilled, true);
});

test('every device is signed out, and only that user', async () => {
  const user = await insertSeeker();
  const other = await insertSeeker();
  const open = (who, path = '/api/seeker/saved-answers') => request(app).get(path).set('Cookie', cookieFor(who));
  assert.equal((await open(user)).status, 200);
  await fulfillErasureRequest(await insertRequest(user._id, { contactEmail: user.email }));
  for (const path of ['/api/seeker/saved-answers', '/api/seeker/auth/me', '/api/dpdp/consents']) {
    assert.equal((await open(user, path)).status, 401, path);
  }
  const written = await request(app).put('/api/seeker/saved-answers/notice_period').set('Cookie', cookieFor(user)).send({ answer: 'x' });
  assert.equal(written.status, 401); // an old cookie cannot start a new record
  assert.equal((await open(other)).status, 200);
});

test('no email follows: nothing queued is sent, and an erased candidate cannot be emailed', async () => {
  const user = await insertPersonEverywhere((await insertJob())._id);
  await fulfillErasureRequest(await insertRequest(user._id));
  const sender = createFakeSender();
  await runUserEmailSweep({ now: new Date(Date.now() + 86_400_000) }, {
    isFeatureEnabled: async () => true, isEmailConfigured: () => true, dailyCap: 100, sendEmail: sender.sendEmail,
  });
  assert.equal(sender.messages.length, 0);
  const { email } = await (await col('contacts')).findOne();
  const guarded = withSuppressionGuard({ emails: { send: async () => assert.fail('sent') } }, { isSuppressed: async () => false });
  assert.equal((await guarded.emails.send({ to: email })).error.name, 'recipient_suppressed');
});

test('an address changed since the request, and a run that stopped halfway, are both covered', async () => {
  const user = await insertPersonEverywhere((await insertJob())._id);
  const requestId = await insertRequest(user._id, { contactEmail: 'old-address@example.com' });
  await fulfillErasureRequest(requestId);
  assert.deepEqual(await findTraces(MARKER), []);
  // As if it had stopped before closing the request: the next run must finish quietly.
  await (await col('rights_requests')).updateOne({ _id: requestId }, { $set: { status: 'submitted' } });
  const again = await fulfillErasureRequest(requestId);
  assert.deepEqual([again.alreadyFulfilled, again.accountDeleted], [false, false]);
});

test('a complaint we have not answered yet keeps its address', async () => {
  const user = await insertSeeker();
  const grievanceId = await insertRequest(user._id, { requestType: 'grievance' });
  const { openGrievancesKept } = await fulfillErasureRequest(await insertRequest(user._id));
  assert.equal(openGrievancesKept, 1);
  const grievance = await (await col('rights_requests')).findOne({ _id: grievanceId });
  assert.deepEqual([grievance.status, grievance.contactEmail], ['submitted', EMAIL]);
});
