// FILE: src/components/seeker/tracker/tracker-text.ts
// Dates and history of an application in words, and the dates as form fields.
import type { TrackedApplication, TrackerEvent } from '../../../types/tracker';
import { STAGES, type StageName } from '../pipeline-stages';

export const formatDate = (date: string): string =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDateTime = (date: string): string =>
  new Date(date).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const stageLabel = (stage: string | undefined): string => STAGES[stage as StageName]?.label ?? stage ?? '';

const DATE_FIELD_NAMES: Record<string, string> = { interviewAt: 'Interview', offerDeadlineAt: 'Offer deadline', followUpDueAt: 'Follow-up' };

export function describeEvent({ type, from, to, field, value }: TrackerEvent): string {
  if (type === 'stage_changed') return `${stageLabel(from)} → ${stageLabel(to)}`;
  if (type === 'note_saved') return 'Note saved';
  if (type === 'followed_up') return 'Follow-up sent';
  const name = DATE_FIELD_NAMES[field ?? ''] ?? 'Date';
  return value ? `${name} set to ${formatDate(value)}` : `${name} date removed`;
}

export function describeFollowUp({ dueAt, isDue, lastSentAt }: TrackedApplication['followUp']): string {
  if (isDue && dueAt) return `A follow-up is due since ${formatDate(dueAt)}.`;
  if (dueAt) return `Next follow-up on ${formatDate(dueAt)}.`;
  if (lastSentAt) return `You followed up on ${formatDate(lastSentAt)}.`;
  return 'No follow-up planned at this stage.';
}

const pad = (part: number): string => String(part).padStart(2, '0');

/** An ISO date as the local value of a date field. */
export function toDateField(date: string | null): string {
  if (!date) return '';
  const local = new Date(date);
  return `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`;
}

export function toDateTimeField(date: string | null): string {
  if (!date) return '';
  const local = new Date(date);
  return `${toDateField(date)}T${pad(local.getHours())}:${pad(local.getMinutes())}`;
}

/** Back to ISO. `localTime` completes a field that has only a day. */
export function fromDateField(value: string, localTime?: string): string | null {
  if (!value) return null;
  const date = new Date(localTime ? `${value}T${localTime}` : value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
