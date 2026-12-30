// FILE: src/services/explore/hiring-trend.js
// Is a company posting more jobs than before? New jobs per week over eight weeks, the
// last four against the four before.

export const TREND_WEEKS = 8;
const WEEK_MILLISECONDS = 7 * 86_400_000;
const HALF = TREND_WEEKS / 2;
/** A change of one job, or of less than a quarter, is not a trend. */
const MINIMUM_CHANGE = 2;
const MINIMUM_CHANGE_RATIO = 0.25;

export const getTrendStart = (now) => new Date(now.getTime() - TREND_WEEKS * WEEK_MILLISECONDS);

function readDirection(newJobs, previousJobs) {
  const change = newJobs - previousJobs;
  if (Math.abs(change) < Math.max(MINIMUM_CHANGE, previousJobs * MINIMUM_CHANGE_RATIO)) return 'steady';
  return change > 0 ? 'growing' : 'slowing';
}

/**
 * @param {Array<{_id: number, newJobs: number}>} rows new jobs by "weeks ago"
 * @param {Date|null} watchedSince when we first read the company's board. Jobs that
 *   closed before that were never seen, so an earlier week would look quieter than it
 *   was: until we have watched for eight weeks the direction is "unknown".
 */
export function describeHiringTrend(rows, watchedSince, now) {
  const countsByWeek = new Map(rows.map((row) => [row._id, row.newJobs]));
  const countWeeks = (from, to) => Array.from({ length: to - from }, (_, step) => countsByWeek.get(from + step) ?? 0).reduce((sum, count) => sum + count, 0);
  const newJobsLast4Weeks = countWeeks(0, HALF);
  const newJobsPrevious4Weeks = countWeeks(HALF, TREND_WEEKS);
  const isWatchedLongEnough = watchedSince && watchedSince <= getTrendStart(now);
  return {
    direction: isWatchedLongEnough ? readDirection(newJobsLast4Weeks, newJobsPrevious4Weeks) : 'unknown',
    newJobsLast4Weeks,
    newJobsPrevious4Weeks,
    weeks: Array.from({ length: TREND_WEEKS }, (_, position) => {
      const weeksAgo = TREND_WEEKS - 1 - position;
      return { weekEndsAt: new Date(now.getTime() - weeksAgo * WEEK_MILLISECONDS), newJobs: countsByWeek.get(weeksAgo) ?? 0 };
    }),
  };
}
