// One person, or one company, trying to reach another's data. The stranger calls EVERY
// route with the owner's ids. Nothing of the owner's may come back or change.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import request from 'supertest';

import { closeTestDb } from '../_helpers/test-db.js';
import { listMountedRoutes } from '../_helpers/route-list.js';
import { cookieFor, dropSeekerCollections, insertJob, insertSeeker } from '../_helpers/seeker-fixtures.js';
import { EMPLOYER_JWT_SECRET } from '../../src/env.js';
import { col } from '../../src/Db/connection.js';
import { insertCompanyMember, linkCompanyToEmployerUser, findOrCreateEmployerGoogleUser } from '../../src/models/employer/index.js';
import { ensureJobIndexes } from '../../src/models/shared/job-indexes.js';
import { registerRoutes } from '../../src/register-routes.js';

const MARKER = 'zzowner';
/** One id for everything the owner has, so every route parameter hits something. */
const ID = new ObjectId();
const SEEKER_ROWS = ['job_alerts', 'application_tracker', 'saved_answers', 'seeker_ai_tasks', 'oauth_grants', 'consents', 'rights_requests', 'user_emails', 'resume_parse_jobs'];
const COMPANY_ROWS = [
  'applications', 'contacts', 'applicant_notes', 'resume_files', 'resume_scores', 'interviews', 'interview_times', 'assignments',
  'assignment_submissions', 'assignment_reviews', 'stages', 'archive_reasons', 'employer_saved_views', 'candidate_tags', 'company_invites',
  'referral_links', 'company_members', 'stage_changes',
];
const COLLECTIONS = [...SEEKER_ROWS, ...COMPANY_ROWS, 'companies', 'employer_users', 'audit_log', 'seeker_daily_usage'];
const app = express();
registerRoutes(app);
const routes = listMountedRoutes(String(ID));

beforeEach(async () => { await dropSeekerCollections(...COLLECTIONS); await ensureJobIndexes(); });
after(async () => { await dropSeekerCollections(...COLLECTIONS); await closeTestDb(); });

const isRead = (route) => route.startsWith('get ');
const insert = async (name, row) => (await col(name)).insertOne(row);
async function readOwnersRows(names) {
  const rows = {};
  for (const name of names) rows[name] = await (await col(name)).findOne({ _id: ID });
  return JSON.stringify(rows);
}

/** Calls each route as the stranger and returns those whose answer holds the owner's data. */
async function findLeaks(list, cookie) {
  const leaks = [];
  for (const route of list) {
    const [method, path] = route.split(' ');
    // A few plausible fields, so that more than the input check is reached.
    const body = method === 'get' ? undefined : { name: 'x', stage: 'applied', isEnabled: false, notes: 'x', body: 'x', answer: 'x', title: 'xx', applicationIds: [String(ID)], stageId: String(ID), tagId: String(ID) };
    const response = await request(app)[method](path).set('Cookie', cookie).send(body);
    if (`${response.text ?? ''}${JSON.stringify(response.headers)}`.includes(MARKER)) leaks.push(`${route} -> ${response.status}`);
  }
  return leaks;
}

test('a seeker can neither read nor change anything of another seeker', async () => {
  const owner = await insertSeeker({
    _id: ID, name: MARKER, email: `${MARKER}@example.com`, slug: MARKER, parsedProfile: { fullName: MARKER, skills: [{ name: MARKER }] },
    appliedJobs: [{ jobId: String(ID), appliedAt: new Date(), stage: 'applied', notes: MARKER }], comeBackTo: [{ jobId: String(ID), note: MARKER }],
  });
  await insertJob({ _id: ID });
  for (const name of SEEKER_ROWS) {
    await insert(name, {
      _id: ID, userId: ID, jobId: String(ID), name: MARKER, notes: MARKER, answer: MARKER, question: MARKER, answerKey: String(ID), clientName: MARKER,
      contactEmail: owner.email, description: MARKER, requestType: 'erasure', purpose: 'resume_parsing', withdrawnAt: null, submittedAt: new Date(),
      status: name === 'rights_requests' ? 'submitted' : 'done', result: { text: MARKER }, criteria: { keywords: MARKER }, isEnabled: true,
    });
  }
  const names = ['users', ...SEEKER_ROWS];
  const before = await readOwnersRows(names);
  const list = routes.filter((route) => / \/api\/(seeker|dpdp)\//.test(route));
  assert.ok(list.length > 60, `only ${list.length} routes`);
  const own = await findLeaks(list.filter(isRead), cookieFor(owner));
  assert.ok(own.length >= 12, `the owner sees their data in only: ${own}`);
  assert.deepEqual(await findLeaks(list, cookieFor(await insertSeeker())), []);
  assert.equal(await readOwnersRows(names), before, 'and nothing was changed');
});

async function insertFounder(companyId, tag) {
  const user = await findOrCreateEmployerGoogleUser({ googleId: tag, email: `${tag}@company.test`, name: tag, picture: null });
  await linkCompanyToEmployerUser(user._id, companyId);
  await insertCompanyMember({ companyId, employerUserId: user._id, role: 'founder', isFounder: true });
  return `jm_employer_token=${jwt.sign({ employerUserId: String(user._id), email: user.email }, EMPLOYER_JWT_SECRET)}`;
}

test('a company can neither read nor change anything of another company', async () => {
  const company = (fields) => ({ status: 'active', createdAt: new Date(), retentionDays: 365, ...fields });
  await insert('companies', company({ _id: ID, name: MARKER, slug: MARKER }));
  const strangerCompanyId = new ObjectId();
  await insert('companies', company({ _id: strangerCompanyId, name: 'Other', slug: 'other' }));
  await insert('jobs', { _id: ID, companyId: ID, source: 'native', status: 'active', title: MARKER, slug: MARKER, description: MARKER });
  for (const name of COMPANY_ROWS) {
    await insert(name, {
      _id: ID, companyId: ID, postingId: ID, jobId: ID, applicationId: ID, contactId: ID, stageId: ID, currentStageId: ID, assignmentId: ID,
      assignmentSubmissionId: ID, employerUserId: ID, name: MARKER, title: MARKER, label: MARKER, fullName: MARKER, email: `${MARKER}@example.com`,
      body: MARKER, coverNote: MARKER, explanation: MARKER, status: 'proposed', role: 'member', links: [], files: [], createdAt: new Date(),
    });
  }
  const names = ['companies', 'jobs', ...COMPANY_ROWS];
  const before = await readOwnersRows(names);
  const ownerCookie = await insertFounder(ID, 'founder');
  const list = routes.filter((route) => route.includes(' /api/employer/'));
  assert.ok(list.length > 80, `only ${list.length} routes`);
  const own = await findLeaks(list.filter(isRead), ownerCookie);
  assert.ok(own.length >= 12, `the owner sees their data in only: ${own}`);
  assert.deepEqual(await findLeaks(list, await insertFounder(strangerCompanyId, 'stranger')), []);
  assert.equal(await readOwnersRows(names), before, 'and nothing was changed');
});
