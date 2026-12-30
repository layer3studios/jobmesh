// FILE: src/models/seeker/oauth-client-model.js
// oauth_clients: apps such as Claude and ChatGPT that registered themselves to connect
// to the MCP server. Anyone may register, so an app nobody connects is deleted after a
// day, and an unused one after half a year.

import crypto from 'node:crypto';
import { col } from '../../Db/connection.js';

const clientsCol = () => col('oauth_clients');
const UNUSED_LIFETIME_MILLISECONDS = 86_400_000;
const USED_LIFETIME_MILLISECONDS = 180 * 86_400_000;

/** Idempotent index setup. Called on boot. */
export async function ensureOauthClientIndexes() {
  await (await clientsCol()).createIndex({ expiresAt: 1 }, { name: 'oauth_clients_ttl', expireAfterSeconds: 0 });
}

export async function registerOauthClient({ clientName, redirectUris }, now = new Date()) {
  const client = {
    _id: crypto.randomUUID(), clientName, redirectUris, createdAt: now,
    expiresAt: new Date(now.getTime() + UNUSED_LIFETIME_MILLISECONDS),
  };
  await (await clientsCol()).insertOne(client);
  return client;
}

export async function getOauthClient(clientId) {
  return typeof clientId === 'string' ? (await clientsCol()).findOne({ _id: clientId }) : null;
}

/** A user connected or used the app, so keep it. */
export async function extendOauthClient(clientId, now = new Date()) {
  await (await clientsCol()).updateOne(
    { _id: clientId },
    { $set: { expiresAt: new Date(now.getTime() + USED_LIFETIME_MILLISECONDS) } },
  );
}
