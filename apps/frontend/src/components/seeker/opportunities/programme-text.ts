// FILE: src/components/seeker/opportunities/programme-text.ts
// Dates, places and who can apply, in words. What the official page does not say
// reads "Not stated".
import { listCountryNames } from '../../../lib/countries';
import type { Programme, ProgrammeKind } from '../../../types/opportunities';
import { NOT_STATED } from '../dashboard/filter-options';

const MILLISECONDS_PER_DAY = 86_400_000;
const CLOSING_SOON_DAYS = 14;

const KIND_LABELS: Record<ProgrammeKind, string> = {
  'research-programme': 'Research programme',
  fellowship: 'Fellowship',
  'internship-programme': 'Internship programme',
  'government-portal': 'Government portal',
};

export const kindLabel = (kind: ProgrammeKind): string => KIND_LABELS[kind] ?? kind;

/** In UTC, so a deadline reads as the official page writes it and never a day later. */
export const formatDay = (date: string): string =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export interface DeadlineText {
  text: string;
  isClosingSoon: boolean;
}

/** "Closes 21 Jan 2027 · 19 days left" */
export function describeClosing(closesAt: string, now: Date = new Date()): DeadlineText {
  const daysLeft = Math.ceil((new Date(closesAt).getTime() - now.getTime()) / MILLISECONDS_PER_DAY);
  const left = daysLeft <= 1 ? 'last day' : `${daysLeft} days left`;
  return { text: `Closes ${formatDay(closesAt)} · ${left}`, isClosingSoon: daysLeft <= CLOSING_SOON_DAYS };
}

export function describeDeadline(programme: Programme, now: Date = new Date()): DeadlineText {
  if (programme.opensAt && new Date(programme.opensAt) > now) {
    const closing = programme.deadlineAt ? `, closes ${formatDay(programme.deadlineAt)}` : '';
    return { text: `Opens ${formatDay(programme.opensAt)}${closing}`, isClosingSoon: false };
  }
  if (programme.deadlineAt) return describeClosing(programme.deadlineAt, now);
  return { text: programme.deadlineNote ?? `Deadline: ${NOT_STATED.toLowerCase()}`, isClosingSoon: false };
}

export function describePlace(programme: Programme): string {
  const places = [programme.countryCodes.length > 0 && listCountryNames(programme.countryCodes), programme.isRemote && 'Remote'];
  return places.filter(Boolean).join(' or ') || NOT_STATED;
}

export function describeWhoCanApply({ applyScope, applyCountryCodes }: Programme): string {
  if (applyScope === 'worldwide') return 'Anyone, worldwide';
  if (applyScope === 'countries' && applyCountryCodes.length > 0) return `People in ${listCountryNames(applyCountryCodes)}`;
  return NOT_STATED;
}
