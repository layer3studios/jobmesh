// FILE: src/components/seeker/alerts/criteria-from-filters.ts
// Turns the filters on the jobs page into an alert. An alert can hold less than
// the page can filter on, so whatever does not fit is named, never dropped quietly.
import type { AlertCriteria } from '../../../types/job-alerts';
import type { FilterState } from '../dashboard/filter-state';
import { EMPTY_CRITERIA } from './alert-text';

export interface FiltersAsAlert {
  criteria: AlertCriteria;
  /** The filters an alert cannot hold, in the words of the page. */
  leftOut: string[];
}

const isOnly = (values: string[], value: string): boolean => values.length === 1 && values[0] === value;
const single = (values: string[]): string | null => (values.length === 1 ? values[0] : null);

export function criteriaFromFilters(filters: FilterState): FiltersAsAlert {
  const leftOut: string[] = [];
  const leaveOut = (isLeftOut: boolean, label: string): void => { if (isLeftOut) leftOut.push(label); };

  const workMode = single(filters.workplace.filter((mode) => mode !== 'unknown'));
  const canApplyFrom = single(filters.whoCanApply.filter((value) => value.length === 2));
  // A comma means "or" in an alert, exactly what several tech chips mean here.
  const keywords = filters.search.trim() || filters.techStack.join(', ') || null;
  const criteria: AlertCriteria = {
    ...EMPTY_CRITERIA,
    keywords,
    countryCode: single(filters.countries),
    city: single(filters.locations),
    workMode: workMode as AlertCriteria['workMode'],
    opportunityType: single(filters.opportunityType) as AlertCriteria['opportunityType'],
    isEntryLevelOnly: isOnly(filters.entryLevel, 'yes'),
    isVisaSponsoredOnly: isOnly(filters.visa, 'yes'),
    canApplyFrom,
  };

  leaveOut(Boolean(filters.company), 'Company');
  leaveOut(filters.role !== 'all', 'Role');
  leaveOut(filters.experience.length > 0, 'Experience');
  leaveOut(filters.workplace.length > 0 && !isOnly(filters.workplace, workMode ?? ''), 'Work mode: choose one');
  leaveOut(filters.countries.length > 1, 'Country: choose one');
  leaveOut(filters.locations.length > 1, 'City: choose one');
  leaveOut(filters.opportunityType.length > 1, 'Type: choose one');
  leaveOut(filters.whoCanApply.length > 0 && !isOnly(filters.whoCanApply, canApplyFrom ?? ''), 'Who can apply');
  leaveOut(filters.entryLevel.length > 0 && !criteria.isEntryLevelOnly, 'Level');
  leaveOut(filters.visa.length > 0 && !criteria.isVisaSponsoredOnly, 'Visa');
  leaveOut(filters.techStack.length > 0 && filters.search.trim() !== '', 'Tech stack');
  leaveOut(filters.payCurrency !== 'all', 'Pay');
  return { criteria, leftOut };
}
