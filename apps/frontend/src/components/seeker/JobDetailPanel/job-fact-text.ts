// FILE: src/components/seeker/JobDetailPanel/job-fact-text.ts
// A job's facts in words, each with the posting's own words as proof. The rule
// for every one: when the posting does not say, the answer is null and the page
// shows "Not stated". Never a yes, never a guess.
import type { IJob } from '../../../types';
import type { PayPeriod } from '../../../types/job-facts';
import { listCountryNames } from '../../../lib/countries';
import {
  ENTRY_LEVEL_OPTIONS, NOT_STATED, OPPORTUNITY_TYPE_OPTIONS, VISA_OPTIONS, WORKPLACE_OPTIONS, labelOf, type Option,
} from '../dashboard/filter-options';
import { inferWorkplace, salaryText } from './job-detail-helpers';

export interface StatedFact {
  /** null: the posting does not say. */
  text: string | null;
  quote: string | null;
}

const NOTHING_STATED: StatedFact = { text: null, quote: null };
const MAXIMUM_LISTED_COUNTRIES = 3;

function answerFact(options: Option[], answer: string | undefined, quote: string | null | undefined): StatedFact {
  if (!answer || answer === 'unknown') return NOTHING_STATED;
  return { text: labelOf(options, answer), quote: quote ?? null };
}

export function workModeFact(job: IJob): StatedFact {
  // Only a job the backend has not read yet lacks the field altogether.
  if (job.workMode === undefined) return { text: inferWorkplace(job), quote: null };
  return answerFact(WORKPLACE_OPTIONS, job.workMode, job.workModeQuote);
}

export const visaFact = (job: IJob): StatedFact => answerFact(VISA_OPTIONS, job.visaSponsorship, job.visaSponsorshipQuote);

export const entryLevelFact = (job: IJob): StatedFact => answerFact(ENTRY_LEVEL_OPTIONS, job.entryLevel, job.entryLevelQuote);

export function whoCanApplyFact(job: IJob): StatedFact {
  const quote = job.applyQuote ?? null;
  if (job.applyScope === 'worldwide') return { text: 'Anyone, worldwide', quote };
  const countryCodes = job.applyCountryCodes ?? [];
  if (job.applyScope !== 'countries' || countryCodes.length === 0) return NOTHING_STATED;
  const text = countryCodes.length > MAXIMUM_LISTED_COUNTRIES
    ? `People in ${countryCodes.length} countries`
    : `People in ${listCountryNames(countryCodes)}`;
  return { text, quote };
}

const PAY_PERIOD_WORDS: Record<PayPeriod, string> = { hour: 'an hour', day: 'a day', week: 'a week', month: 'a month', year: 'a year' };

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency', currency, maximumFractionDigits: amount < 100 ? 2 : 0, minimumFractionDigits: 0,
  }).format(amount);
}

export function payFact(job: IJob): StatedFact {
  const { payCurrency, payMinimum, payMaximum, payPeriod } = job;
  const amounts = [...new Set([payMinimum, payMaximum].filter((amount): amount is number => typeof amount === 'number' && amount > 0))];
  if (!payCurrency || amounts.length === 0) return { text: salaryText(job), quote: null };
  const period = payPeriod ? ` ${PAY_PERIOD_WORDS[payPeriod]}` : '';
  return { text: `${amounts.map((amount) => formatMoney(amount, payCurrency)).join(' – ')}${period}`, quote: job.payQuote ?? null };
}

/** "Internship · Full-time". An ordinary job shows only its contract, as before. */
export function typeFact(job: IJob): StatedFact {
  const contract = job.ContractType && job.ContractType !== 'N/A' ? job.ContractType : null;
  const opportunityType = job.opportunityType ? labelOf(OPPORTUNITY_TYPE_OPTIONS, job.opportunityType) : null;
  if (!opportunityType || job.opportunityType === 'job') return { text: contract ?? opportunityType, quote: null };
  const isSaidTwice = contract?.toLowerCase().includes(opportunityType.toLowerCase());
  return { text: contract && !isSaidTwice ? `${opportunityType} · ${contract}` : opportunityType, quote: null };
}

/** The closing date, in the day it was written for. Null when none is stated. */
export function closingFact(job: IJob): StatedFact {
  if (!job.closesAt) return NOTHING_STATED;
  const closesOn = new Date(job.closesAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return { text: closesOn, quote: job.closesAtQuote ?? null };
}

export { NOT_STATED };
