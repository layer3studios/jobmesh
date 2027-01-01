// FILE: src/components/seeker/career/match-text.ts
import type { MatchCheck, MatchCheckStatus, WorkCountries } from '../../../types/career';
import { listCountryNames } from '../../../lib/countries';
import { NOT_STATED } from '../dashboard/filter-options';

const CHECK_NAMES: Record<MatchCheck['type'], string> = { country: 'Country', visa: 'Visa', experience: 'Experience', degree: 'Degree' };

type BadgeVariant = 'danger' | 'warning' | 'success' | 'neutral';
const STATUS: Record<MatchCheckStatus, { label: string; variant: BadgeVariant }> = {
  blocked: { label: 'Rules you out', variant: 'danger' },
  check: { label: 'Please check', variant: 'warning' },
  ok: { label: 'Fine', variant: 'success' },
  unknown: { label: NOT_STATED, variant: 'neutral' },
};

export const checkName = (check: MatchCheck): string => CHECK_NAMES[check.type] ?? check.type;
export const checkStatus = (check: MatchCheck) => STATUS[check.status] ?? STATUS.unknown;

export function describeWorkCountries({ countryCodes, source }: WorkCountries): string {
  if (source === 'none' || countryCodes.length === 0) return 'Tell us where you can work without a visa, and we can check country and visa rules.';
  const countries = listCountryNames(countryCodes);
  return source === 'saved' ? `Checked for someone who can work in ${countries}.` : `We guessed from your resume that you can work in ${countries}.`;
}
