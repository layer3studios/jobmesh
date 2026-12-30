// FILE: src/tasks/runValidator.js
// ─── Validator ─────────────────────────────────────────────────────────────
//
// Re-checks every active job against its source ATS and EXPIRES the ones that
// are provably gone. See core/jobLiveness.js for how "gone" is decided per
// platform, and why absence from our own scrape is not good enough.
//
// This exists because the scraper's cleanup was both too eager and too blunt:
// Db/jobs/crud.js deleteExpiredJobs() hard-deleted every job missing from the
// latest crawl, and scraperEngine.js quietly skips any page whose fetch throws
// or returns null while still reporting the site a success. One rate-limited
// company board therefore deleted all of that company's live jobs, permanently.
//
// Two deliberate differences from that old behaviour:
//
//   SOFT EXPIRY. A dead job is marked Status:'expired' with expiredAt and
//   expiredReason, never deleted. An application that points at it still
//   resolves, a wrong verdict is one flag flip away from undone, and the
//   scraper's "already seen" set is built from every document regardless of
//   Status, so an expired job is not silently re-imported either.
//
//   CIRCUIT BREAKER. If more than DEAD_RATIO_BREAKER of one platform's decided
//   jobs come back dead in a single run, that platform expires NOTHING. At that
//   scale the likely cause is our URL parsing breaking or the ATS changing its
//   API — not half a platform closing overnight. `force` overrides it for a
//   one-off cleanup once the verdicts have been spot-checked by hand.
//
// The two passes live next door: validator-sweep-pass.js expires the dead jobs,
// validator-reopen-pass.js re-opens the ones a crawl expired by mistake.
import { recordValidatorRun } from '../models/admin/validator-run-model.js';
import { validateActiveJobs } from './validator-sweep-pass.js';
import { resurrectWronglyExpired } from './validator-reopen-pass.js';

let isValidating = false;

// Live progress for the admin panel. Module state, so it only describes runs in
// THIS process; a CLI run shows up through the validator_runs history instead.
const progress = { startedAt: null, source: null, checked: 0, total: 0 };

/** Snapshot for GET /api/admin/validator. */
export function getValidatorStatus() {
  return { running: isValidating, ...progress };
}

/**
 * Validates every active job and expires the dead ones.
 *
 * @param {object} [options]
 * @param {boolean} [options.dryRun] check and report, write nothing
 * @param {number}  [options.limit] cap the number of jobs checked (a spot check)
 * @param {boolean} [options.force] skip the circuit breaker
 * @param {'cron'|'manual'|'cli'} [options.source] recorded in validator_runs
 * @returns {Promise<object|null>} the summary, or null if a run was already going
 */
export async function runValidator({ dryRun = false, limit = 0, force = false, source = 'cron' } = {}) {
  if (isValidating) {
    console.log('[Validator] already running — skipping this trigger.');
    return null;
  }
  isValidating = true;
  const startedAt = Date.now();
  Object.assign(progress, { startedAt: new Date(startedAt), source, checked: 0, total: 0 });
  console.log(`[Validator] starting${dryRun ? ' (dry run)' : ''}...`);

  let summary = null;
  let ok = false;
  try {
    summary = await validateActiveJobs({ dryRun, limit, force, progress });
    // Second pass: undo the crawl's guesses. This is what makes the scraper's
    // absence-based expiry safe to keep.
    summary.resurrected = await resurrectWronglyExpired({ dryRun, limit });
    ok = true;

    console.log(
      `[Validator] done in ${Math.round((Date.now() - startedAt) / 1000)}s: `
      + `${summary.checked} checked, ${summary.live} live, ${summary.dead} dead, `
      + `${summary.unknown} unknown, ${summary.expired} expired, `
      + `${summary.resurrected} resurrected`
      + (summary.tripped.length ? `, breaker tripped for ${summary.tripped.join(', ')}` : ''),
    );
    return summary;
  } catch (error) {
    console.error('[Validator] run failed:', error);
    return null;
  } finally {
    // A limited run is a spot check, not a sweep — keep it out of the history
    // that health checks read, or it will look like coverage collapsed.
    if (!limit) {
      await recordValidatorRun({
        startedAt: new Date(startedAt),
        finishedAt: new Date(),
        source,
        dryRun,
        force,
        ok,
        summary: ok ? summary : null,
      }).catch((err) => console.warn('[Validator] could not record run:', err.message));
    }
    isValidating = false;
  }
}

export default runValidator;
