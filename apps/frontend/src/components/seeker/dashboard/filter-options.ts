// FILE: src/components/seeker/dashboard/filter-options.ts
// The choices every filter control offers, and how each one reads. Desktop,
// mobile and the applied-filter chips share them, so a chip can never show a
// raw value like "3d" or "on-site".

export interface Option { value: string; label: string; }

export const NOT_STATED = 'Not stated';

export const DATE_OPTIONS: Option[] = [
  { value: 'all', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: '3d', label: 'Last 3 days' },
  { value: '7d', label: 'Last week' },
  { value: '30d', label: 'Last month' },
];

export const WORKPLACE_OPTIONS: Option[] = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'on-site', label: 'On-site' },
  { value: 'unknown', label: NOT_STATED },
];

/** The two answers that are not a country; countries use their own code. */
export const APPLY_SCOPE_OPTIONS: Option[] = [
  { value: 'worldwide', label: 'Anyone, worldwide' },
  { value: 'unknown', label: NOT_STATED },
];

export const VISA_OPTIONS: Option[] = [
  { value: 'yes', label: 'Sponsored' },
  { value: 'no', label: 'Not sponsored' },
  { value: 'unknown', label: NOT_STATED },
];

export const ENTRY_LEVEL_OPTIONS: Option[] = [
  { value: 'yes', label: 'Entry-level' },
  { value: 'no', label: 'Needs experience' },
  { value: 'unknown', label: NOT_STATED },
];

export const OPPORTUNITY_TYPE_OPTIONS: Option[] = [
  { value: 'job', label: 'Job' },
  { value: 'internship', label: 'Internship' },
  { value: 'apprenticeship', label: 'Apprenticeship' },
  { value: 'research', label: 'Research' },
];

export const PAY_CURRENCY_OPTIONS: Option[] = [
  { value: 'all', label: 'Any currency' },
  { value: 'USD', label: 'USD $' },
  { value: 'EUR', label: 'EUR €' },
  { value: 'GBP', label: 'GBP £' },
  { value: 'INR', label: 'INR ₹' },
  { value: 'CAD', label: 'CAD $' },
  { value: 'AUD', label: 'AUD $' },
  { value: 'SGD', label: 'SGD $' },
  { value: 'AED', label: 'AED' },
];

export const labelOf = (options: Option[], value: string): string =>
  options.find((option) => option.value === value)?.label ?? value;
