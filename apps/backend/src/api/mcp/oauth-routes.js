// FILE: src/api/mcp/oauth-routes.js
// The sign-in flow for the MCP connector (OAuth 2.1 with PKCE): metadata, app
// registration, consent, tokens and revocation. The user signs in on JobMesh as
// always; the app only ever gets a token that works for the MCP address.

import express, { Router } from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';

import { JWT_SECRET } from '../../env.js';
import { optionalAuth } from '../../middleware/require-seeker-middleware.js';
import {
  extendOauthClient, getOauthClient, registerOauthClient,
} from '../../models/seeker/oauth-client-model.js';
import { createGrant, deleteGrantByToken } from '../../models/seeker/oauth-grant-model.js';
import { ALL_MCP_SCOPES, MCP_ISSUER, MCP_RESOURCE_URL } from '../../services/mcp/mcp-settings.js';
import { sendConsentPage, sendErrorPage, sendSignInPage } from '../../services/mcp/oauth-consent-page.js';
import {
  buildRedirect, isRegisteredRedirectUri, OauthError, readAuthorizationRequest, readRegistration,
} from '../../services/mcp/oauth-request-helpers.js';
import { exchangeToken } from '../../services/mcp/oauth-token-service.js';

const CONSENT_AUDIENCE = 'mcp-consent';
const HOUR_MILLISECONDS = 60 * 60_000;
/** One bucket for everyone: apps register from a few shared addresses, not one per user. */
const registrationLimiter = rateLimit({
  windowMs: HOUR_MILLISECONDS, limit: 300, standardHeaders: true, legacyHeaders: false,
  keyGenerator: () => 'all', message: { error: 'temporarily_unavailable' },
});

const AUTHORIZATION_SERVER_METADATA = Object.freeze({
  issuer: MCP_ISSUER,
  authorization_endpoint: `${MCP_ISSUER}/oauth/authorize`,
  token_endpoint: `${MCP_ISSUER}/oauth/token`,
  registration_endpoint: `${MCP_ISSUER}/oauth/register`,
  revocation_endpoint: `${MCP_ISSUER}/oauth/revoke`,
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'],
  revocation_endpoint_auth_methods_supported: ['none'],
  scopes_supported: ALL_MCP_SCOPES,
  authorization_response_iss_parameter_supported: true,
});

const RESOURCE_METADATA = Object.freeze({
  resource: MCP_RESOURCE_URL,
  authorization_servers: [MCP_ISSUER],
  scopes_supported: ALL_MCP_SCOPES,
  bearer_methods_supported: ['header'],
  resource_name: 'JobMesh',
});

/** Runs a handler and answers OAuth errors in the shape apps expect. */
const oauthHandler = (handle) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await handle(req, res);
  } catch (error) {
    if (error instanceof OauthError) {
      res.status(error.status).json({ error: error.errorCode, error_description: error.message });
      return;
    }
    console.error(`[oauth] ${req.path} failed:`, error.message);
    res.status(500).json({ error: 'server_error' });
  }
};

/** The client and redirect address, or null after an error page was sent. */
async function readTrustedTarget(query, res) {
  const client = await getOauthClient(query.client_id);
  if (!client) {
    sendErrorPage(res, 'This app is not registered with JobMesh. Remove the connector and add it again.');
    return null;
  }
  const redirectUri = query.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : null);
  if (typeof redirectUri !== 'string' || !isRegisteredRedirectUri(redirectUri, client.redirectUris)) {
    sendErrorPage(res, 'This app asked to send you to an address it did not register.');
    return null;
  }
  return { client, redirectUri };
}

async function showConsent(req, res) {
  const target = await readTrustedTarget(req.query, res);
  if (!target) return;
  const { client, redirectUri } = target;
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;
  let request;
  try {
    request = readAuthorizationRequest(req.query);
  } catch (error) {
    if (!(error instanceof OauthError)) throw error;
    res.redirect(302, buildRedirect(redirectUri, { error: error.errorCode, error_description: error.message, state }));
    return;
  }
  if (!req.user) {
    sendSignInPage(res, req.originalUrl);
    return;
  }
  // Everything the user is about to approve is signed, together with who they are, so
  // the form cannot be changed or sent for them by another site. `sub`, not `userId`:
  // this token must never work as a login cookie.
  const consentToken = jwt.sign(
    { sub: req.user.userId, clientId: client._id, clientName: client.clientName, redirectUri, state, ...request },
    JWT_SECRET, { expiresIn: '10m', audience: CONSENT_AUDIENCE },
  );
  sendConsentPage(res, {
    clientName: client.clientName, redirectUri, scopes: request.scopes, userEmail: req.user.email, consentToken,
  });
}

function readConsentToken(token, user) {
  try {
    const consent = jwt.verify(String(token ?? ''), JWT_SECRET, { audience: CONSENT_AUDIENCE });
    return user && consent.sub === user.userId ? consent : null;
  } catch {
    return null;
  }
}

async function saveConsent(req, res) {
  const consent = readConsentToken(req.body?.consent_token, req.user);
  if (!consent) {
    sendErrorPage(res, 'This page is out of date. Go back to the app and connect again.');
    return;
  }
  const { redirectUri, state, clientId } = consent;
  if (req.body.decision !== 'allow') {
    res.redirect(302, buildRedirect(redirectUri, { error: 'access_denied', state }));
    return;
  }
  const code = await createGrant({ ...consent, userId: consent.sub });
  await extendOauthClient(clientId);
  res.redirect(302, buildRedirect(redirectUri, { code, state }));
}

export function createOauthRouter() {
  const router = Router();
  const readForm = express.urlencoded({ extended: false, limit: '20kb' });

  router.get('/.well-known/oauth-authorization-server', (_req, res) => { res.json(AUTHORIZATION_SERVER_METADATA); });
  router.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'],
    (_req, res) => { res.json(RESOURCE_METADATA); });

  router.post('/oauth/register', registrationLimiter, express.json({ limit: '20kb' }), oauthHandler(async (req, res) => {
    const client = await registerOauthClient(readRegistration(req.body));
    res.status(201).json({
      client_id: client._id, client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      client_name: client.clientName, redirect_uris: client.redirectUris, token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], scope: ALL_MCP_SCOPES.join(' '),
    });
  }));

  router.get('/oauth/authorize', cookieParser(), optionalAuth, oauthHandler(showConsent));
  router.post('/oauth/authorize', cookieParser(), optionalAuth, readForm, oauthHandler(saveConsent));
  router.post('/oauth/token', readForm, oauthHandler(async (req, res) => { res.json(await exchangeToken(req.body ?? {})); }));
  // Always 200: whether a token existed is nobody else's business (RFC 7009).
  router.post('/oauth/revoke', readForm, oauthHandler(async (req, res) => {
    if (req.body?.token && req.body?.client_id) await deleteGrantByToken(req.body.token, String(req.body.client_id));
    res.json({});
  }));
  return router;
}
