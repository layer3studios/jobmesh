// FILE: src/Db/jobs/job-expiry-queries.js
// Closing scraped jobs that have left their board. Split out of crud.js
// (section 2).
//
// SOFT, and that is the whole point. The verdict here is only ever a guess made
// from absence, so a job is marked Status:'expired' and never deleted:
//   • it leaves the board immediately — every read filters Status:'active';
//   • tasks/runValidator.js can ask the source directly and re-open it;
//   • an application pointing at the job still resolves.
//
// Jobs are walked with a cursor and closed in batches, so neither the site's
// jobs nor a query listing every seen JobID is ever held in memory at once.

import { col } from '../connection.js';

const JOBS = 'jobs';
const CLOSE_BATCH_SIZE = 500;
const STALE_AFTER_DAYS = 7;
const MILLISECONDS_PER_DAY = 86_400_000;

export const NOT_SEEN_REASON = 'not seen in crawl';
/** Being listed on its board does not re-open one of these. */
export const NOT_ENGLISH_REASON = 'not in English';
export const STALE_REASON = 'stale — no refresh in 7 days';

/** A test for "this saved job belongs to a board that was not fully read". */
function createUnreadBoardCheck(unreadBoards) {
  const matchers = unreadBoards.map(({ savedJobField, savedJobPrefix }) => ({
    field: savedJobField, prefix: savedJobPrefix.toLowerCase(),
  }));
  return (savedJob) => matchers.some(({ field, prefix }) =>
    String(savedJob[field] ?? '').toLowerCase().startsWith(prefix));
}

/** Close every active job the query matches and shouldClose accepts. */
async function closeJobs(query, shouldClose, expiredReason) {
  const jobs = await col(JOBS);
  const activeQuery = { ...query, Status: 'active' };
  let closedCount = 0;
  let batch = [];

  const closeBatch = async () => {
    if (batch.length === 0) return;
    const result = await jobs.updateMany(
      { _id: { $in: batch }, Status: 'active' },
      { $set: { Status: 'expired', expiredAt: new Date(), expiredReason } },
    );
    closedCount += result.modifiedCount;
    batch = [];
  };

  const cursor = jobs.find(activeQuery, { projection: { JobID: 1, ApplicationURL: 1, lastSeenAt: 1 } });
  for await (const savedJob of cursor) {
    if (!shouldClose(savedJob)) continue;
    batch.push(savedJob._id);
    if (batch.length >= CLOSE_BATCH_SIZE) await closeBatch();
  }
  await closeBatch();
  return closedCount;
}

/**
 * Close the jobs a crawl did not see, except those behind a board it could not
 * read: a timeout or a 429 says nothing about whether the jobs are still open.
 *
 * @param {string} siteName
 * @param {Set<string>} seenJobIds
 * @param {Array<{savedJobField: string, savedJobPrefix: string}>} [unreadBoards]
 * @returns {Promise<number>} jobs newly closed
 */
export async function expireUnseenJobs(siteName, seenJobIds, unreadBoards = []) {
  // Nothing seen at all is a broken crawl, not an empty site.
  if (seenJobIds.size === 0) return 0;
  const isOnUnreadBoard = createUnreadBoardCheck(unreadBoards);
  const closedCount = await closeJobs(
    { sourceSite: siteName },
    (savedJob) => !seenJobIds.has(savedJob.JobID) && !isOnUnreadBoard(savedJob),
    NOT_SEEN_REASON,
  );
  if (closedCount > 0) console.log(`[${siteName}] Expired ${closedCount} jobs no longer on the board.`);
  return closedCount;
}

/**
 * Backstop for boards that keep failing: close jobs with no sign of life for 7
 * days. A sign of life is a crawl that saw the job (lastSeenAt) or a validator
 * check that found it open (livenessCheckedAt).
 *
 * Records written before lastSeenAt existed fall back to updatedAt. That date is
 * when WE last wrote the document, so it is weak evidence, and it is not used
 * for jobs whose board went unread in this run: one bad morning must not close
 * everything older than a week.
 *
 * @param {string} siteName
 * @param {object} [crawl]
 * @param {Array} [crawl.unreadBoards] boards this run could not fully read
 * @param {Array} [crawl.refusedBoards] boards that keep refusing us; their jobs are never
 *   closed here, however long it lasts, because a refusal says nothing about the job
 * @param {boolean} [crawl.isCutShort] the run broke off, so any board may be unread
 */
export async function expireStaleJobs(siteName, { unreadBoards = [], refusedBoards = [], isCutShort = false } = {}) {
  const staleBefore = new Date(Date.now() - STALE_AFTER_DAYS * MILLISECONDS_PER_DAY);
  const isOnUnreadBoard = createUnreadBoardCheck(unreadBoards);
  const isOnRefusedBoard = createUnreadBoardCheck(refusedBoards);
  const closedCount = await closeJobs(
    {
      sourceSite: siteName,
      livenessCheckedAt: { $not: { $gte: staleBefore } },
      $or: [
        { lastSeenAt: { $lt: staleBefore } },
        { lastSeenAt: null, updatedAt: { $lt: staleBefore } },
      ],
    },
    (savedJob) => !isOnRefusedBoard(savedJob)
      && (Boolean(savedJob.lastSeenAt) || !(isCutShort || isOnUnreadBoard(savedJob))),
    STALE_REASON,
  );
  if (closedCount > 0) console.log(`[${siteName}] Expired ${closedCount} jobs not seen in ${STALE_AFTER_DAYS} days.`);
  return closedCount;
}
