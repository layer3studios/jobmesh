// One person's whole time on JobMesh, through the real routes: sign up, alerts, resume
// tools, tracker, a connected assistant, and deleting the account. Only Google, the AI,
// the email sender and the clock are fake.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import request from 'supertest';

import { closeTestDb } from '../_helpers/test-db.js';
import { createFakeSender, dropSeekerCollections, insertJob } from '../_helpers/seeker-fixtures.js';
import { col } from '../../src/Db/connection.js';
import { registerRoutes } from '../../src/register-routes.js';
import { saveHiringEmails } from '../../src/models/explore/hiring-email-model.js';
import { ensureJobIndexes } from '../../src/models/shared/job-indexes.js';
import { ensureSeekerFeatureIndexes } from '../../src/models/seeker/seeker-feature-indexes.js';
import { MCP_RESOURCE_URL } from '../../src/services/mcp/mcp-settings.js';
import { clearCompanyProfileCache } from '../../src/services/explore/company-profile-service.js';
import { requestInterviewPrep } from '../../src/services/seeker/outreach/interview-prep-service.js';
import { runNextAiTask } from '../../src/services/seeker/ai/ai-task-worker.js';
import { runUserEmailSweep } from '../../src/services/seeker/user-email/user-email-worker.js';
import { scheduleCleanupTasks } from '../../src/tasks/cleanup-schedule.js';
import { processErasureRequests } from '../../src/tasks/process-erasure-requests.js';

const DAY = 86_400_000;
const COLLECTIONS = [
  'hiring_emails', 'application_tracker', 'saved_answers', 'seeker_ai_tasks', 'seeker_daily_usage', 'oauth_clients',
  'oauth_grants', 'consents', 'rights_requests', 'audit_log', 'contacts', 'feature_flags',
];
const daysFromNow = (days) => new Date(Date.now() + days * DAY);
const app = express();
registerRoutes(app);

let cookie;
let job;
const call = async (method, path, body) => {
  const response = await request(app)[method](path).set('Cookie', cookie).set('User-Agent', 'test').send(body);
  return { status: response.status, body: response.body, data: response.body.data };
};
/** The nightly job as the server schedules it, on another day. Returns how many accounts it erased. */
async function runErasureJob(now, { isPaused = false } = {}) {
  let processed = 0;
  const run = async () => { ({ processed } = await processErasureRequests({ now })); };
  await scheduleCleanupTasks({ schedule: () => {} }, {
    tasks: [{ name: 'erasure', flagName: 'erasureCronEnabled', run }], isFeatureEnabled: async () => !isPaused,
  }).erasure();
  return processed;
}
const sweep = (now, sender) => runUserEmailSweep({ now }, {
  isFeatureEnabled: async () => true, isEmailConfigured: () => true, dailyCap: 100, sendEmail: sender.sendEmail,
});

async function signUp(profile) {
  mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => profile }));
  const response = await request(app).post('/api/seeker/auth/google').send({ credential: 'from-google' });
  assert.equal(response.status, 200);
  [cookie] = response.headers['set-cookie'][0].split(';');
  return response.body.user;
}

before(async () => {
  await dropSeekerCollections(...COLLECTIONS);
  await ensureJobIndexes();
  await ensureSeekerFeatureIndexes();
  job = await insertJob({
    JobTitle: 'React Intern', ApplicationURL: 'https://boards.test/acme/1', closesAt: daysFromNow(3), closesAtQuote: 'Apply by Sunday',
    DescriptionPlain: 'React and Docker.', autoTags: { techStack: ['React', 'Docker'] }, opportunityType: 'internship',
  });
  await insertJob({ JobTitle: 'React Developer', Location: 'Berlin, Germany' });
  await saveHiringEmails([{
    email: 'careers@acme.test', companyKey: 'acme', companyName: 'Acme', quote: 'Write to careers@acme.test', sourceType: 'job-post', sourceUrl: job.ApplicationURL,
  }]);
  clearCompanyProfileCache();
});
after(async () => { mock.restoreAll(); await dropSeekerCollections(...COLLECTIONS); await closeTestDb(); });

