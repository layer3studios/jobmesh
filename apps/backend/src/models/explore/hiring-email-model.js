// FILE: src/models/explore/hiring-email-model.js
// `hiring_emails`: a company's published hiring addresses with the page each was read on.
// services/explore/hiring-email-reader.js decides what may be stored here.

import { col } from '../../Db/connection.js';

const COLLECTION = 'hiring_emails';
/** An address nobody has published for half a year may no longer be read. */
const MAXIMUM_AGE_MILLISECONDS = 180 * 86_400_000;

/** Idempotent index setup. Called from server boot. */
export async function ensureHiringEmailIndexes() {
  const emails = await col(COLLECTION);
  await emails.createIndex({ companyKey: 1, email: 1, ycSlug: 1 }, { unique: true, name: 'hiring_emails_company_address' });
  await emails.createIndex({ lastSeenAt: 1 }, { expireAfterSeconds: MAXIMUM_AGE_MILLISECONDS / 1000, name: 'hiring_emails_old' });
}

/**
 * @param {Array<{companyKey, companyName, email, quote, sourceType, sourceUrl, ycSlug}>} found
 *   sourceType is 'job-post' or 'company-site'. ycSlug is set for a YC company's site.
 */
export async function saveHiringEmails(found, seenAt = new Date()) {
  if (found.length === 0) return;
  const emails = await col(COLLECTION);
  await emails.bulkWrite(found.map(({ companyKey, email, ycSlug = null, ...source }) => ({
    updateOne: {
      filter: { companyKey, email, ycSlug },
      update: { $set: { ...source, lastSeenAt: seenAt }, $setOnInsert: { firstSeenAt: seenAt } },
      upsert: true,
    },
  })), { ordered: false });
}

/** Addresses from the company's own postings, and from its site when it is this YC company. */
export async function findHiringEmails(companyKey, ycSlug = null) {
  const emails = await col(COLLECTION);
  return emails.find({ companyKey, ycSlug: { $in: [null, ycSlug] } }, { projection: { _id: 0, email: 1, quote: 1, sourceType: 1, sourceUrl: 1, lastSeenAt: 1 } })
    .sort({ lastSeenAt: -1, email: 1 }).toArray();
}
