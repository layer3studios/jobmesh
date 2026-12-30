// The /mcp endpoint, called the way MCP clients call it, for both protocol eras.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

import { closeTestDb } from '../../_helpers/test-db.js';
import { dropSeekerCollections, insertSeeker, insertJob } from '../../_helpers/seeker-fixtures.js';
import { col } from '../../../src/Db/connection.js';
import { createMcpRouter } from '../../../src/api/mcp/mcp-routes.js';
import { ensureJobIndexes } from '../../../src/models/shared/job-indexes.js';

let user;
let scopes;
const verifyAccessToken = async (accessToken) => (accessToken === 'good'
  ? { userId: user._id.toString(), clientId: 'c', scopes, expiresAt: new Date(Date.now() + 60_000) } : null);
const buildApp = (options = {}) => express().use(createMcpRouter({ isFeatureEnabled: async () => true, verifyAccessToken, ...options }));
const app = buildApp();

function rpc(method, params, { token, to = app, headers = {} } = {}) {
  const pending = request(to).post('/mcp').set('Accept', 'application/json, text/event-stream').set(headers);
  if (token) pending.set('Authorization', `Bearer ${token}`);
  return pending.send({ jsonrpc: '2.0', id: 1, method, params });
}
/** The JSON-RPC message, whether it came as JSON or as one server-sent event. */
const readMessage = (response) => (response.type === 'text/event-stream'
  ? JSON.parse(/^data: (.+)$/m.exec(response.text)[1]) : response.body);
const callTool = async (name, args, options) => {
  const response = await rpc('tools/call', { name, arguments: args }, options);
  return { status: response.status, headers: response.headers, message: readMessage(response) };
};

beforeEach(async () => {
  await dropSeekerCollections();
  await ensureJobIndexes();
  user = await insertSeeker({ parsedProfile: { skills: [{ name: 'React' }], experience: [], projects: [], education: [] } });
  scopes = ['jobmesh.read', 'jobmesh.save'];
});
after(async () => { await dropSeekerCollections(); await closeTestDb(); });

test('a 2025 client can connect, and every tool has a title and honest hints', async () => {
  const hello = readMessage(await rpc('initialize', {
    protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' },
  }));
  assert.equal(hello.result.serverInfo.name, 'jobmesh');
  assert.equal(hello.result.protocolVersion, '2025-11-25');
  const { tools } = readMessage(await rpc('tools/list', {})).result;
  assert.deepEqual(tools.map((tool) => tool.name), [
    'search_jobs', 'get_job', 'list_companies', 'match_my_resume', 'save_job', 'list_my_applications',
  ]);
  for (const tool of tools) {
    assert.ok(tool.title && tool.description && tool.outputSchema, tool.name);
    assert.equal(tool.annotations.readOnlyHint, tool.name !== 'save_job');
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.annotations.openWorldHint, false);
    assert.equal(tool.inputSchema.additionalProperties, false);
  }
});

test('search, read and companies work without an account and always link to JobMesh', async () => {
  const job = await insertJob({ DescriptionPlain: 'x'.repeat(9000), PostedDate: new Date() });
  await insertJob({ JobTitle: 'React Lead', Location: 'Berlin, Germany' });
  const closed = await insertJob({ JobTitle: 'Closed React', Status: 'expired' });
  const found = (await callTool('search_jobs', { keywords: 'react', countryCode: 'in' })).message.result.structuredContent;
  assert.deepEqual(found.jobs.map((entry) => entry.title), ['React Developer']);
  assert.match(found.jobs[0].url, new RegExp(`/jobs/${job._id}$`));
  const paged = (await callTool('search_jobs', { limit: 1 })).message.result.structuredContent;
  assert.deepEqual([paged.jobs.length, paged.hasMore], [1, true]);
  const read = (await callTool('get_job', { jobId: String(job._id) })).message.result.structuredContent;
  assert.deepEqual([read.description.length, read.isDescriptionShortened, read.offersVisa], [3500, true, null]);
  const readClosed = (await callTool('get_job', { jobId: String(closed._id) })).message.result.structuredContent;
  assert.deepEqual([read.isOpen, readClosed.isOpen], [true, false]);
  const { companies } = (await callTool('list_companies', { nameContains: 'acm' })).message.result.structuredContent;
  assert.match(companies[0].url, /\/company\/acme$/);
});

