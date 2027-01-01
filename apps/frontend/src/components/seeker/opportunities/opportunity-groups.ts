// FILE: src/components/seeker/opportunities/opportunity-groups.ts
// The tabs of the page, and what each one asks the two sources for: programmes
// (added by hand) and postings from company boards (the job feed).
import type { OpportunityType } from '../../../types/job-facts';
import { buildFeedQuery } from '../dashboard/feed-query';
import { DEFAULT_FILTERS, type FilterState } from '../dashboard/filter-state';

export type OpportunityGroupId = 'all' | 'internship' | 'apprenticeship' | 'research' | 'fellowship';

interface OpportunityGroup {
  value: OpportunityGroupId;
  label: string;
  /** Empty: company boards have none of these. */
  postingTypes: OpportunityType[];
  programmeQuery: Record<string, string>;
}

export const OPPORTUNITY_GROUPS: OpportunityGroup[] = [
  { value: 'all', label: 'All', postingTypes: ['internship', 'apprenticeship', 'research'], programmeQuery: {} },
  { value: 'internship', label: 'Internships', postingTypes: ['internship'], programmeQuery: { opportunityType: 'internship' } },
  { value: 'apprenticeship', label: 'Apprenticeships', postingTypes: ['apprenticeship'], programmeQuery: { opportunityType: 'apprenticeship' } },
  { value: 'research', label: 'Research', postingTypes: ['research'], programmeQuery: { opportunityType: 'research' } },
  { value: 'fellowship', label: 'Fellowships', postingTypes: [], programmeQuery: { kind: 'fellowship' } },
];

export const findGroup = (groupId: string | null): OpportunityGroup =>
  OPPORTUNITY_GROUPS.find((group) => group.value === groupId) ?? OPPORTUNITY_GROUPS[0];

export function programmesPath(group: OpportunityGroup, applyFrom: string): string {
  const query = new URLSearchParams({ ...group.programmeQuery, ...(applyFrom ? { applyFrom } : {}) });
  return `/public/opportunities${query.size ? `?${query}` : ''}`;
}

const postingFilters = (group: OpportunityGroup, applyFrom: string): Partial<FilterState> =>
  ({ opportunityType: group.postingTypes, whoCanApply: applyFrom ? [applyFrom] : [] });

export function postingsPath(group: OpportunityGroup, applyFrom: string, limit: number): string {
  const query = buildFeedQuery({ ...DEFAULT_FILTERS, ...postingFilters(group, applyFrom) }, '');
  query.set('limit', String(limit));
  return `/seeker/jobs?${query}`;
}

/** The same postings on the jobs page. */
export const jobsPageLink = (group: OpportunityGroup, applyFrom: string): string =>
  `/jobs?type=${group.postingTypes.join(',')}${applyFrom ? `&apply=${applyFrom}` : ''}`;
