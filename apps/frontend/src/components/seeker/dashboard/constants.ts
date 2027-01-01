// FILE: src/components/seeker/dashboard/constants.ts
import type { CSSProperties } from 'react';

export const ROLE_OPTIONS = [
  { value: 'all', label: 'All roles' },
  { value: 'Frontend', label: 'Frontend' },
  { value: 'Backend', label: 'Backend' },
  { value: 'Full Stack', label: 'Full Stack' },
  { value: 'DevOps/SRE', label: 'DevOps' },
  { value: 'Data', label: 'Data' },
  { value: 'Security', label: 'Security' },
  { value: 'ML/AI', label: 'ML/AI' },
  { value: 'Product', label: 'Product' },
  { value: 'Design', label: 'Design' },
  { value: 'QA', label: 'QA' },
  { value: 'Mobile', label: 'Mobile' },
];

// Multi-select bands: OR within the category. No 'all' sentinel — an empty
// selection means no experience filter.
export const EXPERIENCE_OPTIONS = [
  { value: 'Fresher (0-1y)', label: 'Fresher (0-1y)' },
  { value: 'Junior (1-3y)', label: 'Junior (1-3y)' },
  { value: 'Mid (3-5y)', label: 'Mid (3-5y)' },
  { value: 'Senior (5-8y)', label: 'Senior (5-8y)' },
  { value: 'Staff+ (8y+)', label: 'Staff+ (8y+)' },
];

// Work mode and posted-date options live in filter-schema.ts, which also labels
// the applied-filter chips — re-exported so the controls keep one import.
// Mobile used to carry its own copy and said "3 days" where desktop said
// "Last 3 days".
export { WORKPLACE_OPTIONS, DATE_OPTIONS } from './filter-schema';

export const PAGE_SIZE = 30;

/** Countries and cities offered as chips; the rest are one search away. */
export const MAX_PLACE_CHIPS = 10;

/** Location filter allows at most this many cities at once. */
export const MAX_LOCATIONS = 5;

export const desktopSelectStyle: CSSProperties = {
  // A hairline chip, not a form control: transparent, 8px radius, zinc chevron.
  padding: '7px 28px 7px 12px',
  fontFamily: 'inherit', fontSize: '0.82rem', fontWeight: 500,
  background: 'transparent', color: 'var(--ink-muted)',
  border: '1px solid var(--border)', borderRadius: 8,
  cursor: 'pointer', outline: 'none', appearance: 'none',
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='%23A1A1AA' stroke-width='2'%3E%3Cpath d='M3 5l3 3 3-3'/%3E%3C/svg%3E")`,
  backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center',
};
