// FILE: tests/services/health-scraper-status.test.js
import '../_helpers/test-db.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { col } from '../../src/Db/connection.js';
import { recordScrapeRun } from '../../src/models/admin/scrape-run-model.js';
import { checkScraper } from '../../src/services/health/health-service.js';

const NOW = new Date('2026-12-30T12:00:00Z');
const hoursAgo = (hours) => new Date(NOW.getTime() - hours * 3_600_000);

before(async () => { await dropCollections('jobs', 'scrape_runs'); });
beforeEach(async () => { await dropCollections('jobs', 'scrape_runs'); });
after(async () => { await closeTestDb(); });

test('jobs in the database do not mean the scraper is running', async () => {
  await (await col('jobs')).insertOne({ JobID: 'a', createdAt: NOW });
  assert.deepEqual(await checkScraper(NOW), { status: 'idle', lastRunAt: null });
});

test('a run from this morning is running; one from two days ago is idle', async () => {
  await recordScrapeRun({ siteName: 'Lever Jobs', startedAt: hoursAgo(49), finishedAt: hoursAgo(48) });
  assert.deepEqual(await checkScraper(NOW), { status: 'idle', lastRunAt: hoursAgo(48).toISOString() });
  await recordScrapeRun({ siteName: 'Ashby Jobs', startedAt: hoursAgo(6), finishedAt: hoursAgo(5) });
  assert.deepEqual(await checkScraper(NOW), { status: 'running', lastRunAt: hoursAgo(5).toISOString() });
});
