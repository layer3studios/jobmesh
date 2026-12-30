// FILE: src/api/mcp/mcp-routes.js
// POST /mcp: JobMesh for Claude, ChatGPT and other MCP clients. Stateless: every
// request stands on its own, so nothing is kept in memory between calls.
//
// Mounted before the app's CORS and JSON middleware, because its rules differ: apps
// call it from their own servers, without an Origin and without our cookies.

import express, { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';

import { isOriginAllowed } from '../../middleware/cors-middleware.js';
import { isFeatureEnabled as defaultIsFeatureEnabled } from '../../models/admin/feature-flags-model.js';
import { SCOPE_BY_TOOL } from '../../services/mcp/mcp-account-tools.js';
import { buildChallenge, buildSignInMeta } from '../../services/mcp/mcp-auth-challenge.js';
import { createJobMeshMcpServer } from '../../services/mcp/mcp-server-factory.js';
import { verifyAccessToken as defaultVerifyAccessToken } from '../../services/mcp/oauth-token-service.js';
import { createOauthRouter } from './oauth-routes.js';

const MINUTE_MILLISECONDS = 60_000;
export const MCP_FLAG_NAME = 'mcpEnabled';

const sendRpcError = (res, status, code, message) => (
  res.status(status).json({ jsonrpc: '2.0', id: null, error: { code, message } }));

/** Browsers send an Origin, and only our own pages may call from one. */
function requireKnownOrigin(req, res, next) {
  const origin = req.get('origin');
  if (origin && !isOriginAllowed(origin)) return sendRpcError(res, 403, -32000, 'Origin not allowed');
  return next();
}

/** No token is fine, for the public tools. A token that does not work never is. */
function buildAuthentication(verifyAccessToken) {
  return async function authenticate(req, res, next) {
    const header = req.get('authorization');
    if (!header) return next();
    const [, accessToken] = /^Bearer\s+(\S+)$/i.exec(header) ?? [];
    let grant;
    try {
      grant = accessToken ? await verifyAccessToken(accessToken) : null;
    } catch (error) {
      console.error('[mcp] token check failed:', error.message);
      return sendRpcError(res, 503, -32000, 'JobMesh is not available just now');
    }
    if (!grant) {
      res.set('WWW-Authenticate', buildChallenge({ errorCode: 'invalid_token', description: 'Sign in to JobMesh again' }));
      return sendRpcError(res, 401, -32001, 'The access token is not valid or has expired');
    }
    req.auth = {
      token: '', clientId: grant.clientId, scopes: grant.scopes,
      expiresAt: Math.floor(grant.expiresAt.getTime() / 1000), extra: { userId: grant.userId },
    };
    return next();
  };
}

/** Answer a call to an account tool with 401 or 403 before it reaches the server. */
function requireToolScope(req, res, next) {
  const calls = (Array.isArray(req.body) ? req.body : [req.body]).filter((message) => message?.method === 'tools/call');
  for (const call of calls) {
    const toolName = call.params?.name;
    const scope = Object.hasOwn(SCOPE_BY_TOOL, toolName) ? SCOPE_BY_TOOL[toolName] : null;
    if (!scope || req.auth?.scopes.includes(scope)) continue;
    const isSignedIn = Boolean(req.auth);
    const meta = buildSignInMeta(scope, isSignedIn);
    res.set('WWW-Authenticate', meta['mcp/www_authenticate'][0]);
    return res.status(isSignedIn ? 403 : 401).json({
      jsonrpc: '2.0', id: call.id ?? null,
      result: { content: [{ type: 'text', text: 'Connect your JobMesh account to use this.' }], isError: true, _meta: meta },
    });
  }
  return next();
}

/** Deps are injectable for tests. */
export function createMcpRouter({
  isFeatureEnabled = defaultIsFeatureEnabled, verifyAccessToken = defaultVerifyAccessToken,
  userCallsPerMinute = 60, addressCallsPerMinute = 300,
} = {}) {
  const router = Router();
  const rateLimited = (_req, res) => sendRpcError(res, 429, -32000, 'Too many requests. Try again in a minute.');
  const limiter = { windowMs: MINUTE_MILLISECONDS, standardHeaders: true, legacyHeaders: false, handler: rateLimited };
  // By address first, before any token is looked up. High, because everyone who uses
  // Claude or ChatGPT arrives from that company's few addresses.
  const limitByAddress = rateLimit({
    ...limiter, limit: addressCallsPerMinute, keyGenerator: (req) => ipKeyGenerator(req.ip ?? 'unknown'),
  });
  const limitByUser = rateLimit({
    ...limiter, limit: userCallsPerMinute, skip: (req) => !req.auth, keyGenerator: (req) => req.auth.extra.userId,
  });
  const requireMcpEnabled = async (_req, res, next) => (
    (await isFeatureEnabled(MCP_FLAG_NAME)) ? next() : sendRpcError(res, 503, -32000, 'The JobMesh connector is switched off'));

  const handler = toNodeHandler(createMcpHandler(createJobMeshMcpServer, {
    onerror: (error) => console.warn('[mcp]', error.message),
  }));

  router.use(createOauthRouter());
  router.all('/mcp', requireKnownOrigin, limitByAddress, requireMcpEnabled, buildAuthentication(verifyAccessToken),
    limitByUser, express.json({ limit: '100kb' }), requireToolScope,
    (req, res) => handler(req, res, req.method === 'POST' ? req.body : undefined));
  router.use('/mcp', (error, _req, res, _next) => {
    sendRpcError(res, error.status === 413 ? 413 : 400, -32700, 'The request is not valid JSON');
  });
  return router;
}
