// FILE: src/models/seeker/oauth-grant-model.js
// oauth_grants: one row per connection between a user and an app. It starts as a
// one-time code, then holds the current access and refresh token. Only SHA-256 hashes
// are stored, so a copy of the database cannot be used to sign in.

import crypto from 'node:crypto';
import { col } from '../../Db/connection.js';
import {
  ACCESS_TOKEN_LIFETIME_SECONDS, CODE_LIFETIME_MILLISECONDS, REFRESH_TOKEN_LIFETIME_MILLISECONDS,
} from '../../services/mcp/mcp-settings.js';
import { toOid } from './seeker-user-shared-helpers.js';

const grantsCol = () => col('oauth_grants');
/** A client whose answer got lost may send the old refresh token once more this soon. */
const REFRESH_RETRY_MILLISECONDS = 60_000;

const hashSecret = (secret) => crypto.createHash('sha256').update(String(secret)).digest('hex');
const createSecret = () => crypto.randomBytes(32).toString('base64url');

/** Idempotent index setup. Called on boot. */
export async function ensureOauthGrantIndexes() {
  const collection = await grantsCol();
  await collection.createIndex({ codeHash: 1 }, { name: 'oauth_grants_codeHash', unique: true });
  for (const field of ['accessTokenHash', 'refreshTokenHash', 'previousRefreshTokenHash']) {
    await collection.createIndex({ [field]: 1 }, { name: `oauth_grants_${field}`, sparse: true });
  }
  await collection.createIndex({ userId: 1 }, { name: 'oauth_grants_userId' });
  await collection.createIndex({ expiresAt: 1 }, { name: 'oauth_grants_ttl', expireAfterSeconds: 0 });
}

function createTokens(now) {
  const accessToken = createSecret();
  const refreshToken = createSecret();
  return {
    tokens: { accessToken, refreshToken },
    fields: {
      accessTokenHash: hashSecret(accessToken),
      accessExpiresAt: new Date(now.getTime() + ACCESS_TOKEN_LIFETIME_SECONDS * 1000),
      refreshTokenHash: hashSecret(refreshToken),
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_LIFETIME_MILLISECONDS),
      refreshedAt: now,
    },
  };
}

/** The user said yes. Returns the one-time code for the app. */
export async function createGrant({ userId, clientId, clientName, redirectUri, scopes, codeChallenge }, now = new Date()) {
  const code = createSecret();
  await (await grantsCol()).insertOne({
    userId: toOid(userId), clientId, clientName, redirectUri, scopes, codeChallenge,
    codeHash: hashSecret(code), isCodeUsed: false, createdAt: now,
    expiresAt: new Date(now.getTime() + CODE_LIFETIME_MILLISECONDS),
  });
  return code;
}

/** The grant behind a code, checked by the caller before it is used. */
export async function findGrantByCode(code) {
  return (await grantsCol()).findOne({ codeHash: hashSecret(code) });
}

/** Use the code and issue tokens. Null when it was used already or has expired. */
export async function activateGrant(grantId, now = new Date()) {
  const { tokens, fields } = createTokens(now);
  const grant = await (await grantsCol()).findOneAndUpdate(
    { _id: grantId, isCodeUsed: false, expiresAt: { $gt: now } },
    { $set: { ...fields, isCodeUsed: true } },
    { returnDocument: 'after' },
  );
  return grant ? { grant, tokens } : null;
}

/**
 * Swap a refresh token for new tokens. The old one stops working, except for one minute
 * in case the answer was lost. An old token after that means it was copied, so the
 * whole connection ends.
 */
export async function refreshGrant(refreshToken, clientId, now = new Date()) {
  const collection = await grantsCol();
  const tokenHash = hashSecret(refreshToken);
  const { tokens, fields } = createTokens(now);
  const isLive = { clientId, expiresAt: { $gt: now } };
  const current = await collection.findOneAndUpdate(
    { ...isLive, refreshTokenHash: tokenHash },
    { $set: { ...fields, previousRefreshTokenHash: tokenHash } },
    { returnDocument: 'after' },
  );
  if (current) return { grant: current, tokens };
  const retried = await collection.findOneAndUpdate(
    {
      ...isLive, previousRefreshTokenHash: tokenHash,
      refreshedAt: { $gt: new Date(now.getTime() - REFRESH_RETRY_MILLISECONDS) },
    },
    // refreshedAt stays, so the minute is not extended by each retry.
    { $set: { accessTokenHash: fields.accessTokenHash, accessExpiresAt: fields.accessExpiresAt, refreshTokenHash: fields.refreshTokenHash } },
    { returnDocument: 'after' },
  );
  if (retried) return { grant: retried, tokens };
  await collection.deleteOne({ clientId, previousRefreshTokenHash: tokenHash });
  return null;
}

/** The live grant behind an access token, or null. */
export async function findGrantByAccessToken(accessToken, now = new Date()) {
  return (await grantsCol()).findOne({
    accessTokenHash: hashSecret(accessToken), accessExpiresAt: { $gt: now }, expiresAt: { $gt: now },
  });
}

export async function deleteGrant(grantId) {
  await (await grantsCol()).deleteOne({ _id: grantId });
}

/** End the connection an access or refresh token belongs to. */
export async function deleteGrantByToken(token, clientId) {
  const tokenHash = hashSecret(token);
  await (await grantsCol()).deleteOne({
    clientId, $or: [{ accessTokenHash: tokenHash }, { refreshTokenHash: tokenHash }],
  });
}

export async function listGrantsForUser(userId, now = new Date()) {
  return (await grantsCol())
    .find({ userId: toOid(userId), isCodeUsed: true, expiresAt: { $gt: now } })
    .sort({ createdAt: -1 }).toArray();
}

export async function deleteGrantForUser(userId, grantId) {
  const grantOid = toOid(grantId);
  if (!grantOid) return false;
  return (await (await grantsCol()).deleteOne({ _id: grantOid, userId: toOid(userId) })).deletedCount > 0;
}
