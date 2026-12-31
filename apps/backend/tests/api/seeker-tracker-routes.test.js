// The application tracker and saved answers.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

import { closeTestDb } from '../_helpers/test-db.js';
import {
  dropSeekerCollections, insertSeeker, insertJob, cookieFor, buildSeekerApp,
} from '../_helpers/seeker-fixtures.js';
import meRouter from '../../src/api/seeker/seeker-me-routes.js';
import { savedAnswerRouter, trackerRouter } from '../../src/api/seeker/seeker-tracker-routes.js';
import { ensureSeekerFeatureIndexes } from '../../src/models/seeker/seeker-feature-indexes.js';

const COLLECTIONS = ['application_tracker', 'saved_answers'];
const app = buildSeekerApp('/api', express.Router()
  .use('/tracker', trackerRouter).use('/saved-answers', savedAnswerRouter).use('/me', meRouter));
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000);

let user;
let job;
const call = (method, path, body, as = user) => request(app)[method](`/api${path}`).set('Cookie', cookieFor(as)).send(body);

beforeEach(async () => {
  await dropSeekerCollections(...COLLECTIONS);
  await ensureSeekerFeatureIndexes();
  job = await insertJob();
  user = await insertSeeker({
    appliedJobs: [{ jobId: String(job._id), jobTitle: 'React Developer', company: 'Acme', appliedAt: daysAgo(6), stage: 'applied', stageUpdatedAt: daysAgo(6) }],
  });
});
after(async () => { await dropSeekerCollections(...COLLECTIONS); await closeTestDb(); });

test('an application waiting five days is due a follow-up, until it is sent', async () => {
  const path = `/tracker/${job._id}`;
  const list = (await call('get', '/tracker?followUpDue=true')).body.data;
  assert.equal(list.applications.length, 1);
  assert.equal(list.followUpDueCount, 1);
  const { draft } = (await call('post', `${path}/follow-up-draft`, { recipientEmail: 'hr@acme.test' })).body.data;
  assert.match(draft.body, /React Developer role at Acme on \d+ \w+/);
  const after = (await call('post', `${path}/followed-up`)).body.data;
  assert.equal(after.followUp.isDue, false);
  assert.equal(after.history[0].type, 'followed_up');
});

test('stage, notes and dates are saved with a history, also from the old stage route', async () => {
  const path = `/tracker/${job._id}`;
  const updated = await call('patch', path, { stage: 'assessment', notes: 'Test on Friday', interviewAt: '2027-02-01T10:00:00Z' });
  assert.equal(updated.body.data.stage, 'assessment');
  assert.equal(updated.body.data.interviewAt, '2027-02-01T10:00:00.000Z');
  assert.equal(updated.body.data.followUp.isDue, false); // a new stage starts a new wait
  assert.equal((await call('patch', `/me/applied/${job._id}/stage`, { stage: 'offer' })).status, 200);
  const { history } = (await call('get', path)).body.data;
  assert.deepEqual(history.filter((entry) => entry.type === 'stage_changed').map(({ from, to }) => [from, to]), [
    ['assessment', 'offer'], ['applied', 'assessment'],
  ]);
  assert.equal((await call('get', '/tracker')).body.data.stageCounts.offer, 1);
});

test('a bad update saves nothing, and strangers see nothing', async () => {
  const path = `/tracker/${job._id}`;
  assert.equal((await call('patch', path, { stage: 'offer', interviewAt: 'soon' })).status, 400);
  assert.equal((await call('get', path)).body.data.stage, 'applied');
  assert.equal((await call('patch', path, { stage: 'dream' })).status, 400);
  assert.equal((await call('get', path, undefined, await insertSeeker())).status, 404);
});

test('removing an application removes its notes', async () => {
  await call('patch', `/tracker/${job._id}`, { notes: 'private' });
  await call('delete', `/me/applied/${job._id}`);
  await call('post', `/me/applied/${job._id}`);
  assert.equal((await call('get', `/tracker/${job._id}`)).body.data.notes, '');
});

test('saved answers: common questions, own questions, replace, delete, private', async () => {
  const saved = await call('put', '/saved-answers/notice_period', { answer: 'Immediately' });
  assert.equal(saved.body.data.question, 'When can you start?');
  assert.equal((await call('put', '/saved-answers/my_own', { answer: 'x' })).status, 400); // needs its question
  await call('put', '/saved-answers/my_own', { question: 'Tabs?', answer: 'Spaces' });
  await call('put', '/saved-answers/my_own', { answer: 'Tabs' });
  const { answers, suggestedQuestions } = (await call('get', '/saved-answers')).body.data;
  assert.deepEqual(answers.map(({ answerKey, answer }) => [answerKey, answer]), [['my_own', 'Tabs'], ['notice_period', 'Immediately']]);
  assert.ok(!suggestedQuestions.some(({ answerKey }) => answerKey === 'notice_period'));
  assert.equal((await call('put', '/saved-answers/Bad-Key', { question: 'q', answer: 'a' })).status, 400);
  assert.equal((await call('get', '/saved-answers', undefined, await insertSeeker())).body.data.answers.length, 0);
  assert.equal((await call('delete', '/saved-answers/my_own')).status, 200);
  assert.equal((await call('delete', '/saved-answers/my_own')).status, 404);
});
