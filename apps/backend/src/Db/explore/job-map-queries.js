// FILE: src/Db/explore/job-map-queries.js
// The jobs map: countries, then the cities of one, then the companies in one city.
//
// Counted on `places`, which the feed's country and city filters use too, so a number on
// the map is the number of jobs the feed shows. A job in two cities counts once in each,
// and once in their country. Jobs that name no place are not on the map.

import { col } from '../connection.js';
import { CITY_INDEX, COUNTRY_INDEX, readWithIndex } from '../jobs/job-index-choice.js';
import { NOT_ADMIN_HIDDEN } from '../jobs/jobs-query-builder.js';

const OPEN_JOBS = { Status: 'active', ...NOT_ADMIN_HIDDEN };
const MAXIMUM_COMPANIES = 200;

const COUNT_JOBS = {
  openJobs: { $sum: 1 },
  entryLevelJobs: { $sum: { $cond: [{ $eq: ['$entryLevel', 'yes'] }, 1, 0] } },
};
const MOST_JOBS_FIRST = { openJobs: -1, _id: 1 };

async function aggregateJobs(index, pipeline) {
  const jobs = await col('jobs');
  return readWithIndex(index, (options) => jobs.aggregate(pipeline, { ...options, allowDiskUse: true }).toArray());
}

/** [{ _id: 'IN', openJobs, entryLevelJobs }] */
export const countJobsByCountry = () => aggregateJobs(COUNTRY_INDEX, [
  { $match: { ...OPEN_JOBS, 'places.countryCode': { $ne: null } } },
  { $project: { entryLevel: 1, countryCode: { $setUnion: ['$places.countryCode'] } } }, // each country once per job
  { $unwind: '$countryCode' },
  { $match: { countryCode: { $ne: null } } },
  { $group: { _id: '$countryCode', ...COUNT_JOBS } },
  { $sort: MOST_JOBS_FIRST },
]);

/** [{ _id: { city, latitude, longitude }, openJobs, entryLevelJobs }]. A null city: only the country is known. */
export const countJobsByCity = (countryCode) => aggregateJobs(COUNTRY_INDEX, [
  { $match: { ...OPEN_JOBS, 'places.countryCode': countryCode } },
  { $project: { entryLevel: 1, place: { $setUnion: [{ $map: {
    input: { $filter: { input: '$places', as: 'place', cond: { $eq: ['$$place.countryCode', countryCode] } } },
    as: 'place',
    in: { city: '$$place.city', latitude: '$$place.latitude', longitude: '$$place.longitude' },
  } }] } } },
  { $unwind: '$place' },
  { $group: { _id: '$place', ...COUNT_JOBS } },
  { $sort: MOST_JOBS_FIRST },
]);

/** { companyCount, companies: [{ companyKey, companyName, openJobs, entryLevelJobs }] }, the largest 200. */
export async function countJobsByCompany(countryCode, cityNames) {
  const companies = await aggregateJobs(CITY_INDEX, [
    { $match: { ...OPEN_JOBS, places: { $elemMatch: { countryCode, city: { $in: cityNames } } }, companyKey: { $type: 'string' } } },
    { $group: { _id: '$companyKey', companyName: { $first: '$Company' }, ...COUNT_JOBS } },
    { $sort: MOST_JOBS_FIRST },
  ]);
  return {
    companyCount: companies.length,
    companies: companies.slice(0, MAXIMUM_COMPANIES).map(({ _id, ...counts }) => ({ companyKey: _id, ...counts })),
  };
}