test('sign up, and stay signed in', async () => {
  const user = await signUp({ sub: 'google-1', email: 'asha@example.com', name: 'Asha Rao', picture: null });
  assert.equal(user.email, 'asha@example.com');
  assert.equal((await call('get', '/api/seeker/auth/me')).body.name, 'Asha Rao');
});

test('save an alert, get it once, and unsubscribe from the link in it', async () => {
  const criteria = { keywords: 'react', countryCode: 'IN', opportunityType: 'internship' };
  assert.equal((await call('post', '/api/seeker/alerts/preview', { criteria })).data.matchCount, 1);
  const { status, data: alert } = await call('post', '/api/seeker/alerts', { criteria, timezoneId: 'Asia/Kolkata', isEnabled: true });
  assert.equal(status, 201);

  const sender = createFakeSender();
  await sweep(daysFromNow(1.1), sender);
  await sweep(daysFromNow(2.2), sender);
  assert.equal(sender.messages.length, 1, 'the same job is never sent twice');
  const [message] = sender.messages;
  assert.equal(message.to, 'asha@example.com');
  assert.match(message.text, /React Intern/);
  assert.doesNotMatch(message.text, /Berlin/);

  const link = new URL(/<([^>]+)>/.exec(message.headers['List-Unsubscribe'])[1]);
  const page = await request(app).get(link.pathname + link.search);
  assert.match(page.text, /Unsubscribe\?/);
  assert.equal((await call('get', `/api/seeker/alerts/${alert.id}`)).data.isEnabled, true, 'opening the link changes nothing');
  assert.equal((await request(app).post(link.pathname + link.search)).status, 200);
  assert.equal((await call('get', `/api/seeker/alerts/${alert.id}`)).data.isEnabled, false);
});

test('resume match, cold email and interview preparation', async () => {
  await (await col('users')).updateOne({ email: 'asha@example.com' }, { $set: { parsedProfile: {
    fullName: 'Asha Rao', skills: [{ name: 'React' }], experience: [], education: [], totalExperienceYears: 0,
    projects: [{ name: 'Campus Shop', description: 'A shop', technologies: ['React'] }],
  } } });
  const match = await call('get', `/api/seeker/career/jobs/${job._id}/match`);
  assert.equal(match.data.skills.label, '1 of 2 skills');

  assert.equal((await call('post', '/api/seeker/career/cold-emails', { jobId: String(job._id) })).body.code, 'CONSENT_REQUIRED');
  const { version } = (await request(app).get('/api/dpdp/notice-version')).body;
  const consent = await call('post', '/api/dpdp/consents', { purpose: 'resume_parsing', dataItems: ['resume'], noticeVersion: version, method: 'checkbox' });
  assert.equal(consent.status, 201, JSON.stringify(consent.body));

  const email = await call('post', '/api/seeker/career/cold-emails', { jobId: String(job._id) });
  assert.deepEqual([email.data.to, email.data.recipientSource], ['careers@acme.test', 'published']);
  assert.match(email.data.draft.body, /React Intern/);

  const prep = await call('post', `/api/seeker/career/jobs/${job._id}/interview-prep`);
  assert.ok(prep.data.basic.questions.some(({ question }) => question.includes('Campus Shop')));
  assert.equal(prep.data.ai.status, 'unavailable', 'no AI key: the rules still answer');
  const user = await (await col('users')).findOne({ email: 'asha@example.com' });
  const queued = await requestInterviewPrep(String(user._id), String(job._id), { isAiAvailable: () => true });
  const questions = ['What is a hook?', 'When does a component render?', 'What is a key?', 'How do you test a form?', 'Why Docker?']
    .map((question) => ({ type: 'technical', question, howToAnswer: 'Say what it is for.' }));
  const answer = { questions, topics: [{ name: 'Docker', whatToRevise: ['Images'] }] };
  await runNextAiTask({}, { getClient: () => ({ generateContent: async () => JSON.stringify(answer) }) });
  const task = await call('get', `/api/seeker/career/ai-tasks/${queued.ai.taskId}`);
  assert.deepEqual([task.data.status, task.data.result.questions[0].question], ['done', 'What is a hook?']);
});

