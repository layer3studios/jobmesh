// FILE: src/services/shared/job-facts-adapter.js
// The ONLY place the user features read the facts stored on a job (core/jobFacts):
// country, who can apply, visa, entry level, type and closing date.
//
// UNKNOWN IS AN ANSWER. It is always null here, and callers must never turn it into a
// yes or a no. The older guesses on a job (isEntryLevel, autoTags) are not read at all.
//
// Jobs an employer posts here have no stored facts. For those, only what the employer
// filled in is read: the location, the work mode and the deadline.

import { normalizeWorkMode } from '../../core/processor/mappers/mapper-helpers.js';
import { resolveLocation } from '../../core/location/resolve-location.js';
import { buildJobsQuery } from '../../Db/jobs/jobs-query-builder.js';
import { isCountryCode } from './country-code-helpers.js';

/** readWhoCanApply answers this when a job is open to people everywhere. */
export const ANYWHERE = 'worldwide';

/** Projection covering every fact, for callers that load only what they need. */
export const JOB_FACTS_PROJECTION = Object.freeze(Object.fromEntries([
  'places', 'countryCode', 'workMode', 'applyScope', 'applyCountryCodes', 'applyQuote',
  'visaSponsorship', 'visaSponsorshipQuote', 'entryLevel', 'entryLevelQuote', 'opportunityType',
  'closesAt', 'closesAtQuote', 'applicationDeadline', 'Location', 'JobTitle', 'autoTags',
].map((field) => [field, 1])));

const toYesNo = (answer) => ({ yes: true, no: false }[answer] ?? null);
const unique = (values) => [...new Set(values)];

const countriesOfLocation = (location) => (typeof location === 'string'
  ? resolveLocation(location).places.map((place) => place.countryCode).filter(Boolean) : []);

/** "in" or "India" to "IN"; null when it names no country. */
export function toCountryCode(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const code = value.trim().toUpperCase() === 'UK' ? 'GB' : value.trim().toUpperCase();
  return isCountryCode(code) ? code : countriesOfLocation(value)[0] ?? null;
}

/** Every country a job is in. Empty when it names none, or a city that is in several. */
export function readJobCountryCodes(job) {
  const hasStoredPlaces = Array.isArray(job?.places) || Boolean(job?.countryCode);
  if (!hasStoredPlaces) return unique(countriesOfLocation(job?.location));
  return unique([...(job.places ?? []).map((place) => place?.countryCode), job.countryCode].filter(isCountryCode));
}

/** "remote", "hybrid", "on-site", or null when the job does not say. */
export function readWorkMode(job) {
  if (job?.workMode) return job.workMode === 'unknown' ? null : job.workMode;
  return normalizeWorkMode(job?.workplaceType);
}

/** true, false, or null when the job does not say. */
export function readIsRemote(job) {
  const workMode = readWorkMode(job);
  return workMode === null ? null : workMode === 'remote';
}

export const readOffersVisa = (job) => toYesNo(job?.visaSponsorship);
export const readIsEntryLevel = (job) => toYesNo(job?.entryLevel);
export const readOpportunityType = (job) => job?.opportunityType ?? null;

/** The end of the last day to apply, or null. A calendar day: show it in UTC. */
export function readClosesAt(job) {
  const value = job?.closesAt ?? job?.applicationDeadline;
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** The country codes people may apply from, ANYWHERE, or null when the job does not say. */
export function readWhoCanApply(job) {
  if (job?.applyScope === 'worldwide') return ANYWHERE;
  const codes = (job?.applyCountryCodes ?? []).filter(isCountryCode);
  return job?.applyScope === 'countries' && codes.length > 0 ? codes : null;
}

/** All facts together, for one job. A quote is the posting's own words. */
export function readJobFacts(job) {
  return {
    countryCodes: readJobCountryCodes(job),
    workMode: readWorkMode(job),
    isRemote: readIsRemote(job),
    whoCanApply: readWhoCanApply(job),
    whoCanApplyQuote: job?.applyQuote ?? null,
    offersVisa: readOffersVisa(job),
    visaQuote: job?.visaSponsorshipQuote ?? null,
    isEntryLevel: readIsEntryLevel(job),
    entryLevelQuote: job?.entryLevelQuote ?? null,
    opportunityType: readOpportunityType(job),
    closesAt: readClosesAt(job),
    closesAtQuote: job?.closesAtQuote ?? null,
  };
}

const listOf = (value) => (value ? [value] : []);

/**
 * The job board's own filter for a user's search. Every filter keeps only jobs that
 * STATE the wanted answer, so a job that does not say is never sent as if it did.
 * buildJobsQuery ignores names it does not know; job-search-filters.test.js notices.
 */
export function buildJobSearchQuery({
  searchText, countryCode, city, workMode, opportunityType, isEntryLevelOnly, isVisaSponsoredOnly, canApplyFrom,
}) {
  return buildJobsQuery({
    searchText,
    countries: listOf(countryCode),
    cities: listOf(city),
    workModes: listOf(workMode),
    opportunityTypes: listOf(opportunityType),
    entryLevels: isEntryLevelOnly ? ['yes'] : [],
    visaSponsorship: isVisaSponsoredOnly ? ['yes'] : [],
    applyCountries: listOf(canApplyFrom),
    applyScopes: canApplyFrom ? [ANYWHERE] : [], // open to the world includes them
  });
}
