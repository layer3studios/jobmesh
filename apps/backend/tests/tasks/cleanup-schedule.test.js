// FILE: tests/tasks/cleanup-schedule.test.js
import '../_helpers/test-db.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import cron from 'node-cron';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { col } from '../../src/Db/connection.js';
import { CLEANUP_TASKS, scheduleCleanupTasks } from '../../src/tasks/cleanup-schedule.js';

const COLLECTIONS = ['jobs', 'companies', 'feature_flags', 'rights_requests'];
before(async () => { await dropCollections(...COLLECTIONS); });
after(async () => { await closeTestDb(); });

const recordingCron = () => {
  const schedules = [];
  return { schedules, schedule: (expression) => schedules.push(expression) };
};
const allow = async () => true;

test('all three tasks are scheduled, at valid and different times', () => {
  const fakeCron = recordingCron();
  scheduleCleanupTasks(fakeCron);
  assert.deepEqual(fakeCron.schedules, ['0 2 * * *', '30 2 * * *', '0 3 * * *']);
  assert.ok(fakeCron.schedules.every((expression) => cron.validate(expression)));
  assert.equal(new Set(CLEANUP_TASKS.map((task) => task.flagName)).size, 3);
});

test('a long task delays the next one, and is not queued twice', async () => {
  const events = [];
  let finishFirst;
  const handlers = scheduleCleanupTasks(recordingCron(), {
    isFeatureEnabled: allow,
    tasks: [
      { name: 'first', run: () => new Promise((resolve) => { events.push('first start'); finishFirst = () => { events.push('first end'); resolve(); }; }) },
      { name: 'second', run: async () => { events.push('second start'); } },
    ],
  });
  handlers.first();
  const allDone = handlers.second();
  handlers.first(); // still running
  await new Promise((resolve) => { setImmediate(resolve); });
  assert.deepEqual(events, ['first start']);
  finishFirst();
  await allDone;
  assert.deepEqual(events, ['first start', 'first end', 'second start']);
});

test('a failing task neither rejects nor blocks the next', async () => {
  let hasRun = false;
  const handlers = scheduleCleanupTasks(recordingCron(), {
    isFeatureEnabled: allow,
    tasks: [
      { name: 'broken', run: async () => { throw new Error('boom'); } },
      { name: 'healthy', run: async () => { hasRun = true; } },
    ],
  });
  await handlers.broken();
  await handlers.healthy();
  assert.equal(hasRun, true);
});

test('with default flags, deadlines run, erasure does not, and the connection stays open', async () => {
  const jobs = await col('jobs');
  await jobs.insertOne({
    source: 'native', status: 'active', title: 'Engineer', autoCloseOnDeadline: true, applicationDeadline: new Date('2026-01-01'),
  });
  const requests = await col('rights_requests');
  await requests.insertOne({
    requestType: 'erasure', status: 'submitted', contactEmail: 'person@example.com', dueBy: new Date(),
    submittedAt: new Date(Date.now() - 8 * 86_400_000), // past the 7 days to cancel
  });

  const handlers = scheduleCleanupTasks(recordingCron());
  for (const { name } of CLEANUP_TASKS) await handlers[name]();

  assert.equal((await jobs.findOne({})).status, 'closed');
  assert.equal((await requests.findOne({})).status, 'submitted');
});

test('erasure runs once its flag is switched on', async () => {
  await (await col('feature_flags')).updateOne({ _id: 'config' }, { $set: { erasureCronEnabled: true } }, { upsert: true });
  await scheduleCleanupTasks(recordingCron())['erasure requests']();
  assert.equal((await (await col('rights_requests')).findOne({})).status, 'fulfilled');
});
