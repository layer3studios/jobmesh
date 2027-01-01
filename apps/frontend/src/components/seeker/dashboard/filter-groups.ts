// FILE: src/components/seeker/dashboard/filter-groups.ts
// The chip groups of the filter panel, as plain values: which choices there are,
// how many open jobs each has, which are on, and the patch each one writes. The
// desktop panel and the mobile sheet draw the same groups in their own style.
import { countryName } from '../../../lib/countries';
import { MAX_LOCATIONS, MAX_PLACE_CHIPS } from './constants';
import {
  APPLY_SCOPE_OPTIONS, DATE_OPTIONS, ENTRY_LEVEL_OPTIONS, OPPORTUNITY_TYPE_OPTIONS, VISA_OPTIONS, WORKPLACE_OPTIONS, type Option,
} from './filter-options';
import type { DateValue, FilterState } from './filter-state';
import type { ChoiceCount, JobFacets } from './useJobFacets';

export interface FilterChoice {
  value: string;
  label: string;
  isOn: boolean;
  isDisabled?: boolean;
  patch: Partial<FilterState>;
}

export interface FilterGroup {
  key: string;
  label: string;
  choices: FilterChoice[];
  hint?: string;
}

const MAX_TECH_CHIPS = 16;

export const toggleValue = (values: string[], value: string): string[] =>
  values.includes(value) ? values.filter((other) => other !== value) : [...values, value];

const withCount = (label: string, count: number | undefined): string =>
  count === undefined ? label : `${label} · ${count.toLocaleString('en-US')}`;

type ListKey = 'workplace' | 'visa' | 'entryLevel' | 'opportunityType' | 'whoCanApply';

/** A fixed list of answers. Counts come from the facets, and only when they are loaded. */
function answerChoices(filters: FilterState, key: ListKey, options: Option[], counts: ChoiceCount[] = []): FilterChoice[] {
  return options.map(({ value, label }) => ({
    value,
    label: withCount(label, counts.length ? counts.find((choice) => choice.value === value)?.count ?? 0 : undefined),
    isOn: filters[key].includes(value),
    patch: { [key]: toggleValue(filters[key], value) },
  }));
}

/** The chosen values first, so a choice that is not in the top list can still be removed. */
const chosenFirst = (chosen: string[], offered: string[], limit: number): string[] =>
  [...new Set([...chosen, ...offered])].slice(0, Math.max(limit, chosen.length));

export function countryOptions(facets: JobFacets): Option[] {
  return facets.countries.map(({ countryCode, name, count }) => ({ value: countryCode, label: withCount(name, count) }));
}

export function countryGroup(filters: FilterState, facets: JobFacets): FilterGroup {
  const codes = chosenFirst(filters.countries, facets.countries.map((country) => country.countryCode), MAX_PLACE_CHIPS);
  return {
    key: 'countries', label: 'Country',
    choices: codes.map((countryCode) => ({
      value: countryCode, label: countryName(countryCode), isOn: filters.countries.includes(countryCode),
      patch: { countries: toggleValue(filters.countries, countryCode) },
    })),
  };
}

export function cityGroup(filters: FilterState, facets: JobFacets): FilterGroup {
  const inChosenCountries = facets.cities.filter(({ countryCode }) =>
    filters.countries.length === 0 || (countryCode !== null && filters.countries.includes(countryCode)));
  const cities = chosenFirst(filters.locations, inChosenCountries.map(({ city }) => city), MAX_PLACE_CHIPS);
  const isFull = filters.locations.length >= MAX_LOCATIONS;
  return {
    key: 'locations',
    label: filters.locations.length ? `City · ${filters.locations.length}/${MAX_LOCATIONS}` : 'City',
    hint: isFull ? `Up to ${MAX_LOCATIONS} cities. Remove one to add another.` : undefined,
    choices: cities.map((city) => {
      const isOn = filters.locations.includes(city);
      return { value: city, label: city, isOn, isDisabled: isFull && !isOn, patch: { locations: toggleValue(filters.locations, city) } };
    }),
  };
}

export function whoCanApplyGroup(filters: FilterState): FilterGroup {
  const countries = filters.whoCanApply.filter((value) => value.length === 2);
  return {
    key: 'whoCanApply', label: 'Who can apply',
    hint: countries.length ? 'Includes jobs open to everyone. Jobs that do not say are left out: add “Not stated” to see them.' : undefined,
    choices: [
      ...countries.map((countryCode) => ({
        value: countryCode, label: `People in ${countryName(countryCode)}`, isOn: true,
        patch: { whoCanApply: toggleValue(filters.whoCanApply, countryCode) },
      })),
      ...answerChoices(filters, 'whoCanApply', APPLY_SCOPE_OPTIONS),
    ],
  };
}

export function workModeGroup(filters: FilterState, facets: JobFacets): FilterGroup {
  return { key: 'workplace', label: 'Work mode', choices: answerChoices(filters, 'workplace', WORKPLACE_OPTIONS, facets.workModes) };
}

export function answerGroups(filters: FilterState, facets: JobFacets): FilterGroup[] {
  return [
    { key: 'visa', label: 'Visa sponsorship', choices: answerChoices(filters, 'visa', VISA_OPTIONS, facets.visaSponsorship) },
    { key: 'entryLevel', label: 'Entry-level', choices: answerChoices(filters, 'entryLevel', ENTRY_LEVEL_OPTIONS, facets.entryLevels) },
    { key: 'opportunityType', label: 'Type', choices: answerChoices(filters, 'opportunityType', OPPORTUNITY_TYPE_OPTIONS, facets.opportunityTypes) },
  ];
}

export function dateGroup(filters: FilterState): FilterGroup {
  return {
    key: 'date', label: 'Posted',
    choices: DATE_OPTIONS.map(({ value, label }) => ({ value, label, isOn: filters.date === value, patch: { date: value as DateValue } })),
  };
}

export function techGroup(filters: FilterState, facets: JobFacets): FilterGroup {
  return {
    key: 'techStack', label: 'Tech stack',
    choices: chosenFirst(filters.techStack, facets.techStack.map(({ tag }) => tag), MAX_TECH_CHIPS).map((tag) => ({
      value: tag, label: tag, isOn: filters.techStack.includes(tag), patch: { techStack: toggleValue(filters.techStack, tag) },
    })),
  };
}

export function showGroup(filters: FilterState): FilterGroup {
  return {
    key: 'show', label: 'Show',
    choices: [
      { value: 'newOnly', label: 'New this week', isOn: filters.newOnly, patch: { newOnly: !filters.newOnly } },
      { value: 'hideApplied', label: 'Hide applied', isOn: filters.hideApplied, patch: { hideApplied: !filters.hideApplied } },
    ],
  };
}
