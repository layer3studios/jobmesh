// FILE: src/services/seeker/tracker/application-tracker-service.js
// The application tracker: stage, notes, dates, history and follow-ups for the jobs a
// student applied to. Every function works on the signed-in user's own list.

import { HttpError } from '../../../middleware/error-handler-middleware.js';
import {
  deleteTracking, getTracking, getTrackingByJobId, saveTracking, TRACKER_EVENTS,
} from '../../../models/seeker/application-tracker-model.js';
import { getAppliedJobs, removeAppliedJob, updateAppliedJobStage } from '../../../models/seeker/applied-jobs-model.js';
import { VALID_STAGES } from '../../../models/seeker/seeker-user-shared-helpers.js';
import { isFollowUpDue, resolveFollowUpDueAt } from '../user-email/follow-up-helpers.js';

const MAXIMUM_NOTES_LENGTH = 5000;
const DATE_FIELDS = Object.freeze(['followUpDueAt', 'interviewAt', 'offerDeadlineAt']);

const reject = (message) => { throw new HttpError(400, message, 'INVALID_TRACKER_UPDATE'); };

/** Entries saved before dates existed are stored as the epoch, which means "unknown". */
const toKnownDate = (value) => (value && new Date(value).getTime() > 0 ? new Date(value) : null);

function toTrackerItem(application, tracking, now) {
  const followUpDueAt = resolveFollowUpDueAt(application, tracking);
  return {
    jobId: application.jobId,
    jobTitle: application.jobTitle,
    company: application.company,
    location: application.location,
    applicationUrl: application.applicationURL,
    stage: application.stage,
    appliedAt: toKnownDate(application.appliedAt),
    stageUpdatedAt: toKnownDate(application.stageUpdatedAt),
    notes: tracking?.notes ?? '',
    interviewAt: tracking?.interviewAt ?? null,
    offerDeadlineAt: tracking?.offerDeadlineAt ?? null,
    followUp: {
      dueAt: followUpDueAt,
      isDue: isFollowUpDue(followUpDueAt, now),
      lastSentAt: tracking?.followedUpAt ?? null,
    },
  };
}

export async function findApplication(userId, jobId) {
  const application = (await getAppliedJobs(userId)).find((entry) => String(entry.jobId) === String(jobId));
  if (!application) throw new HttpError(404, 'You have not marked this job as applied', 'APPLICATION_NOT_FOUND');
  return application;
}

/** Newest first. Filters: one stage, or only follow-ups that are due. */
export async function listTrackedApplications(userId, { stage = null, isFollowUpDueOnly = false } = {}, now = new Date()) {
  if (stage !== null && !VALID_STAGES.includes(stage)) reject(`stage must be one of: ${VALID_STAGES.join(', ')}`);
  const [applications, trackingByJobId] = await Promise.all([getAppliedJobs(userId), getTrackingByJobId(userId)]);
  const items = applications.map((application) => (
    toTrackerItem(application, trackingByJobId.get(String(application.jobId)), now)));
  const stageCounts = Object.fromEntries(VALID_STAGES.map((name) => [name, 0]));
  for (const item of items) stageCounts[item.stage] = (stageCounts[item.stage] ?? 0) + 1;
  return {
    applications: items
      .filter((item) => (stage === null || item.stage === stage) && (!isFollowUpDueOnly || item.followUp.isDue))
      .sort((left, right) => (right.appliedAt?.getTime() ?? 0) - (left.appliedAt?.getTime() ?? 0)),
    stageCounts,
    followUpDueCount: items.filter((item) => item.followUp.isDue).length,
  };
}

/** One application with its history, newest entry first. */
export async function readTrackedApplication(userId, jobId, now = new Date()) {
  const application = await findApplication(userId, jobId);
  const tracking = await getTracking(userId, jobId);
  return { ...toTrackerItem(application, tracking, now), history: (tracking?.history ?? []).toReversed() };
}

/** Change the stage and record it. Returns the applied list, or null when not found. */
export async function changeApplicationStage(userId, jobId, stage, now = new Date()) {
  const previous = (await getAppliedJobs(userId)).find((entry) => String(entry.jobId) === String(jobId));
  const applied = await updateAppliedJobStage(userId, jobId, stage);
  if (applied && previous && previous.stage !== stage) {
    await saveTracking(userId, jobId, {
      // A new stage starts a new wait, so the old follow-up date no longer applies.
      fields: { followUpDueAt: null, followedUpAt: null },
      events: [{ type: TRACKER_EVENTS.STAGE_CHANGED, from: previous.stage, to: stage }],
    }, now);
  }
  return applied;
}

/** Undo "applied": the notes and history of that application go too. */
export async function removeApplication(userId, jobId) {
  const applied = await removeAppliedJob(userId, jobId);
  await deleteTracking(userId, jobId);
  return applied;
}

function readDate(value, fieldName) {
  if (value === null) return null;
  const date = typeof value === 'string' ? new Date(value) : new Date(NaN);
  const year = date.getUTCFullYear();
  if (Number.isNaN(date.getTime()) || year < 2000 || year > 2100) reject(`${fieldName} must be an ISO date or null`);
  return date;
}

function readTrackingChanges(body) {
  const fields = {};
  const events = [];
  if (body.notes !== undefined) {
    if (typeof body.notes !== 'string' || body.notes.length > MAXIMUM_NOTES_LENGTH) {
      reject(`notes must be text of ${MAXIMUM_NOTES_LENGTH} characters or fewer`);
    }
    fields.notes = body.notes;
    events.push({ type: TRACKER_EVENTS.NOTE_SAVED });
  }
  for (const fieldName of DATE_FIELDS) {
    if (body[fieldName] === undefined) continue;
    fields[fieldName] = readDate(body[fieldName], fieldName);
    events.push({ type: TRACKER_EVENTS.DATE_SET, field: fieldName, value: fields[fieldName] });
  }
  return { fields, events };
}

/** Any of: stage, notes, followUpDueAt, interviewAt, offerDeadlineAt. */
export async function updateTrackedApplication(userId, jobId, body, now = new Date()) {
  const source = body && typeof body === 'object' ? body : {};
  if (source.stage !== undefined && !VALID_STAGES.includes(source.stage)) {
    reject(`stage must be one of: ${VALID_STAGES.join(', ')}`);
  }
  const changes = readTrackingChanges(source); // all input is checked before anything is saved
  await findApplication(userId, jobId);
  if (source.stage !== undefined) await changeApplicationStage(userId, jobId, source.stage, now);
  if (changes.events.length > 0) await saveTracking(userId, jobId, changes, now);
  return readTrackedApplication(userId, jobId, now);
}

/** The student sent the follow-up themselves; stop reminding them about it. */
export async function markFollowedUp(userId, jobId, now = new Date()) {
  await findApplication(userId, jobId);
  await saveTracking(userId, jobId, {
    fields: { followedUpAt: now, followUpDueAt: null }, events: [{ type: TRACKER_EVENTS.FOLLOWED_UP }],
  }, now);
  return readTrackedApplication(userId, jobId, now);
}
