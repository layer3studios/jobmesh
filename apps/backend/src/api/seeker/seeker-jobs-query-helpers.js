// FILE: src/api/seeker/seeker-jobs-query-helpers.js
// Reads the job feed's query string into checked filters. A value the feed does not
// know is a 400, not a filter that is quietly left out: the caller would otherwise see
// every job and believe they were filtered.
//
// The older parameters (locations, workplace, remote, entryLevel=true, salaryMin,
// salaryMax) keep working and end up in the same filters.

import { HttpError } from '../../middleware/error-handler-middleware.js';
import { isCountryCode } from '../../core/location/country-names.js';
import { OPPORTUNITY_TYPES } from '../../core/jobFacts/opportunity-type.js';

const MAXIMUM_VALUES = 20;
const MAXIMUM_CITIES = 5;
const ANSWERS = ['yes', 'no', 'unknown'];
const WORK_MODES = ['remote', 'hybrid', 'on-site', 'unknown'];
const APPLY_SCOPES = ['worldwide', 'countries', 'unknown'];
export const JOB_SORTS = ['newest', 'entry-level', 'relevance'];

/** ?country=IN,US and ?country=IN&country=US both mean two values. */
const readList = (value) => [].concat(value ?? []).join(',').split(',')
  .map((item) => item.trim()).filter(Boolean).slice(0, MAXIMUM_VALUES);
const readText = (value) => (typeof value === 'string' ? value.trim() : '') || null;

function readChoices(query, name, allowedValues) {
  const values = readList(query[name]).map((value) => value.toLowerCase());
  const unknownValue = values.find((value) => !allowedValues.includes(value));
  if (unknownValue) throw new HttpError(400, `${name} must be one of: ${allowedValues.join(', ')}`);
  return [...new Set(values)];
}

function readCountries(values, name) {
  const codes = values.map((value) => (value.toUpperCase() === 'UK' ? 'GB' : value.toUpperCase()));
  const unknownCode = codes.find((code) => !isCountryCode(code));
  if (unknownCode) throw new HttpError(400, `${name} takes two-letter country codes, not "${unknownCode}"`);
  return [...new Set(codes)];
}

function readAmount(query, name) {
  const text = readText(query[name]);
  if (text === null) return null;
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount < 0) throw new HttpError(400, `${name} must be a number`);
  return amount || null;
}

/** ?whoCanApply=IN: jobs open to India or to everyone. =worldwide or =unknown: just those. */
function readWhoCanApply(query) {
  const values = readList(query.whoCanApply);
  const applyScopes = values.map((value) => value.toLowerCase()).filter((value) => APPLY_SCOPES.includes(value));
  const applyCountries = readCountries(values.filter((value) => !APPLY_SCOPES.includes(value.toLowerCase())), 'whoCanApply');
  if (applyCountries.length > 0) applyScopes.push('worldwide');
  return { applyScopes: [...new Set(applyScopes)], applyCountries };
}

function readPay(query) {
  const payMinimum = readAmount(query, 'payMin');
  const payMaximum = readAmount(query, 'payMax');
  const payCurrency = readText(query.payCurrency)?.toUpperCase() ?? null;
  if (payCurrency && !/^[A-Z]{3}$/.test(payCurrency)) throw new HttpError(400, 'payCurrency must be a code such as USD');
  if ((payMinimum || payMaximum) && !payCurrency) throw new HttpError(400, 'payMin and payMax need payCurrency');
  return { payCurrency, payMinimum, payMaximum };
}

/** Old clients send free text here, so an unknown mode is ignored as it always was. */
const readOldWorkplace = (query) => (readList(query.workplace).length > 0 ? readList(query.workplace) : [query.remote === 'true' && 'remote'])
  .map((mode) => String(mode).toLowerCase()).filter((mode) => WORK_MODES.includes(mode));

export function readJobFilters(query) {
  const workModes = readChoices(query, 'workMode', WORK_MODES);
  const isEntryLevelOnly = query.entryLevel === 'true';
  const hasOldEntryLevel = ['true', 'false'].includes(query.entryLevel);
  const oldSalary = (name) => { const amount = parseFloat(query[name]); return amount > 0 ? amount : null; };
  return {
    company: readText(query.company),
    countries: readCountries(readList(query.country), 'country'),
    cities: [...readList(query.city), ...readList(query.locations)].slice(0, MAXIMUM_CITIES),
    workModes: workModes.length > 0 ? workModes : readOldWorkplace(query),
    ...readWhoCanApply(query),
    visaSponsorship: readChoices(query, 'visaSponsorship', ANSWERS),
    entryLevels: hasOldEntryLevel ? [] : readChoices(query, 'entryLevel', ANSWERS),
    isEntryLevelOnly,
    opportunityTypes: readChoices(query, 'opportunityType', Object.values(OPPORTUNITY_TYPES)),
    roleCategory: readText(query.roleCategory),
    experienceBands: readList(query.experienceBand),
    techStack: readList(query.techStack),
    dateFilter: query.newThisWeek === 'true' ? '7d' : readText(query.date),
    searchText: readText(query.search),
    ...readPay(query),
    salaryMinLpa: oldSalary('salaryMin'),
    salaryMaxLpa: oldSalary('salaryMax'),
  };
}

/** newest, unless there is a search: then the best match comes first. */
export function readJobSort(query) {
  const [sort] = readChoices(query, 'sort', JOB_SORTS);
  return sort ?? (readText(query.search) ? 'relevance' : 'newest');
}
