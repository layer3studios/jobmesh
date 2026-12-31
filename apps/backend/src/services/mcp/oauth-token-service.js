// FILE: src/services/mcp/oauth-token-service.js
// The token endpoint: a code or a refresh token in, new tokens out. Also the check of
// an access token on every MCP request.

import { extendOauthClient, getOauthClient } from '../../models/seeker/oauth-client-model.js';
import {
  activateGrant, deleteGrant, findGrantByAccessToken, findGrantByCode, refreshGrant,
} from '../../models/seeker/oauth-grant-model.js';
import { ACCESS_TOKEN_LIFETIME_SECONDS } from './mcp-settings.js';
import { checkResource, isPkceValid, OauthError } from './oauth-request-helpers.js';

const invalidGrant = (message) => new OauthError('invalid_grant', message);

const toTokenResponse = ({ grant, tokens }) => ({
  access_token: tokens.accessToken, token_type: 'Bearer', expires_in: ACCESS_TOKEN_LIFETIME_SECONDS,
  refresh_token: tokens.refreshToken, scope: grant.scopes.join(' '),
});

async function exchangeCode({ code, code_verifier: codeVerifier, redirect_uri: redirectUri }, clientId) {
  const grant = typeof code === 'string' ? await findGrantByCode(code) : null;
  if (!grant || grant.clientId !== clientId) throw invalidGrant('The code is not valid');
  if (grant.isCodeUsed) {
    // Someone has a copy of this code, so the tokens made from it are not safe either.
    await deleteGrant(grant._id);
    throw invalidGrant('The code was already used');
  }
  if (redirectUri !== undefined && redirectUri !== grant.redirectUri) throw invalidGrant('redirect_uri does not match');
  if (!isPkceValid(codeVerifier, grant.codeChallenge)) throw invalidGrant('code_verifier does not match');
  const activated = await activateGrant(grant._id);
  if (!activated) throw invalidGrant('The code has expired');
  return activated;
}

export async function exchangeToken(body) {
  const client = await getOauthClient(body.client_id);
  if (!client) throw new OauthError('invalid_client', 'Unknown client_id', 401);
  checkResource(body.resource);
  if (body.grant_type === 'authorization_code') return toTokenResponse(await exchangeCode(body, client._id));
  if (body.grant_type !== 'refresh_token') {
    throw new OauthError('unsupported_grant_type', 'Use authorization_code or refresh_token');
  }
  const refreshed = typeof body.refresh_token === 'string' ? await refreshGrant(body.refresh_token, client._id) : null;
  if (!refreshed) throw invalidGrant('The refresh token is not valid');
  await extendOauthClient(client._id);
  return toTokenResponse(refreshed);
}

/** { userId, scopes } for a valid access token, else null. */
export async function verifyAccessToken(accessToken) {
  const grant = await findGrantByAccessToken(accessToken);
  return grant ? { userId: grant.userId.toString(), clientId: grant.clientId, scopes: grant.scopes, expiresAt: grant.accessExpiresAt } : null;
}
