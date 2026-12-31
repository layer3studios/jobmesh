// FILE: src/services/seeker/user-email/follow-up-helpers.js
// When an application is due a follow-up. One rule, used by the tracker and by the
// reminder email, so the two can never disagree.

export const FOLLOW_UP_AFTER_DAYS = 5;
/** Older than this, a nudge is noise: the reply is not coming. */
const FOLLOW_UP_EXPIRES_AFTER_DAYS = 30;
const DAY_MILLISECONDS = 86_400_000;

/** Stages where the student is waiting for the company to answer. */
const WAITING_STAGES = new Set(['applied', 'screening', 'assessment']);

/**
 * The follow-up date, or null when none is needed. `tracking` is the tracker row for
 * the job, when there is one: a date the user chose wins, and a follow-up already
 * sent ends it.
 */
export function resolveFollowUpDueAt(application, tracking = null) {
  if (!WAITING_STAGES.has(application.stage ?? 'applied')) return null;
  if (tracking?.followUpDueAt) return new Date(tracking.followUpDueAt);
  if (tracking?.followedUpAt) return null;
  const waitingSince = new Date(application.stageUpdatedAt ?? application.appliedAt).getTime();
  // Very old entries carry no real date and are stored as the epoch.
  if (!Number.isFinite(waitingSince) || waitingSince <= 0) return null;
  return new Date(waitingSince + FOLLOW_UP_AFTER_DAYS * DAY_MILLISECONDS);
}

export function isFollowUpDue(followUpDueAt, now = new Date()) {
  if (!followUpDueAt) return false;
  const overdueMilliseconds = now.getTime() - followUpDueAt.getTime();
  return overdueMilliseconds >= 0
    && overdueMilliseconds <= (FOLLOW_UP_EXPIRES_AFTER_DAYS - FOLLOW_UP_AFTER_DAYS) * DAY_MILLISECONDS;
}
