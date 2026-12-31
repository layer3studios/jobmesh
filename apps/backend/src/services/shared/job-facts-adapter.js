// FILE: src/services/shared/job-facts-adapter.js
// The ONLY place the user features read the job facts owned by the jobs pipeline:
// country, who can apply, visa, entry level, opportunity type, closing date and
// hiring email. Jobs stored before those facts existed simply lack them, so every
// reader falls back to what older jobs do carry, or answers null for "not known".
// Null is an answer: callers must never turn it into a yes or a no.

// The whole module, not named imports: the jobs pipeline is replacing its COUNTRIES
// table with a city list, and a missing named import would stop the server booting.
import * as targetCountries from '../../core/target-countries.js';
import { buildJobsQuery } from '../../Db/jobs/jobs-query-builder.js';
import { ALL_COUNTRY_CODES, getCountryName, isCountryCode } from './country-code-helpers.js';

/** Fields of the facts, as documented in docs/api-jobs.md. */
const FACT_FIELDS = Object.freeze([
  'places', 'countryCode', 'workMode', 'applyScope', 'applyCountryCodes', 'applyQuote',
  'visaSponsorship', 'visaSponsorshipQuote', 'entryLevel', 'opportunityType',
]);
/** What an employer sets on a job posted here. */
const POSTED_DEADLINE_FIELD = 'applicationDeadline';
/** Not stored by the pipeline yet. Rename them here if it picks other names. */
const CLOSES_AT_FIELD = 'closesAt';
const HIRING_EMAIL_FIELD = 'hiringEmail';
/** readWhoCanApply answers this when a job is open to people everywhere. */
export const ANYWHERE = 'worldwide';

const countryOfLocation = (location) => targetCountries.countryOf(location, ALL_COUNTRY_CODES);

/** Projection covering every fact, for callers that load only what they need. */
export const JOB_FACTS_PROJECTION = Object.freeze(Object.fromEntries([
  ...FACT_FIELDS, POSTED_DEADLINE_FIELD, CLOSES_AT_FIELD, HIRING_EMAIL_FIELD,
  'Location', 'AllLocations', 'WorkplaceType', 'IsRemote', 'ContractType', 'isEntryLevel', 'JobTitle',
  'autoTags',
].map((field) => [field, 1])));

/** "in" or "India" to "IN"; null when it names no country. */
export function toCountryCode(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  const code = text.toUpperCase() === 'UK' ? 'GB' : text.toUpperCase();
  return isCountryCode(code) ? code : countryOfLocation(text);
}

/** Every country a job is in: the stored places, else read from its location text. */
export function readJobCountryCodes(job) {
  const stored = [...(job?.places ?? []).map((place) => place?.countryCode), job?.countryCode]
    .map(toCountryCode).filter(Boolean);
  if (stored.length > 0) return [...new Set(stored)];
  const locations = [job?.Location, job?.location, ...(job?.AllLocations ?? [])];
  return [...new Set(locations.map((location) => (
    typeof location === 'string' ? countryOfLocation(location) : null)).filter(Boolean))];
}

/** "remote", "hybrid", "on-site", the older free text, or null. */
export function readWorkMode(job) {
  if (job?.workMode && job.workMode !== 'unknown') return job.workMode;
  return job?.WorkplaceType || null;
}

export function readIsRemote(job) {
  const workMode = readWorkMode(job);
  if (['remote', 'hybrid', 'on-site'].includes(workMode)) return workMode === 'remote';
  return job?.IsRemote === true || /\bremote\b/i.test(`${workMode ?? ''} ${job?.Location ?? ''}`);
}

/** true, false, or null when the job does not say. */
export function readOffersVisa(job) {
  return { yes: true, no: false }[job?.visaSponsorship] ?? null;
}

/** The stored type, else "internship" when the title or contract says so, else null. */
export function readOpportunityType(job) {
  if (typeof job?.opportunityType === 'string') return job.opportunityType;
  return /\bintern(ship)?s?\b/i.test(`${job?.JobTitle ?? ''} ${job?.ContractType ?? ''}`) ? 'internship' : null;
}

/** Closing date as a Date, or null. */
export function readClosesAt(job) {
  const value = job?.[CLOSES_AT_FIELD] ?? job?.[POSTED_DEADLINE_FIELD];
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** The country codes people may apply from, ANYWHERE, or null when the job does not say. */
export function readWhoCanApply(job) {
  if (job?.applyScope === 'worldwide') return ANYWHERE;
  const codes = (job?.applyCountryCodes ?? []).filter(isCountryCode);
  return job?.applyScope === 'countries' && codes.length > 0 ? codes : null;
}

export const readHiringEmail = (job) => job?.[HIRING_EMAIL_FIELD] ?? null;

export function readIsEntryLevel(job) {
  if (job?.entryLevel === 'yes' || job?.entryLevel === 'no') return job.entryLevel === 'yes';
  return job?.isEntryLevel === true || job?.autoTags?.experienceBand === 'Fresher (0-1y)';
}

/** All facts together, for one job. */
export function readJobFacts(job) {
  return {
    countryCodes: readJobCountryCodes(job),
    isRemote: readIsRemote(job),
    whoCanApply: readWhoCanApply(job),
    whoCanApplyQuote: job?.applyQuote ?? null,
    offersVisa: readOffersVisa(job),
    visaQuote: job?.visaSponsorshipQuote ?? null,
    isEntryLevel: readIsEntryLevel(job),
    opportunityType: readOpportunityType(job),
    closesAt: readClosesAt(job),
  };
}

const escapeRegex = (term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mongo filter for the jobs in a country: by the stored places, or, for a job without
 * them, by a location text that names the country, a region or a city of it. The text
 * is loose; readJobCountryCodes gives the exact answer afterwards.
 */
export function buildCountryClause(countryCode) {
  const countryName = getCountryName(countryCode);
  const known = targetCountries.COUNTRIES?.[countryCode];
  const terms = [countryName, ...(known?.names ?? []), ...(known?.regions ?? []), ...(known?.cities ?? [])]
    .map(escapeRegex).join('|');
  const namesCountry = { $regex: terms, $options: 'i' };
  return { $or: [
    { 'places.countryCode': countryCode },
    { 'places.0': { $exists: false }, $or: [{ Location: namesCountry }, { AllLocations: namesCountry }] },
  ] };
}

/**
 * The job board's own filter for a user's search. Both spellings of each option are
 * given: the jobs pipeline renames them, and buildJobsQuery ignores a name it does not
 * know, which would drop the filter without an error. The country is not passed; use
 * buildCountryClause, which also finds jobs without stored places.
 */
export function buildJobSearchQuery({ searchText, city, workMode, isEntryLevelOnly }) {
  const cities = city ? [city] : [];
  return buildJobsQuery({
    searchFilter: searchText, locations: cities, workplace: workMode ?? null, entryLevel: isEntryLevelOnly || null,
    searchText, cities, workModes: workMode ? [workMode] : [], isEntryLevelOnly: Boolean(isEntryLevelOnly),
  });
}
