// FILE: src/types/job-alerts.ts
// Saved searches and reminder emails (docs/api-all.md, "Job alerts").
import type { OpportunityType } from './job-facts';

export interface AlertCriteria {
  keywords: string | null;
  countryCode: string | null;
  city: string | null;
  workMode: 'remote' | 'hybrid' | 'on-site' | null;
  opportunityType: OpportunityType | null;
  isEntryLevelOnly: boolean;
  isVisaSponsoredOnly: boolean;
  canApplyFrom: string | null;
}

export type AlertFrequency = 'daily' | 'weekly';

export interface AlertSettings {
  criteria: AlertCriteria;
  frequency: AlertFrequency;
  /** 1 is Monday, 7 is Sunday. Used when weekly. */
  weekday: number;
  sendHour: number;
  timezoneId: string;
  isEnabled: boolean;
}

export interface JobAlert extends AlertSettings {
  id: string;
  name: string;
  disabledReason: 'email_undeliverable' | null;
  nextRunAt: string | null;
  lastRunAt: string | null;
}

export interface AlertPreview {
  /** Stops counting at 500. */
  matchCount: number;
  jobs: { id: string; title: string; company: string; location: string }[];
}

export interface ReminderSettings {
  hasClosingSoonReminders: boolean;
  hasFollowUpReminders: boolean;
  timezoneId: string | null;
}
