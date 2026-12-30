// FILE: src/Db/jobs/jobs-query-builder.js
// Builds the Mongo filter for the job feed. Every filter is one condition on a stored
// field, so the database answers it across all jobs and an index can serve it. The
// facts behind them (work mode, who can apply, …) come from core/jobFacts.
import { ENTRY_LEVEL_RANKS } from '../../core/jobFacts/index.js';
import { findCityNames } from '../../core/location/city-index.js';

/**
 * Admin-hidden jobs are excluded from every seeker-facing read below.
 * `{ adminHiddenAt: null }` matches documents where the field is null OR
 * absent, so the existing corpus needs no backfill. This is the ONLY hook the
 * admin job browser has into the seeker read path — hiding never touches
 * `Status` (which means expired/inactive) or a native posting's `status`
 * (which belongs to the employer).
 */
export const NOT_ADMIN_HIDDEN = { adminHiddenAt: null };

/** At this length and above, a query is treated as words and goes to $text. */
export const MIN_TEXT_SEARCH_LENGTH = 3;

const DAYS_BY_DATE_FILTER = { today: 1, '24h': 1, '1d': 1, '3d': 3, '7d': 7, '30d': 30 };
const MILLISECONDS_PER_DAY = 86_400_000;
const ENTRY_LEVEL_BANDS = ['Fresher (0-1y)', 'fresher', 'Entry Level'];
const RUPEES_PER_LAKH = 100_000;

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One value reads better, and sorts better, as an equality than as a one-item $in. */
const oneOf = (values) => (values.length === 1 ? values[0] : { $in: values });
const hasValues = (values) => Array.isArray(values) && values.length > 0;

/** True when this filter carries a $text clause — the caller sorts by relevance. */
export function hasTextSearch(query) {
  if (!query || typeof query !== 'object') return false;
  if (query.$text) return true;
  return Array.isArray(query.$and) && query.$and.some((clause) => clause?.$text);
}

/** Country and city must hold for the SAME place: "Pune" + "US" is not Pune plus New York. */
function placeClause({ countries, cities }) {
  const cityNames = (cities ?? []).flatMap(findCityNames);
  if (hasValues(countries) && hasValues(cityNames)) {
    return { places: { $elemMatch: { countryCode: oneOf(countries), city: oneOf(cityNames) } } };
  }
  if (hasValues(cityNames)) return { 'places.city': oneOf(cityNames) };
  return hasValues(countries) ? { 'places.countryCode': oneOf(countries) } : null;
}

/** Someone in a country can also apply to a job that is open to the whole world. */
function whoCanApplyClause({ applyScopes, applyCountries }) {
  const clauses = [];
  if (hasValues(applyScopes)) clauses.push({ applyScope: oneOf(applyScopes) });
  if (hasValues(applyCountries)) clauses.push({ applyCountryCodes: oneOf(applyCountries) });
  if (clauses.length === 0) return null;
  return clauses.length === 1 ? clauses[0] : { $or: clauses };
}

function experienceBandClause(experienceBands) {
  if (!hasValues(experienceBands)) return null;
  const clauses = experienceBands.map((band) => (ENTRY_LEVEL_BANDS.includes(band)
    ? { $or: [{ 'autoTags.experienceBand': band }, { isEntryLevel: true }] }
    : { 'autoTags.experienceBand': band }));
  return clauses.length === 1 ? clauses[0] : { $or: clauses };
}

/** The job's yearly range must overlap the requested one, in the same currency. */
function payClauses({ payCurrency, payMinimum, payMaximum }) {
  if (!payCurrency) return [];
  // The lower bound is always there: it is what leaves out jobs that state no pay.
  const clauses = [{ payCurrency }, { payYearlyMaximum: { $gte: payMinimum ?? 1 } }];
  if (payMaximum) clauses.push({ payYearlyMinimum: { $lte: payMaximum } });
  return clauses;
}

/**
 * Free text. $text rides the jobs_text_search index (see job-indexes.js).
 *
 * The two paths are not interchangeable, so the length gate is deliberate:
 *   - $text matches whole WORDS (stemmed, case- and diacritic-insensitive), so
 *     "engineering" finds "engineer" but "Jav" does not find "Java".
 *   - a 1-2 character query is almost always someone mid-prefix, which is
 *     exactly what $text cannot do, so those keep a substring regex.
 */
function searchClause(searchText) {
  const search = searchText?.trim() ?? '';
  if (search.length >= MIN_TEXT_SEARCH_LENGTH) return { $text: { $search: search } };
  if (search.length < 2) return null;
  const pattern = { $regex: escapeRegex(search), $options: 'i' };
  return { $or: [
    { JobTitle: pattern }, { Company: pattern }, { Location: pattern },
    { 'autoTags.techStack': pattern }, { Department: pattern },
  ] };
}

/** LPA (lakh rupees per year) is the unit the Indian salary slider sends. */
function toPayFilter({ salaryMinLpa, salaryMaxLpa, ...filters }) {
  if (!salaryMinLpa && !salaryMaxLpa) return filters;
  return {
    payCurrency: 'INR',
    payMinimum: salaryMinLpa ? salaryMinLpa * RUPEES_PER_LAKH : null,
    payMaximum: salaryMaxLpa ? salaryMaxLpa * RUPEES_PER_LAKH : null,
  };
}

/**
 * The feed's filter. All values are already checked (seeker-jobs-query-helpers.js);
 * a filter that is empty or missing is not applied.
 */
export function buildJobsQuery(filters = {}) {
  const days = DAYS_BY_DATE_FILTER[filters.dateFilter];
  const clauses = [
    { Status: 'active' },
    NOT_ADMIN_HIDDEN,
    filters.company && { Company: { $regex: escapeRegex(filters.company), $options: 'i' } },
    placeClause(filters),
    hasValues(filters.workModes) && { workMode: oneOf(filters.workModes) },
    whoCanApplyClause(filters),
    hasValues(filters.visaSponsorship) && { visaSponsorship: oneOf(filters.visaSponsorship) },
    hasValues(filters.entryLevels)
      && { entryLevelRank: oneOf(filters.entryLevels.map((answer) => ENTRY_LEVEL_RANKS[answer])) },
    hasValues(filters.opportunityTypes) && { opportunityType: oneOf(filters.opportunityTypes) },
    filters.roleCategory && { 'autoTags.roleCategory': filters.roleCategory },
    experienceBandClause(filters.experienceBands)
      ?? (filters.isEntryLevelOnly && { $or: [{ isEntryLevel: true }, { 'autoTags.experienceBand': 'Fresher (0-1y)' }] }),
    hasValues(filters.techStack) && { 'autoTags.techStack': { $in: filters.techStack } },
    ...payClauses(toPayFilter(filters)),
    days && { listedAt: { $gte: new Date(Date.now() - days * MILLISECONDS_PER_DAY) } },
    searchClause(filters.searchText),
  ].filter(Boolean);
  return { $and: clauses };
}