test('the tracker follows an application', async () => {
  assert.equal((await call('post', `/api/seeker/me/applied/${job._id}`)).status, 200);
  const moved = await call('patch', `/api/seeker/tracker/${job._id}`, { stage: 'interview', notes: 'Call with Priya' });
  assert.deepEqual([moved.data.stage, moved.data.notes], ['interview', 'Call with Priya']);
  assert.equal((await call('get', '/api/seeker/tracker')).data.stageCounts.interview, 1);
});

test('an assistant searches jobs, and after sign-in reads the applications', async () => {
  const callTool = async (name, args, accessToken) => {
    const pending = request(app).post('/mcp').set('Accept', 'application/json, text/event-stream');
    if (accessToken) pending.set('Authorization', `Bearer ${accessToken}`);
    const response = await pending.send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
    if (response.status !== 200) return { status: response.status };
    const message = response.type === 'text/event-stream' ? JSON.parse(/^data: (.+)$/m.exec(response.text)[1]) : response.body;
    return { status: 200, content: message.result.structuredContent };
  };
  const found = await callTool('search_jobs', { keywords: 'react', countryCode: 'IN', type: 'internship' });
  assert.deepEqual(found.content.jobs.map((entry) => entry.title), ['React Intern']);
  assert.equal((await callTool('list_my_applications', {})).status, 401);

  const redirectUri = 'https://claude.ai/api/mcp/auth_callback';
  const verifier = 'v'.repeat(50);
  const { client_id: clientId } = (await request(app).post('/oauth/register').send({ client_name: 'Claude', redirect_uris: [redirectUri] })).body;
  const consentPage = await request(app).get('/oauth/authorize').set('Cookie', cookie).query({
    response_type: 'code', client_id: clientId, redirect_uri: redirectUri, state: 's', resource: MCP_RESOURCE_URL,
    code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  });
  const allowed = await request(app).post('/oauth/authorize').type('form').set('Cookie', cookie)
    .send({ consent_token: /name="consent_token" value="([^"]+)"/.exec(consentPage.text)[1], decision: 'allow' });
  const code = new URL(allowed.headers.location).searchParams.get('code');
  const { access_token: accessToken } = (await request(app).post('/oauth/token').type('form')
    .send({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: redirectUri })).body;
  const mine = await callTool('list_my_applications', {}, accessToken);
  assert.deepEqual(mine.content.applications.map((entry) => entry.stage), ['interview']);
  assert.doesNotMatch(JSON.stringify(mine.content), /Priya/);
});

test('ask for deletion, change your mind, ask again, and be gone after seven days', async () => {
  const ask = () => call('post', '/api/dpdp/rights-requests', { requestType: 'erasure' });
  const first = (await ask()).body.request;
  const cancelled = await call('post', `/api/dpdp/rights-requests/${first.id}/cancel`);
  assert.equal(cancelled.body.request.status, 'cancelled');
  assert.equal(await runErasureJob(daysFromNow(8)), 0);

  assert.equal((await ask()).status, 201);
  assert.equal(await runErasureJob(daysFromNow(6.9)), 0);
  assert.equal((await call('get', '/api/seeker/tracker')).status, 200, 'still a member until then');
  assert.equal(await runErasureJob(daysFromNow(7.1), { isPaused: true }), 0, 'the pause flag holds it');
  assert.equal(await runErasureJob(daysFromNow(7.1)), 1);
  assert.equal((await call('get', '/api/seeker/tracker')).status, 401);
  for (const name of ['users', 'job_alerts', 'application_tracker', 'oauth_grants', 'seeker_ai_tasks']) {
    assert.equal(await (await col(name)).countDocuments(), 0, name);
  }
});
