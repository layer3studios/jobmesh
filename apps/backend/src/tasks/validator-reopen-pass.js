// FILE: src/tasks/validator-reopen-pass.js
// The validator's second pass: undo the expiries a crawl only guessed at.

import { col } from '../Db/connection.js';
import { checkJobLiveness, Liveness } from '../core/jobLiveness.js';
import { mapWithConcurrency } from '../utils.js';
import { notifyChangedJobPages } from '../services/seo/changed-job-pages-service.js';

const JOBS = 'jobs';
const CONCURRENCY = 8;

/**
 * Reasons a job may have been expired by a GUESS rather than by an answer.
 * Only these are eligible for resurrection: a job the validator itself expired
 * carries the source's own reason ("greenhouse 404", "ashby not on board"), and
 * re-opening those would just undo a correct verdict.
 */
const GUESSED_REASONS = ['not seen in crawl', 'stale — no refresh in 7 days'];

/** How far back to look. Older than this, a re-post is likelier than a mistake. */
const RESURRECT_WINDOW_DAYS = 14;

/**
 * Asks the source about recently expired jobs and re-opens the ones still live.
 *
 * The scraper expires jobs it did not see, and it mis-sees routinely — a
 * timeout or a 429 on one company's board makes every job behind it look gone
 * (scraperEngine.js skips the page and still calls the site a success). That
 * was unrecoverable while the cleanup was a delete. Now it is a flag, and this
 * is the pass that flips it back, so a flaky crawl costs a job a few hours on
 * the board instead of its existence.
 *
 * Only LIVE resurrects. UNKNOWN leaves the job expired — the same asymmetry as
 * the main sweep, pointed the other way: we re-open only on an explicit yes.
 */
export async function resurrectWronglyExpired({ dryRun, limit }) {
  const jobs = await col(JOBS);
  const since = new Date(Date.now() - RESURRECT_WINDOW_DAYS * 86_400_000);
  const filter = {
    Status: 'expired',
    expiredReason: { $in: GUESSED_REASONS },
    expiredAt: { $gte: since },
  };

  let cursor = jobs.find(filter, {
    projection: { _id: 1, JobID: 1, ApplicationURL: 1, JobTitle: 1, Company: 1 },
  });
  if (limit) cursor = cursor.limit(limit);
  const candidates = await cursor.toArray();
  if (candidates.length === 0) return 0;

  console.log(`[Validator] re-checking ${candidates.length} recently expired jobs...`);
  const boardCache = new Map();
  const outcomes = await mapWithConcurrency(candidates, CONCURRENCY, async (job) => ({
    job,
    ...(await checkJobLiveness(job, { boardCache })),
  }));

  const alive = outcomes.filter((o) => o.verdict === Liveness.LIVE);
  for (const o of alive) {
    console.log(`[Validator] resurrecting (${o.reason}): "${o.job.JobTitle}" at ${o.job.Company}`);
  }
  if (dryRun || alive.length === 0) return alive.length;

  const now = new Date();
  const res = await jobs.bulkWrite(
    alive.map((o) => ({
      updateOne: {
        filter: { _id: o.job._id, ...filter },
        update: {
          $set: { Status: 'active', livenessCheckedAt: now, resurrectedAt: now },
          $unset: { expiredAt: '', expiredReason: '' },
        },
      },
    })),
    { ordered: false },
  );
  const resurrected = res.modifiedCount || 0;
  // Back on the board → ask the engines to re-crawl, since the page went from
  // noindex-without-markup back to a live JobPosting.
  if (resurrected > 0) {
    await notifyChangedJobPages(alive.map((o) => o.job._id), { Status: 'active', resurrectedAt: now });
  }
  return resurrected;
}
