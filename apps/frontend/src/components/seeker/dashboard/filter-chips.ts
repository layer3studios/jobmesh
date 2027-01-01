// FILE: src/components/seeker/dashboard/filter-chips.ts
// The applied-filters row. Baymard's guidance: show the selected options
// themselves rather than a bare count, and carry the filter type with each one,
// because a value alone ("Not stated") does not say what it filtered.
// https://baymard.com/blog/how-to-design-applied-filters
import { countryName } from '../../../lib/countries';
import {
  APPLY_SCOPE_OPTIONS, DATE_OPTIONS, ENTRY_LEVEL_OPTIONS, OPPORTUNITY_TYPE_OPTIONS,
  VISA_OPTIONS, WORKPLACE_OPTIONS, labelOf, type Option,
} from './filter-options';
import { DEFAULT_FILTERS, type FilterState } from './filter-state';

export interface FilterChip {
  /** Stable React key. */
  key: string;
  /** Filter type, e.g. "Experience". Rendered secondary to the value. */
  group: string;
  /** The human label for the selected value. */
  label: string;
  /** The patch that removes this one value. */
  patch: Partial<FilterState>;
}

type ListFilterKey = { [Key in keyof FilterState]: FilterState[Key] extends string[] ? Key : never }[keyof FilterState];

interface ListFilter { key: ListFilterKey; group: string; toLabel: (value: string) => string }

const plain = (value: string): string => value;

const LIST_FILTERS: ListFilter[] = [
  { key: 'experience', group: 'Experience', toLabel: plain },
  { key: 'workplace', group: 'Work mode', toLabel: (value) => labelOf(WORKPLACE_OPTIONS, value) },
  { key: 'countries', group: 'Country', toLabel: countryName },
  { key: 'locations', group: 'City', toLabel: plain },
  { key: 'whoCanApply', group: 'Who can apply', toLabel: (value) => countryName(labelOf(APPLY_SCOPE_OPTIONS, value)) },
  { key: 'visa', group: 'Visa', toLabel: (value) => labelOf(VISA_OPTIONS, value) },
  { key: 'entryLevel', group: 'Entry-level', toLabel: (value) => labelOf(ENTRY_LEVEL_OPTIONS, value) },
  { key: 'opportunityType', group: 'Type', toLabel: (value) => labelOf(OPPORTUNITY_TYPE_OPTIONS, value) },
  { key: 'techStack', group: 'Tech', toLabel: plain },
];

function payLabel({ payCurrency, payMin, payMax }: FilterState): string {
  const format = (amount: string): string => Number(amount).toLocaleString('en-US');
  if (payMin && payMax) return `${payCurrency} ${format(payMin)}–${format(payMax)} a year`;
  if (payMin) return `${payCurrency} ${format(payMin)}+ a year`;
  if (payMax) return `Up to ${payCurrency} ${format(payMax)} a year`;
  return `Stated in ${payCurrency}`;
}

const NO_PAY: Partial<FilterState> = { payCurrency: 'all', payMin: '', payMax: '' };

export function filterChips(filters: FilterState, roleOptions: Option[]): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.company) chips.push({ key: 'company', group: 'Company', label: filters.company, patch: { company: '' } });
  if (filters.role !== DEFAULT_FILTERS.role) {
    chips.push({ key: 'role', group: 'Role', label: labelOf(roleOptions, filters.role), patch: { role: DEFAULT_FILTERS.role } });
  }
  for (const { key, group, toLabel } of LIST_FILTERS) {
    for (const value of filters[key]) {
      chips.push({
        key: `${key}:${value}`, group, label: toLabel(value),
        patch: { [key]: filters[key].filter((other) => other !== value) },
      });
    }
  }
  if (filters.date !== DEFAULT_FILTERS.date) {
    chips.push({ key: 'date', group: 'Posted', label: labelOf(DATE_OPTIONS, filters.date), patch: { date: DEFAULT_FILTERS.date } });
  }
  if (filters.payCurrency !== DEFAULT_FILTERS.payCurrency) {
    chips.push({ key: 'pay', group: 'Pay', label: payLabel(filters), patch: NO_PAY });
  }
  if (filters.newOnly) chips.push({ key: 'newOnly', group: 'Show', label: 'New this week', patch: { newOnly: false } });
  if (filters.hideApplied) chips.push({ key: 'hideApplied', group: 'Show', label: 'Hiding applied', patch: { hideApplied: false } });
  return chips;
}

/** What the desktop "More" panel owns; the other filters have a chip of their own. */
const MORE_LIST_KEYS: ListFilterKey[] = ['locations', 'whoCanApply', 'visa', 'entryLevel', 'opportunityType', 'techStack'];

export function moreFilterCount(filters: FilterState): number {
  return MORE_LIST_KEYS.reduce((count, key) => count + filters[key].length, 0)
    + (filters.date !== DEFAULT_FILTERS.date ? 1 : 0)
    + (filters.payCurrency !== DEFAULT_FILTERS.payCurrency ? 1 : 0)
    + (filters.newOnly ? 1 : 0)
    + (filters.hideApplied ? 1 : 0);
}

/** A patch that clears everything inside "More". */
export const clearedMoreFilters = (): Partial<FilterState> => ({
  ...Object.fromEntries(MORE_LIST_KEYS.map((key) => [key, []])),
  ...NO_PAY, date: 'all', newOnly: false, hideApplied: false,
});

/** A patch that clears every filter. Search and the open job are left alone. */
export function clearedFilters(): Partial<FilterState> {
  const { search, ...rest } = DEFAULT_FILTERS;
  void search;
  return rest;
}
