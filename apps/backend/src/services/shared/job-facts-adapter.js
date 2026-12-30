// FILE: src/services/shared/job-facts-adapter.js
// The ONLY place the user features read the job facts owned by the jobs pipeline:
// country, who can apply, visa, entry level, opportunity type, closing date and
// hiring email. Jobs stored before those fields existed simply lack them, so every
// reader falls back to what older jobs do carry, or answers null for "not known".
// Null is an answer: callers must never turn it into a yes or a no.
//
// If a field is named differently in the jobs collection, add its name to FIELDS.

// The whole module, not named imports: the jobs pipeline is replacing its COUNTRIES
// table with a city list, and a missing named import would stop the server booting.
import * as targetCountries from '../../core/target-countries.js';
import { ALL_COUNTRY_CODES, getCountryName, isCountryCode } from './country-code-helpers.js';

/** Candidate document paths per fact, most specific first. */
const FIELDS = Object.freeze({
  countryCode: ['countryCode', 'CountryCode', 'countryCodes', 'country', 'Country', 'location.countryCode'],
  whoCanApply: ['whoCanApply', 'jobFacts.whoCanApply', 'eligibility.whoCanApply', 'facts.whoCanApply'],
  visa: ['visaSponsorship', 'jobFacts.visaSponsorship', 'jobFacts.visa', 'visa', 'facts.visa'],
  opportunityType: ['opportunityType', 'jobFacts.opportunityType', 'facts.opportunityType'],
  closesAt: ['closesAt', 'applicationDeadline', 'jobFacts.closesAt', 'deadlineAt'],
  hiringEmail: ['hiringEmail', 'publishedHiringEmail', 'jobFacts.hiringEmail'],
});

const countryOfLocation = (location) => targetCountries.countryOf(location, ALL_COUNTRY_CODES);

/** Projection covering every fact, for callers that load only what they need. */
export const JOB_FACTS_PROJECTION = Object.freeze(Object.fromEntries([
  ...Object.values(FIELDS).flat().map((path) => path.split('.')[0]),
  'Location', 'AllLocations', 'WorkplaceType', 'IsRemote', 'ContractType', 'isEntryLevel', 'JobTitle',
  'autoTags',
].map((field) => [field, 1])));

const readPath = (job, path) => path.split('.').reduce((node, key) => node?.[key], job);

/** A fact may be stored bare or as { value, quote }. Empty values count as missing. */
function readFact(job, factName) {
  for (const path of FIELDS[factName]) {
    const stored = readPath(job, path);
    const value = stored && typeof stored === 'object' && !Array.isArray(stored) && 'value' in stored
      ? stored.value : stored;
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return null;
}

/** "in" or "India" to "IN"; null when it names no country. */
export function toCountryCode(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  const code = text.toUpperCase() === 'UK' ? 'GB' : text.toUpperCase();
  return isCountryCode(code) ? code : countryOfLocation(text);
}

/** Every country a job is in: the stored field, else read from its location text. */
export function readJobCountryCodes(job) {
  const stored = [readFact(job, 'countryCode')].flat().map(toCountryCode).filter(Boolean);
  if (stored.length > 0) return [...new Set(stored)];
  const locations = [job?.Location, job?.location, ...(job?.AllLocations ?? [])];
  return [...new Set(locations.map((location) => (
    typeof location === 'string' ? countryOfLocation(location) : null)).filter(Boolean))];
}

export function readIsRemote(job) {
  return job?.IsRemote === true || /\bremote\b/i.test(`${job?.WorkplaceType ?? ''} ${job?.Location ?? ''}`);
}

/** true, false, or null when the job does not say. */
export function readOffersVisa(job) {
  const value = readFact(job, 'visa');
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return null;
  if (/^(no|none|false|not[\s_-]?(offered|available|provided|sponsored))$/i.test(value.trim())) return false;
  if (/^(yes|true|offered|available|provided|sponsored)$/i.test(value.trim())) return true;
  return null;
}

/** The stored type, else "internship" when the title or contract says so, else null. */
export function readOpportunityType(job) {
  const stored = readFact(job, 'opportunityType');
  if (typeof stored === 'string') return stored.trim().toLowerCase().replace(/[\s_]+/g, '-');
  return /\bintern(ship)?s?\b/i.test(`${job?.JobTitle ?? ''} ${job?.ContractType ?? ''}`) ? 'internship' : null;
}

/** Closing date as a Date, or null. */
export function readClosesAt(job) {
  const value = readFact(job, 'closesAt');
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** Who may apply, as stored: a string or a list of strings. Null when unknown. */
export const readWhoCanApply = (job) => readFact(job, 'whoCanApply');

export const readHiringEmail = (job) => readFact(job, 'hiringEmail');

export function readIsEntryLevel(job) {
  return job?.isEntryLevel === true || job?.autoTags?.experienceBand === 'Fresher (0-1y)';
}

/** All facts together, for one job. */
export function readJobFacts(job) {
  return {
    countryCodes: readJobCountryCodes(job),
    isRemote: readIsRemote(job),
    whoCanApply: readWhoCanApply(job),
    offersVisa: readOffersVisa(job),
    isEntryLevel: readIsEntryLevel(job),
    opportunityType: readOpportunityType(job),
    closesAt: readClosesAt(job),
  };
}

const escapeRegex = (term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mongo filter that keeps every job that MAY be in a country: the stored field, or a
 * location that names the country, a region or a city of it. Deliberately loose;
 * readJobCountryCodes gives the exact answer afterwards.
 */
export function buildCountryClause(countryCode) {
  const countryName = getCountryName(countryCode);
  const storedValues = [countryCode, countryName];
  const clauses = FIELDS.countryCode.flatMap((path) => [path, `${path}.value`])
    .map((path) => ({ [path]: { $in: storedValues } }));
  const known = targetCountries.COUNTRIES?.[countryCode];
  const terms = [countryName, ...(known?.names ?? []), ...(known?.regions ?? []), ...(known?.cities ?? [])]
    .map(escapeRegex).join('|');
  clauses.push({ Location: { $regex: terms, $options: 'i' } }, { AllLocations: { $regex: terms, $options: 'i' } });
  return { $or: clauses };
}
