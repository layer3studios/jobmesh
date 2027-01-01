// FILE: src/api/tracker-api.ts
import type { EmailDraft } from '../types/career';
import type { TrackedApplication, TrackerList, TrackerUpdate } from '../types/tracker';
import { requestData, sendJson } from './seeker-request';

const applicationPath = (jobId: string, action = ''): string => `/seeker/tracker/${encodeURIComponent(jobId)}${action}`;

export const fetchTrackedApplications = (signal?: AbortSignal) => requestData<TrackerList>('/seeker/tracker', { signal });
export const fetchTrackedApplication = (jobId: string, signal?: AbortSignal) =>
  requestData<TrackedApplication>(applicationPath(jobId), { signal });
export const updateTrackedApplication = (jobId: string, changes: TrackerUpdate) =>
  requestData<TrackedApplication>(applicationPath(jobId), sendJson('PATCH', changes));
export const requestFollowUpDraft = (jobId: string) =>
  requestData<EmailDraft>(applicationPath(jobId, '/follow-up-draft'), sendJson('POST', {}));
export const markFollowedUp = (jobId: string) =>
  requestData<TrackedApplication>(applicationPath(jobId, '/followed-up'), sendJson('POST', {}));
