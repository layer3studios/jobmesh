// FILE: src/components/seeker/dashboard/feed-query.ts
// The filters as the job feed's own parameters (docs/api-all.md, GET /api/seeker/jobs).
import { DEFAULT_FILTERS, type DateValue, type FilterState } from './filter-state';

/** One letter would match almost every job. */
const MINIMUM_SEARCH_LENGTH = 2;
const SHORTER_THAN_A_WEEK: DateValue[] = ['today', '3d'];

export function buildFeedQuery(filters: FilterState, search: string): URLSearchParams {
  const params = new URLSearchParams();
  const setList = (name: string, values: string[]): void => { if (values.length) params.set(name, values.join(',')); };

  if (filters.company) params.set('company', filters.company);
  if (filters.role !== DEFAULT_FILTERS.role) params.set('roleCategory', filters.role);
  setList('experienceBand', filters.experience);
  setList('workMode', filters.workplace);
  setList('country', filters.countries);
  setList('city', filters.locations);
  setList('whoCanApply', filters.whoCanApply);
  setList('visaSponsorship', filters.visa);
  setList('entryLevel', filters.entryLevel);
  setList('opportunityType', filters.opportunityType);
  setList('techStack', filters.techStack);
  // Both narrow by posting date: the shorter window wins.
  if (filters.newOnly && !SHORTER_THAN_A_WEEK.includes(filters.date)) params.set('newThisWeek', 'true');
  else if (filters.date !== DEFAULT_FILTERS.date) params.set('date', filters.date);
  if (filters.payCurrency !== DEFAULT_FILTERS.payCurrency) {
    params.set('payCurrency', filters.payCurrency);
    if (filters.payMin) params.set('payMin', filters.payMin);
    if (filters.payMax) params.set('payMax', filters.payMax);
  }
  if (search.length >= MINIMUM_SEARCH_LENGTH) params.set('search', search);
  return params;
}
