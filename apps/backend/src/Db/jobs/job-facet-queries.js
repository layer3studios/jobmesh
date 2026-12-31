// FILE: src/Db/jobs/job-facet-queries.js
// The choices offered next to the feed's filters, with how many open jobs each has.
// Counted on the same stored fields the filters match, so a count is always the number
// of jobs its filter returns.

import { col } from '../connection.js';
import { getCountryName } from '../../core/location/country-names.js';
import { NEWEST_INDEX, readWithIndex } from './job-index-choice.js';
import { NOT_ADMIN_HIDDEN } from './jobs-query-builder.js';

const JOBS = 'jobs';
const CACHE_MILLISECONDS = 30 * 60_000;
const MAXIMUM_CHOICES = 30;
const OPEN_JOBS = { Status: 'active', ...NOT_ADMIN_HIDDEN };

let facetsCache = { value: null, at: 0 };

/** For tests, and for the end of a scrape. */
export function clearJobFacetsCache() {
  facetsCache = { value: null, at: 0 };
}

const countBy = (field) => [
  { $match: { [field]: { $ne: null } } },
  { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
];

/** A job in two cities counts once under each, and once per city however often it is named. */
const countPlaces = (groupId, uniqueParts) => [
  { $unwind: '$places' },
  { $match: Object.fromEntries(uniqueParts.map((part) => [`places.${part}`, { $ne: null }])) },
  { $group: { _id: { jobId: '$_id', ...groupId } } },
  { $group: { _id: Object.fromEntries(Object.keys(groupId).map((key) => [key, `$_id.${key}`])), count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
];

/** Filter choices for the jobs page. Heavily cached: minute-to-minute freshness does not matter. */
export async function getJobFacets() {
  if (facetsCache.value && Date.now() - facetsCache.at < CACHE_MILLISECONDS) return facetsCache.value;

  const jobs = await col(JOBS);
  const [counts] = await readWithIndex(NEWEST_INDEX, (options) => jobs.aggregate([
    { $match: OPEN_JOBS },
    { $project: {
      places: 1, workMode: 1, visaSponsorship: 1, entryLevel: 1, opportunityType: 1, applyScope: 1, techStack: '$autoTags.techStack',
    } },
    { $facet: {
      techStack: [{ $unwind: '$techStack' }, ...countBy('techStack'), { $limit: MAXIMUM_CHOICES }],
      cities: [...countPlaces({ city: '$places.city', countryCode: '$places.countryCode' }, ['city']), { $limit: MAXIMUM_CHOICES }],
      countries: countPlaces({ countryCode: '$places.countryCode' }, ['countryCode']),
      workModes: countBy('workMode'),
      applyScopes: countBy('applyScope'),
      visaSponsorship: countBy('visaSponsorship'),
      entryLevels: countBy('entryLevel'),
      opportunityTypes: countBy('opportunityType'),
    } },
  ], { ...options, allowDiskUse: true }).toArray());

  const toChoices = (rows) => rows.map(({ _id, count }) => ({ value: _id, count }));
  const value = {
    techStack: counts.techStack.map(({ _id, count }) => ({ tag: _id, count })),
    cities: counts.cities.map(({ _id, count }) => ({ ..._id, count })),
    countries: counts.countries.map(({ _id, count }) => ({ ..._id, name: getCountryName(_id.countryCode), count })),
    workModes: toChoices(counts.workModes),
    applyScopes: toChoices(counts.applyScopes),
    visaSponsorship: toChoices(counts.visaSponsorship),
    entryLevels: toChoices(counts.entryLevels),
    opportunityTypes: toChoices(counts.opportunityTypes),
  };
  facetsCache = { value, at: Date.now() };
  return value;
}
