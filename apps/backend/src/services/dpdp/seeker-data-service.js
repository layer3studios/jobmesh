// FILE: src/services/dpdp/seeker-data-service.js
// A seeker's own records, for the privacy export and the erasure flow.
//
// EVERY COLLECTION THAT HOLDS SEEKER DATA MUST BE LISTED HERE. Each has a userId
// field; listing it once puts it in both the export and the erasure, so a feature
// cannot be in one and forgotten in the other.

import { col } from '../../Db/connection.js';
import { toOid } from '../../models/seeker/seeker-user-shared-helpers.js';

const SEEKER_COLLECTIONS = Object.freeze([
  { name: 'job_alerts', exportKey: 'jobAlerts' },
  { name: 'user_emails', exportKey: 'alertAndReminderEmails' },
  { name: 'user_email_items', exportKey: 'itemsAlreadyEmailed' },
  { name: 'application_tracker', exportKey: 'applicationTracker' },
  { name: 'saved_answers', exportKey: 'savedAnswers' },
  { name: 'seeker_ai_tasks', exportKey: 'aiRequests' },
  { name: 'seeker_daily_usage', exportKey: 'dailyUsage' },
  { name: 'oauth_grants', exportKey: 'connectedApps' },
]);

/** Working copies of what the export already shows. Erased, not exported. */
const DERIVED_COLLECTIONS = Object.freeze([
  { name: 'resume_parse_jobs', userField: 'userId' },
  { name: 'github_cache', userField: 'seekerUserId' },
  { name: 'leetcode_cache', userField: 'seekerUserId' },
  { name: 'recommendation_cache', userField: 'seekerUserId' },
]);

/** What the export shows from the user document. Files and login ids stay out. */
const EXPORTED_USER_FIELDS = Object.freeze([
  'name', 'email', 'createdAt', 'skills', 'dailyGoal', 'parsedProfile', 'appliedJobs', 'comeBackTo',
  'dismissedJobs', 'emailPreferences', 'workCountryCodes',
]);

/** Bookkeeping ids and token hashes mean nothing to the person reading their export. */
const isInternalField = (name) => ['_id', 'userId', 'queryKey', 'uniqueKey', 'cacheKey', 'codeChallenge'].includes(name)
  || name.endsWith('Hash');
const toExportRow = (row) => Object.fromEntries(Object.entries(row).filter(([name]) => !isInternalField(name)));

/** Everything JobMesh keeps for this seeker, or null when there is no such user. */
export async function buildSeekerDataExport(userId) {
  const oid = toOid(userId);
  if (!oid) return null;
  const user = await (await col('users')).findOne(
    { _id: oid },
    { projection: { _id: 0, ...Object.fromEntries(EXPORTED_USER_FIELDS.map((field) => [field, 1])) } },
  );
  if (!user) return null;
  const seekerExport = { generatedAt: new Date(), account: user };
  for (const { name, exportKey } of SEEKER_COLLECTIONS) {
    const rows = await (await col(name)).find({ userId: oid }).toArray();
    seekerExport[exportKey] = rows.map(toExportRow);
  }
  return seekerExport;
}

/** The export for whoever owns this email address, or null. */
export async function buildSeekerDataExportByEmail(emailAddress) {
  const user = await (await col('users')).findOne({ email: emailAddress }, { projection: { _id: 1 } });
  return user ? buildSeekerDataExport(user._id) : null;
}

/** Delete this seeker's records in every listed collection. Safe to repeat. */
export async function eraseSeekerData(userId) {
  const oid = toOid(userId);
  if (!oid) return 0;
  // Alerts go first, so nothing new is queued while the rest is removed.
  let deletedCount = 0;
  for (const { name, userField = 'userId' } of [...SEEKER_COLLECTIONS, ...DERIVED_COLLECTIONS]) {
    deletedCount += (await (await col(name)).deleteMany({ [userField]: oid })).deletedCount;
  }
  return deletedCount;
}
