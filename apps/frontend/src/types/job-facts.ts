// FILE: src/types/job-facts.ts
// What the backend read from a posting. "unknown" and null mean the posting does
// not say: show them as "Not stated", never as a yes or a no.

export type StatedAnswer = 'yes' | 'no' | 'unknown';
export type WorkMode = 'remote' | 'hybrid' | 'on-site' | 'unknown';
export type ApplyScope = 'countries' | 'worldwide' | 'unknown';
export type OpportunityType = 'job' | 'internship' | 'apprenticeship' | 'research';
export type PayPeriod = 'hour' | 'day' | 'week' | 'month' | 'year';

export interface JobPlace {
  countryCode: string | null;
  city: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** All optional: a job read by an older backend has none of them. */
export interface JobFacts {
  places?: JobPlace[];
  countryCode?: string | null;
  city?: string | null;
  locationQuote?: string | null;
  workMode?: WorkMode;
  workModeQuote?: string | null;
  applyScope?: ApplyScope;
  applyCountryCodes?: string[];
  applyQuote?: string | null;
  visaSponsorship?: StatedAnswer;
  visaSponsorshipQuote?: string | null;
  entryLevel?: StatedAnswer;
  entryLevelQuote?: string | null;
  opportunityType?: OpportunityType | null;
  closesAt?: string | null;
  closesAtQuote?: string | null;
  payCurrency?: string | null;
  payMinimum?: number | null;
  payMaximum?: number | null;
  payPeriod?: PayPeriod | null;
  payYearlyMinimum?: number | null;
  payYearlyMaximum?: number | null;
  payQuote?: string | null;
  companyKey?: string;
  listedAt?: string;
}
