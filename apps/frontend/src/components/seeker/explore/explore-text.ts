// FILE: src/components/seeker/explore/explore-text.ts
// Counts, money and links of the explore screens, in words.
import type { CompanyProfile, FundedStartup, SalaryGroup } from '../../../types/explore';

export const countOf = (count: number, one: string, many = `${one}s`): string => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

export function describeCounts({ openJobs, entryLevelJobs }: { openJobs: number; entryLevelJobs: number }): string {
  const entryLevel = entryLevelJobs > 0 ? ` · ${entryLevelJobs.toLocaleString('en-US')} entry-level` : '';
  return `${countOf(openJobs, 'open job')}${entryLevel}`;
}

const formatAmount = (amount: number): string => amount.toLocaleString('en-US', { maximumFractionDigits: 0 });

export const describePayRange = ({ currency, typicalMinimum, typicalMaximum }: SalaryGroup): string =>
  `${currency} ${formatAmount(typicalMinimum)} to ${formatAmount(typicalMaximum)} a year`;

/** How many postings a figure rests on. Shown with every figure. */
export const describeSample = ({ sampleSize, companyCount }: SalaryGroup): string =>
  `From ${countOf(sampleSize, 'posting')} at ${countOf(companyCount, 'company', 'companies')}`;

const ROUND_LABELS: Record<string, string> = {
  'pre-seed': 'Pre-seed', seed: 'Seed', 'series-a': 'Series A', 'series-b': 'Series B', 'series-c': 'Series C',
  'series-d-or-later': 'Series D or later', grant: 'Grant', debt: 'Debt', other: 'Funding round',
};

export function describeRound({ roundType, amount, currency }: Pick<FundedStartup, 'roundType' | 'amount' | 'currency'>): string {
  const name = ROUND_LABELS[roundType] ?? ROUND_LABELS.other;
  return amount && currency ? `${name}, ${currency} ${formatAmount(amount)}` : `${name}, amount not stated`;
}

const TREND_TEXT: Record<CompanyProfile['hiringTrend']['direction'], string> = {
  growing: 'Posting more jobs than a month ago', steady: 'Posting about as many jobs as a month ago',
  slowing: 'Posting fewer jobs than a month ago', unknown: 'Hiring trend: not enough weeks of data yet',
};
export const describeTrend = ({ direction }: CompanyProfile['hiringTrend']): string => TREND_TEXT[direction];

/** The same place on the jobs page. */
export function jobsLink({ country, city }: { country: string; city?: string }): string {
  const query = new URLSearchParams({ country, ...(city ? { loc: city } : {}) });
  return `/jobs?${query}`;
}
