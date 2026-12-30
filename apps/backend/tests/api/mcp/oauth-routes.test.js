// The connect flow for MCP apps, from registration to disconnecting.
import '../../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';

import { closeTestDb } from '../../_helpers/test-db.js';
import { dropSeekerCollections, insertSeeker, cookieFor } from '../../_helpers/seeker-fixtures.js';
import { col } from '../../../src/Db/connection.js';
import { registerRoutes } from '../../../src/register-routes.js';
import { ensureSeekerFeatureIndexes } from '../../../src/models/seeker/seeker-feature-indexes.js';
import { refreshGrant } from '../../../src/models/seeker/oauth-grant-model.js';
import { MCP_RESOURCE_URL } from '../../../src/services/mcp/mcp-settings.js';
import { buildSeekerDataExport, eraseSeekerData } from '../../../src/services/dpdp/seeker-data-service.js';

const COLLECTIONS = ['oauth_clients', 'oauth_grants', 'feature_flags'];
const REDIRECT_URI = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'v'.repeat(50);
const CHALLENGE = crypto.createHash('sha256').update(VERIFIER).digest('base64url');
const app = express();
registerRoutes(app);

let user;
beforeEach(async () => {
  await dropSeekerCollections(...COLLECTIONS);
  await ensureSeekerFeatureIndexes();
  user = await insertSeeker();
});
after(async () => { await dropSeekerCollections(...COLLECTIONS); await closeTestDb(); });

const register = (fields = {}) => request(app).post('/oauth/register')
  .send({ client_name: 'Claude', redirect_uris: [REDIRECT_URI], ...fields });
const authorizeQuery = (clientId, fields = {}) => ({
  response_type: 'code', client_id: clientId, redirect_uri: REDIRECT_URI, code_challenge: CHALLENGE,
  code_challenge_method: 'S256', state: 'xyz', resource: MCP_RESOURCE_URL, ...fields,
});
const openConsent = (query, as = user) => request(app).get('/oauth/authorize').query(query).set('Cookie', cookieFor(as));
const readConsentToken = (page) => /name="consent_token" value="([^"]+)"/.exec(page.text)[1];
const decide = (consentToken, decision, as = user) => request(app).post('/oauth/authorize').type('form')
  .set('Cookie', cookieFor(as)).send({ consent_token: consentToken, decision });
const token = (fields) => request(app).post('/oauth/token').type('form').send(fields);

async function connect(query = {}) {
  const clientId = (await register()).body.client_id;
  const consentToken = readConsentToken(await openConsent(authorizeQuery(clientId, query)));
  const location = new URL((await decide(consentToken, 'allow')).headers.location);
  const code = location.searchParams.get('code');
  const exchange = (fields = {}) => token({
    grant_type: 'authorization_code', client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: REDIRECT_URI, ...fields,
  });
  return { clientId, location, code, exchange };
}

test('the metadata tells apps where to go, with PKCE and no secrets', async () => {
  const resource = (await request(app).get('/.well-known/oauth-protected-resource/mcp')).body;
  assert.equal(resource.resource, MCP_RESOURCE_URL);
  const server = (await request(app).get('/.well-known/oauth-authorization-server')).body;
  assert.equal(resource.authorization_servers[0], server.issuer);
  assert.deepEqual(server.code_challenge_methods_supported, ['S256']);
  assert.deepEqual(server.token_endpoint_auth_methods_supported, ['none']);
});

test('the whole flow gives a token, and only hashes are stored', async () => {
  const { location, exchange } = await connect();
  assert.equal(location.origin + location.pathname, REDIRECT_URI);
  assert.equal(location.searchParams.get('state'), 'xyz');
  assert.ok(location.searchParams.get('iss'));
  const { status, body, headers } = await exchange({ resource: MCP_RESOURCE_URL });
  assert.equal(status, 200);
  assert.equal(headers['cache-control'], 'no-store');
  assert.deepEqual([body.token_type, body.scope], ['Bearer', 'jobmesh.read jobmesh.save']);
  const stored = JSON.stringify(await (await col('oauth_grants')).findOne());
  assert.ok(!stored.includes(body.access_token) && !stored.includes(body.refresh_token));
});

