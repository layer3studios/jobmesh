// FILE: src/models/seeker/user-email-item-model.js
// user_email_items: the ledger of what each user has already been told about. One row
// per (user, kind, item), enforced by a unique index, so a job found by two of a
// user's alerts is still sent once.
//
// Rows expire after 60 days. That is safe because nothing older than the alert
// window (14 days) can match again.

import { col } from '../../Db/connection.js';

const itemsCol = () => col('user_email_items');

export const EMAIL_ITEM_KINDS = Object.freeze({
  ALERT_JOB: 'alert-job', CLOSING_SOON: 'closing-soon', FOLLOW_UP: 'follow-up',
});

const RETENTION_SECONDS = 60 * 24 * 60 * 60;
const DUPLICATE_KEY_ERROR = 11000;

/** Idempotent index setup. Called on boot. */
export async function ensureUserEmailItemIndexes() {
  const collection = await itemsCol();
  await collection.createIndex(
    { userId: 1, kind: 1, itemKey: 1 },
    { unique: true, name: 'user_email_items_userId_kind_itemKey' },
  );
  await collection.createIndex({ emailId: 1 }, { name: 'user_email_items_emailId' });
  await collection.createIndex(
    { createdAt: 1 },
    { name: 'user_email_items_ttl', expireAfterSeconds: RETENTION_SECONDS },
  );
}

/** Which of these keys the user has already been told about, as a Set. */
export async function findSentItemKeys(userId, kind, itemKeys) {
  if (itemKeys.length === 0) return new Set();
  const rows = await (await itemsCol())
    .find({ userId, kind, itemKey: { $in: itemKeys } }, { projection: { itemKey: 1, _id: 0 } })
    .toArray();
  return new Set(rows.map((row) => row.itemKey));
}

/** Record items as told. Safe to repeat for the same email. */
export async function recordEmailItems({ userId, emailId, items }, now = new Date()) {
  if (items.length === 0) return;
  try {
    await (await itemsCol()).insertMany(
      items.map(({ kind, itemKey }) => ({ userId, kind, itemKey, emailId, createdAt: now })),
      { ordered: false },
    );
  } catch (error) {
    if (error?.code !== DUPLICATE_KEY_ERROR) throw error;
  }
}

/** Forget the items of an email that definitely never went out, so a later one can carry them. */
export async function releaseEmailItems(emailId) {
  await (await itemsCol()).deleteMany({ emailId });
}
