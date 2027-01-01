// FILE: src/api/alerts-api.ts
import type { AlertCriteria, AlertPreview, AlertSettings, JobAlert, ReminderSettings } from '../types/job-alerts';
import { requestData, sendJson } from './seeker-request';

const ALERTS_PATH = '/seeker/alerts';
const alertPath = (alertId: string): string => `${ALERTS_PATH}/${encodeURIComponent(alertId)}`;

export const fetchAlerts = (signal?: AbortSignal) => requestData<JobAlert[]>(ALERTS_PATH, { signal });
export const createAlert = (settings: AlertSettings) => requestData<JobAlert>(ALERTS_PATH, sendJson('POST', settings));
export const updateAlert = (alertId: string, changes: Partial<AlertSettings>) =>
  requestData<JobAlert>(alertPath(alertId), sendJson('PATCH', changes));
export const deleteAlert = (alertId: string) => requestData<{ isDeleted: boolean }>(alertPath(alertId), sendJson('DELETE'));
export const previewAlert = (criteria: AlertCriteria, signal?: AbortSignal) =>
  requestData<AlertPreview>(`${ALERTS_PATH}/preview`, { ...sendJson('POST', { criteria }), signal });

export const fetchReminderSettings = (signal?: AbortSignal) =>
  requestData<ReminderSettings>(`${ALERTS_PATH}/reminder-settings`, { signal });
export const saveReminderSettings = (changes: Partial<ReminderSettings>) =>
  requestData<ReminderSettings>(`${ALERTS_PATH}/reminder-settings`, sendJson('PUT', changes));
