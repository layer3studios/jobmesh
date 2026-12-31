// FILE: src/services/mcp/oauth-request-helpers.js
// Checks on what an app sends to the OAuth endpoints. The rules follow OAuth 2.1:
// public clients, PKCE with S256 only, and exact redirect addresses.

import crypto from 'node:crypto';
import { ALL_MCP_SCOPES, MCP_ISSUER, MCP_RESOURCE_URL } from './mcp-settings.js';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAXIMUM_REDIRECT_URIS = 5;
const MAXIMUM_URL_LENGTH = 500;
const MAXIMUM_NAME_LENGTH = 60;
const CODE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CODE_VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;

/** An OAuth error with the code the specification names. */
export class OauthError extends Error {
  constructor(errorCode, message, status = 400) {
    super(message);
    this.name = 'OauthError';
    this.errorCode = errorCode;
    this.status = status;
  }
}

function parseRedirectUri(value) {
  if (typeof value !== 'string' || value.length > MAXIMUM_URL_LENGTH || !URL.canParse(value)) return null;
  const url = new URL(value);
  const isSafe = url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname));
  return isSafe && !url.hash && !url.username && !url.password ? url : null;
}

/** Registration body to { clientName, redirectUris }. */
export function readRegistration(body) {
  const redirectUris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
  if (redirectUris.length === 0 || redirectUris.length > MAXIMUM_REDIRECT_URIS || !redirectUris.every(parseRedirectUri)) {
    throw new OauthError('invalid_redirect_uri', `Send 1 to ${MAXIMUM_REDIRECT_URIS} https redirect_uris`);
  }
  // Shown on the consent page, so it is one short line of printable text.
  const clientName = String(body.client_name ?? '').replace(/[^\p{L}\p{N} .,()&'-]/gu, '').replace(/\s+/g, ' ').trim();
  return { clientName: clientName.slice(0, MAXIMUM_NAME_LENGTH) || 'An app without a name', redirectUris };
}

/** Exact match. For an app on the user's own computer only the port may differ. */
export function isRegisteredRedirectUri(requested, registeredUris) {
  if (registeredUris.includes(requested)) return true;
  const url = parseRedirectUri(requested);
  if (!url || !LOOPBACK_HOSTS.has(url.hostname)) return false;
  return registeredUris.some((registered) => {
    const other = new URL(registered);
    return other.protocol === url.protocol && other.hostname === url.hostname
      && other.pathname === url.pathname && other.search === url.search;
  });
}

const withoutTrailingSlash = (value) => String(value).replace(/\/$/, '');

/** A token request or authorization for another server is refused. */
export function checkResource(resource) {
  if (resource === undefined || resource === '') return;
  if (withoutTrailingSlash(resource) !== MCP_RESOURCE_URL) {
    throw new OauthError('invalid_target', 'This server only gives access to its own MCP address');
  }
}

/** The parts of an authorization request that may be reported back to the app. */
export function readAuthorizationRequest(query) {
  if (query.response_type !== 'code') throw new OauthError('unsupported_response_type', 'response_type must be code');
  if (query.code_challenge_method !== 'S256' || !CODE_CHALLENGE_PATTERN.test(String(query.code_challenge ?? ''))) {
    throw new OauthError('invalid_request', 'PKCE with S256 is required');
  }
  checkResource(query.resource);
  const requested = typeof query.scope === 'string' ? query.scope.split(' ').filter(Boolean) : [];
  const scopes = requested.length === 0 ? [...ALL_MCP_SCOPES] : ALL_MCP_SCOPES.filter((scope) => requested.includes(scope));
  if (scopes.length === 0) throw new OauthError('invalid_scope', `Supported scopes: ${ALL_MCP_SCOPES.join(' ')}`);
  return { scopes, codeChallenge: query.code_challenge };
}

/** True when the verifier is the one the challenge was made from. */
export function isPkceValid(codeVerifier, codeChallenge) {
  if (!CODE_VERIFIER_PATTERN.test(String(codeVerifier ?? ''))) return false;
  const actual = Buffer.from(crypto.createHash('sha256').update(codeVerifier).digest('base64url'));
  const expected = Buffer.from(codeChallenge);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/** The app's address with the answer added. `iss` lets it check who answered (RFC 9207). */
export function buildRedirect(redirectUri, parameters) {
  const url = new URL(redirectUri);
  for (const [name, value] of Object.entries({ ...parameters, iss: MCP_ISSUER })) {
    if (value !== undefined && value !== null) url.searchParams.set(name, String(value));
  }
  return url.toString();
}
