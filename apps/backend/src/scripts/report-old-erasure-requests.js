// FILE: src/scripts/report-old-erasure-requests.js
// READ-ONLY. Lists people whose deletion request was marked done before account deletion
// existed, so their account may still be there. Nothing here or in the nightly job ever
// deletes them: they may have kept using the account. A person decides, one by one.
//
//   node src/scripts/report-old-erasure-requests.js                  addresses shortened
//   node src/scripts/report-old-erasure-requests.js --show-emails    full addresses

import { pathToFileURL } from 'node:url';
import { col, closeDb } from '../Db/connection.js';

/** "asha.rao@example.com" → "as***@example.com" */
const shortenEmail = (email) => String(email).replace(/^(.{0,2})[^@]*/, '$1***');
const toDay = (date) => (date ? new Date(date).toISOString().slice(0, 10) : '-');

/** One row per old request. A request erased by the current code has no address any more. */
export async function findOldErasureRequests() {
  const requests = await (await col('rights_requests'))
    .find({ requestType: 'erasure', status: 'fulfilled', contactEmail: { $ne: null } })
    .sort({ fulfilledAt: 1, _id: 1 }).toArray();
  const users = await col('users');
  const rows = [];
  for (const request of requests) {
    const user = await users.findOne({ _id: request.userId }, { projection: { createdAt: 1, appliedJobs: 1 } });
    const lastAppliedAt = (user?.appliedJobs ?? []).map((job) => new Date(job?.appliedAt ?? 0)).sort((left, right) => right - left)[0];
    rows.push({
      requestId: String(request._id), userId: String(request.userId), email: request.contactEmail,
      submittedAt: request.submittedAt, fulfilledAt: request.fulfilledAt, hasAccount: Boolean(user),
      // Signs that the person stayed. Sign-ins are not recorded, so "false" proves nothing.
      hasAppliedSince: Boolean(lastAppliedAt && request.fulfilledAt && lastAppliedAt > request.fulfilledAt),
    });
  }
  return rows;
}

export async function main({ shouldShowEmails = false } = {}) {
  const rows = await findOldErasureRequests();
  const withAccount = rows.filter((row) => row.hasAccount);
  console.log(`${rows.length} old deletion request(s) marked done, ${withAccount.length} with an account that still exists.`);
  console.table(withAccount.map(({ email, submittedAt, fulfilledAt, hasAccount, ...row }) => ({
    ...row, email: shouldShowEmails ? email : shortenEmail(email), asked: toDay(submittedAt), markedDone: toDay(fulfilledAt),
  })));
  console.log('Nothing was changed.');
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main({ shouldShowEmails: process.argv.includes('--show-emails') })
    .catch((error) => { console.error(`[report] failed: ${error.message}`); process.exitCode = 1; })
    .finally(closeDb);
}
