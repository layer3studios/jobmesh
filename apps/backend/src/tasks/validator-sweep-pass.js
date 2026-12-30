// FILE: src/tasks/validator-sweep-pass.js
// The validator's first pass: ask each source about every active job and expire
// the ones it says are gone.

import { col } from '../Db/connection.js';
import { checkJobLiveness, Liveness } from '../core/jobLiveness.js';
import { mapWithConcurrency } from '../utils.js';
import { notifyChangedJobPages } from '../services/seo/changed-job-pages-service.js';

const JOBS = 'jobs';
const CONCURRENCY = 8;
const DEAD_RATIO_BREAKER = 0.6;
const BREAKER_MIN_SAMPLE = 20;

/** The sweep itself. `progress` is updated in place for the admin panel. */
export async function validateActiveJobs({ dryRun, limit, force, progress }) {
  const jobs = await col(JOBS);
  // Status is absent on documents written before soft expiry existed, so
  // "active" must include "no Status field at all" or the first sweep would
  // check nothing.
  const filter = { $or: [{ Status: 'active' }, { Status: { $exists: false } }] };
  let cursor = jobs.find(filter, {
    projection: { _id: 1, JobID: 1, ApplicationURL: 1, JobTitle: 1, Company: 1, sourceSite: 1 },
  });
  if (limit) cursor = cursor.limit(limit);
  const activeJobs = await cursor.toArray();

  console.log(`[Validator] checking ${activeJobs.length} active jobs...`);
  progress.checked = 0;
  progress.total = activeJobs.length;

  // ONE board cache for the whole sweep: Ashby, Personio and Recruitee are
  // answered per board, so this collapses thousands of job checks into one
  // request per company.
  const boardCache = new Map();
  const outcomes = await mapWithConcurrency(activeJobs, CONCURRENCY, async (job) => {
    const outcome = { job, ...(await checkJobLiveness(job, { boardCache })) };
    progress.checked += 1;
    if (progress.checked % 500 === 0) {
      console.log(`[Validator] ${progress.checked}/${progress.total}`);
    }
    return outcome;
  });

  // Per-platform tallies feed both the log and the breaker.
  const byAts = new Map();
  for (const outcome of outcomes) {
    if (!byAts.has(outcome.ats)) byAts.set(outcome.ats, { live: 0, dead: 0, unknown: 0 });
    byAts.get(outcome.ats)[outcome.verdict] += 1;
  }

  const tripped = [];
  const perAts = {};
  for (const [ats, tally] of byAts) {
    const decided = tally.live + tally.dead;
    const deadRatio = decided ? tally.dead / decided : 0;
    perAts[ats] = { ...tally, deadRatio: Number(deadRatio.toFixed(3)) };
    console.log(`[Validator] ${ats}: ${tally.live} live, ${tally.dead} dead, ${tally.unknown} unknown`);

    if (decided >= BREAKER_MIN_SAMPLE && deadRatio > DEAD_RATIO_BREAKER) {
      const pct = (deadRatio * 100).toFixed(0);
      if (force) {
        console.warn(`[Validator] ${ats}: ${pct}% dead — breaker OVERRIDDEN (force)`);
      } else {
        console.warn(`[Validator] ${ats}: ${pct}% dead — breaker tripped, expiring none`);
        tripped.push(ats);
      }
    }
  }

  const dead = outcomes.filter((o) => o.verdict === Liveness.DEAD && !tripped.includes(o.ats));
  const live = outcomes.filter((o) => o.verdict === Liveness.LIVE);
  const now = new Date();

  for (const o of dead) {
    console.log(`[Validator] dead (${o.reason}): "${o.job.JobTitle}" at ${o.job.Company} — ${o.job.ApplicationURL}`);
  }

  let expired = 0;
  if (!dryRun && dead.length > 0) {
    const res = await jobs.bulkWrite(
      dead.map((o) => ({
        updateOne: {
          // Re-assert the active filter so a job an admin changed mid-sweep is
          // not clobbered by a verdict formed before that change.
          filter: { _id: o.job._id, ...filter },
          update: {
            $set: {
              Status: 'expired',
              expiredAt: now,
              expiredReason: o.reason,
              livenessCheckedAt: now,
            },
          },
        },
      })),
      { ordered: false },
    );
    expired = res.modifiedCount || 0;

    // Tell IndexNow the pages changed. An expired job page serves noindex and
    // drops its JobPosting markup, so this is what gets it out of Bing (and
    // therefore ChatGPT search) instead of lingering as a dead listing —
    // exactly the "expired postings" case Google warns carries a manual action.
    if (expired > 0) {
      await notifyChangedJobPages(dead.map((o) => o.job._id), { Status: 'expired', expiredAt: now });
    }
  }

  // Record the check even when the answer was "still live", so coverage is
  // visible and a never-checked job is distinguishable from a healthy one.
  if (!dryRun && live.length > 0) {
    await jobs.updateMany(
      { _id: { $in: live.map((o) => o.job._id) } },
      { $set: { livenessCheckedAt: now } },
    );
  }

  const count = (verdict) => outcomes.filter((o) => o.verdict === verdict).length;
  return {
    checked: outcomes.length,
    live: count(Liveness.LIVE),
    dead: count(Liveness.DEAD),
    unknown: count(Liveness.UNKNOWN),
    expired,
    tripped,
    perAts,
  };
}
