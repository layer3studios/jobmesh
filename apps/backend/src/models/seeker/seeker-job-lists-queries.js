// FILE: src/models/seeker/seeker-job-lists-queries.js
// Batch reads of the job lists stored on seekers, for background work that handles
// many users at once.

import { usersCol, normaliseApplied } from './seeker-user-shared-helpers.js';

/** Map of userId to the Set of job ids that user applied to or dismissed. */
export async function getJobListsForUsers(userIds) {
  const users = await (await usersCol())
    .find({ _id: { $in: userIds } }, { projection: { appliedJobs: 1, dismissedJobs: 1 } })
    .toArray();
  return new Map(users.map((user) => [user._id.toString(), new Set([
    ...normaliseApplied(user.appliedJobs).map((application) => String(application.jobId)),
    ...(user.dismissedJobs ?? []).map(String),
  ])]));
}