test('a wrong verifier, client, address or a second use of the code gives nothing', async () => {
  const { exchange } = await connect();
  assert.equal((await exchange({ code_verifier: 'w'.repeat(50) })).body.error, 'invalid_grant');
  assert.equal((await exchange({ code_verifier: undefined })).body.error, 'invalid_grant');
  assert.equal((await exchange({ redirect_uri: 'https://claude.ai/other' })).body.error, 'invalid_grant');
  assert.equal((await exchange({ client_id: 'someone-else' })).status, 401);
  const other = (await register()).body.client_id;
  assert.equal((await exchange({ client_id: other })).body.error, 'invalid_grant');
  assert.equal((await exchange({ resource: 'https://other.test/mcp' })).body.error, 'invalid_target');
  assert.equal((await exchange()).status, 200);
  assert.equal((await exchange()).body.error, 'invalid_grant');
  assert.equal(await (await col('oauth_grants')).countDocuments(), 0); // a copied code ends the connection
});

test('refresh tokens rotate, and an old one used later ends the connection', async () => {
  const { clientId, exchange } = await connect();
  const first = (await exchange()).body;
  const refresh = (refreshToken) => token({ grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken });
  const second = (await refresh(first.refresh_token)).body;
  assert.notEqual(second.refresh_token, first.refresh_token);
  const retried = (await refresh(first.refresh_token)).body; // the answer got lost: once more is fine
  assert.ok(retried.access_token);
  assert.equal(await refreshGrant(first.refresh_token, clientId, new Date(Date.now() + 120_000)), null);
  assert.equal((await refresh(retried.refresh_token)).body.error, 'invalid_grant');
});

test('an unknown app or address is never redirected to', async () => {
  const clientId = (await register()).body.client_id;
  for (const query of [authorizeQuery('nobody'), authorizeQuery(clientId, { redirect_uri: 'https://evil.test/' })]) {
    const page = await openConsent(query);
    assert.deepEqual([page.status, page.headers.location], [400, undefined]);
  }
  for (const redirectUri of ['http://evil.test/', 'javascript:alert(1)', 'https://a.test/#x']) {
    assert.equal((await register({ redirect_uris: [redirectUri] })).body.error, 'invalid_redirect_uri');
  }
  const noPkce = await openConsent(authorizeQuery(clientId, { code_challenge_method: 'plain' }));
  assert.equal(new URL(noPkce.headers.location).searchParams.get('error'), 'invalid_request');
});

test('an app on the user\'s computer may use any port', async () => {
  const clientId = (await register({ redirect_uris: ['http://localhost:3118/callback'] })).body.client_id;
  const open = (redirectUri) => openConsent(authorizeQuery(clientId, { redirect_uri: redirectUri }));
  assert.equal((await open('http://localhost:50111/callback')).status, 200);
  assert.equal((await open('http://localhost:50111/other')).status, 400);
});

test('consent: sign-in first, safe text, no framing, bound to one user, can be refused', async () => {
  const clientId = (await register({ client_name: '<b>JobMesh</b> "Official"' })).body.client_id;
  const query = authorizeQuery(clientId);
  assert.match((await request(app).get('/oauth/authorize').query(query)).text, /Sign in to JobMesh first/);
  const page = await openConsent(query);
  assert.doesNotMatch(page.text, /<b>/);
  assert.match(page.text, /claude\.ai/);
  assert.equal(page.headers['x-frame-options'], 'DENY');
  const consentToken = readConsentToken(page);
  assert.equal((await decide(consentToken, 'allow', await insertSeeker())).status, 400);
  assert.equal((await decide('forged', 'allow')).status, 400);
  // The consent token must not work as a login.
  assert.equal((await request(app).get('/api/seeker/me').set('Cookie', `tj_token=${consentToken}`)).status, 401);
  const refused = new URL((await decide(consentToken, 'deny')).headers.location);
  assert.equal(refused.searchParams.get('error'), 'access_denied');
  assert.equal(await (await col('oauth_grants')).countDocuments(), 0);
});

test('a user sees and disconnects their own apps; export and erasure cover them', async () => {
  const { exchange } = await connect();
  await exchange();
  const stranger = await insertSeeker();
  const list = (as) => request(app).get('/api/seeker/connected-apps').set('Cookie', cookieFor(as));
  const [connection] = (await list(user)).body.data;
  assert.deepEqual([connection.name, connection.host], ['Claude', 'claude.ai']);
  assert.deepEqual((await list(stranger)).body.data, []);
  const disconnect = (as) => request(app).delete(`/api/seeker/connected-apps/${connection.id}`).set('Cookie', cookieFor(as));
  assert.equal((await disconnect(stranger)).status, 404);
  const { connectedApps } = await buildSeekerDataExport(user._id);
  assert.equal(connectedApps.length, 1);
  assert.doesNotMatch(JSON.stringify(connectedApps), /Hash/);
  assert.equal((await disconnect(user)).status, 200);
  await (await connect()).exchange();
  await eraseSeekerData(user._id);
  assert.equal(await (await col('oauth_grants')).countDocuments(), 0);
});