test('bad input is refused before the database is asked', async () => {
  for (const [name, args] of [
    ['search_jobs', { keywords: { $gt: '' } }], ['search_jobs', { countryCode: 'ZZ' }], ['search_jobs', { limit: 500 }],
    ['search_jobs', { surprise: true }], ['get_job', { jobId: 'abc' }],
  ]) {
    const { message } = await callTool(name, args);
    assert.ok(message.error || message.result.isError, JSON.stringify(args));
  }
  const missing = (await callTool('get_job', { jobId: '0'.repeat(24) })).message.result;
  assert.deepEqual([missing.isError, missing.content[0].text], [true, 'Job not found']);
});

test('an account tool without a token asks the app to sign in', async () => {
  const { status, headers, message } = await callTool('list_my_applications', {});
  assert.equal(status, 401);
  assert.match(headers['www-authenticate'], /^Bearer resource_metadata="http.+\/\.well-known\/oauth-protected-resource\/mcp"/);
  assert.match(message.result._meta['mcp/www_authenticate'][0], /error="invalid_token"/);
  assert.equal((await callTool('search_jobs', {}, { token: 'expired' })).status, 401);
  scopes = ['jobmesh.read'];
  const refused = await callTool('save_job', { jobId: '0'.repeat(24) }, { token: 'good' });
  assert.equal(refused.status, 403);
  assert.match(refused.headers['www-authenticate'], /scope="jobmesh\.save", error="insufficient_scope"/);
});

test('account tools use the token\'s user, and keep notes private', async () => {
  const job = await insertJob();
  const users = await col('users');
  await users.updateOne({ _id: user._id }, { $set: {
    appliedJobs: [{ jobId: String(job._id), jobTitle: 'React Developer', company: 'Acme', appliedAt: new Date(), stage: 'applied' }],
    comeBackTo: [{ jobId: 'older', note: 'keep me', addedAt: new Date() }],
  } });
  const run = async (name, args) => (await callTool(name, args, { token: 'good' })).message.result.structuredContent;
  assert.equal((await run('match_my_resume', { jobId: String(job._id) })).skillsLabel, '1 of 1 skills');
  assert.equal((await run('save_job', { jobId: String(job._id) })).wasAlreadySaved, false);
  assert.equal((await run('save_job', { jobId: String(job._id) })).wasAlreadySaved, true);
  assert.deepEqual((await users.findOne({ _id: user._id })).comeBackTo.map((saved) => saved.note), ['keep me', '']);
  const { applications, totalCount } = await run('list_my_applications', {});
  assert.equal(totalCount, 1);
  assert.equal(applications[0].notes, undefined);
});

test('foreign websites, floods, broken JSON and the off switch are handled', async () => {
  assert.equal((await rpc('tools/list', {}, { headers: { Origin: 'https://evil.test' } })).status, 403);
  const broken = await request(app).post('/mcp').type('json').send('{nope');
  assert.deepEqual([broken.status, broken.body.error.code], [400, -32700]);
  assert.equal((await rpc('tools/list', {}, { to: buildApp({ isFeatureEnabled: async () => false }) })).status, 503);
  const limited = buildApp({ userCallsPerMinute: 1 });
  assert.equal((await rpc('tools/list', {}, { to: limited, token: 'good' })).status, 200);
  assert.equal((await rpc('tools/list', {}, { to: limited, token: 'good' })).status, 429);
  assert.equal((await request(app).get('/mcp').set('Accept', 'text/event-stream')).status, 405);
});
