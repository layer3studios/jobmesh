// FILE: src/models/shared/email-suppression-model.js
// email_suppressions: addresses we must never email again, because a message to
// them bounced for good or the person marked one as spam.
//
// ONLY A HASH OF THE ADDRESS IS STORED. The list has to outlive an erasure request
// (forgetting it would mean emailing the person again), and a hash answers the one
// question it exists for without keeping the address itself.

import crypto from 'node:crypto';
import { col } from '../../Db/connection.js';

const suppressionsCol = () => col('email_suppressions');

export const SUPPRESSION_REASONS = Object.freeze({ BOUNCE: 'bounce', COMPLAINT: 'complaint' });

/** The document id for an address: SHA-256 of its trimmed, lower-case form. */
export function hashEmailAddress(emailAddress) {
  return crypto.createHash('sha256')
    .update(String(emailAddress ?? '').trim().toLowerCase())
    .digest('hex');
}

/** Suppress an address. Safe to repeat: webhooks are delivered more than once. */
export async function suppressEmailAddress(emailAddress, { reason, provider } = {}) {
  if (typeof emailAddress !== 'string' || !emailAddress.includes('@')) return false;
  const collection = await suppressionsCol();
  await collection.updateOne(
    { _id: hashEmailAddress(emailAddress) },
    { $setOnInsert: { reason: reason ?? null, provider: provider ?? null, createdAt: new Date() } },
    { upsert: true },
  );
  return true;
}

/** True when this address must not be emailed. */
export async function isEmailAddressSuppressed(emailAddress) {
  const collection = await suppressionsCol();
  const suppression = await collection.findOne(
    { _id: hashEmailAddress(emailAddress) },
    { projection: { _id: 1 } },
  );
  return Boolean(suppression);
}
