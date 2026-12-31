// FILE: src/models/admin/skipped-job-model.js
// Jobs turned down only after their own page was requested, in `skipped_jobs`: not in
// English, or in a country we do not cover. Without this list every run would request
// the same pages again. A row disappears after 30 days, so a changed posting gets
// another chance, and rows written for another country list are not used.

import { col } from '../../Db/connection.js';
import { ENABLED_COUNTRIES } from '../../core/target-countries.js';

const COLLECTION = 'skipped_jobs';
const KEPT_SECONDS = 30 * 86_400;
const COUNTRY_LIST = [...ENABLED_COUNTRIES].sort().join(',');

/** Idempotent index setup. Called from server boot. */
export async function ensureSkippedJobIndexes() {
  const collection = await col(COLLECTION);
  await collection.createIndex({ siteName: 1, JobID: 1 }, { unique: true, name: 'skipped_jobs_site_job' });
  await collection.createIndex({ skippedAt: 1 }, { expireAfterSeconds: KEPT_SECONDS, name: 'skipped_jobs_ttl' });
}

/** The JobIDs a run of this site does not need to look at again. */
export async function findSkippedJobIds(siteName) {
  const collection = await col(COLLECTION);
  const jobIds = [];
  const cursor = collection.find({ siteName, countryList: COUNTRY_LIST }, { projection: { _id: 0, JobID: 1 } });
  for await (const { JobID } of cursor) jobIds.push(JobID);
  return jobIds;
}

export async function rememberSkippedJobs(siteName, jobIds, skippedAt = new Date()) {
  if (jobIds.length === 0) return;
  const collection = await col(COLLECTION);
  await collection.bulkWrite(jobIds.map((JobID) => ({
    updateOne: { filter: { siteName, JobID }, update: { $set: { countryList: COUNTRY_LIST, skippedAt } }, upsert: true },
  })), { ordered: false });
}
