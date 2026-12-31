// FILE: src/models/seeker/application-tracker-model.js
// application_tracker: the student's own notes, dates and history for one job they
// applied to. The stage itself stays in users.appliedJobs, where the rest of the app
// reads it; this row only records when it changed.

import { col } from '../../Db/connection.js';
import { toOid } from './seeker-user-shared-helpers.js';

const trackerCol = () => col('application_tracker');
export const MAXIMUM_HISTORY_ENTRIES = 100;

export const TRACKER_EVENTS = Object.freeze({
  STAGE_CHANGED: 'stage_changed', NOTE_SAVED: 'note_saved', DATE_SET: 'date_set', FOLLOWED_UP: 'followed_up',
});

/** Idempotent index setup. Called on boot. */
export async function ensureApplicationTrackerIndexes() {
  await (await trackerCol()).createIndex(
    { userId: 1, jobId: 1 },
    { name: 'application_tracker_userId_jobId', unique: true },
  );
}

export async function getTracking(userId, jobId) {
  return (await trackerCol()).findOne({ userId: toOid(userId), jobId: String(jobId) });
}

/** Map of jobId to tracker row, for one user. */
export async function getTrackingByJobId(userId) {
  const rows = await (await trackerCol()).find({ userId: toOid(userId) }).toArray();
  return new Map(rows.map((row) => [row.jobId, row]));
}

/** Save fields and append history entries, creating the row when needed. */
export async function saveTracking(userId, jobId, { fields = {}, events = [] }, now = new Date()) {
  return (await trackerCol()).findOneAndUpdate(
    { userId: toOid(userId), jobId: String(jobId) },
    {
      $set: { ...fields, updatedAt: now },
      $setOnInsert: { createdAt: now },
      ...(events.length > 0 ? {
        $push: { history: { $each: events.map((event) => ({ at: now, ...event })), $slice: -MAXIMUM_HISTORY_ENTRIES } },
      } : {}),
    },
    { upsert: true, returnDocument: 'after' },
  );
}

export async function deleteTracking(userId, jobId) {
  await (await trackerCol()).deleteOne({ userId: toOid(userId), jobId: String(jobId) });
}
