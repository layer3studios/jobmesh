// FILE: src/components/seeker/alerts/alert-text.ts
// Alerts in words, and the starting point of a new one.
import { countryName } from '../../../lib/countries';
import type { AlertCriteria, AlertSettings, JobAlert } from '../../../types/job-alerts';
import { OPPORTUNITY_TYPE_OPTIONS, WORKPLACE_OPTIONS, labelOf } from '../dashboard/filter-options';

export const MAXIMUM_ALERTS = 10;
const DEFAULT_SEND_HOUR = 8;

export const WEEKDAY_OPTIONS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  .map((label, index) => ({ value: String(index + 1), label }));

export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: formatHour(hour) }));

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export const EMPTY_CRITERIA: AlertCriteria = {
  keywords: null, countryCode: null, city: null, workMode: null, opportunityType: null,
  isEntryLevelOnly: false, isVisaSponsoredOnly: false, canApplyFrom: null,
};

export const currentTimezone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const newAlertSettings = (criteria: AlertCriteria = EMPTY_CRITERIA): AlertSettings => ({
  criteria, frequency: 'daily', weekday: 1, sendHour: DEFAULT_SEND_HOUR, timezoneId: currentTimezone(), isEnabled: true,
});

export const hasCriteria = (criteria: AlertCriteria): boolean =>
  Object.values(criteria).some((value) => (typeof value === 'string' ? value.trim() !== '' : Boolean(value)));

/** "Backend", "India", "Remote", "Entry-level only" */
export function describeCriteria(criteria: AlertCriteria): string[] {
  return [
    criteria.keywords && `“${criteria.keywords}”`,
    criteria.opportunityType && labelOf(OPPORTUNITY_TYPE_OPTIONS, criteria.opportunityType),
    criteria.city,
    criteria.countryCode && countryName(criteria.countryCode),
    criteria.workMode && labelOf(WORKPLACE_OPTIONS, criteria.workMode),
    criteria.isEntryLevelOnly && 'Entry-level only',
    criteria.isVisaSponsoredOnly && 'Visa sponsored only',
    criteria.canApplyFrom && `Open to people in ${countryName(criteria.canApplyFrom)}`,
  ].filter((part): part is string => Boolean(part));
}

export function describeSchedule({ frequency, weekday, sendHour }: Pick<AlertSettings, 'frequency' | 'weekday' | 'sendHour'>): string {
  const hour = formatHour(sendHour);
  return frequency === 'weekly' ? `Every ${WEEKDAY_OPTIONS[weekday - 1]?.label ?? 'week'} at ${hour}` : `Every day at ${hour}`;
}

/** What the alert is doing now: when the next email goes out, or why none does. */
export function describeState(alert: JobAlert): string {
  if (alert.disabledReason === 'email_undeliverable') return 'Stopped: our last email to you did not arrive';
  if (!alert.isEnabled || !alert.nextRunAt) return 'Paused';
  return `Next check ${new Date(alert.nextRunAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
}
