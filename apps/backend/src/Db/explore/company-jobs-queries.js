// FILE: src/Db/explore/company-jobs-queries.js
// One company's jobs, counted for its page. Served by the { Status, companyKey } index.

import { col } from '../connection.js';
import { NOT_ADMIN_HIDDEN } from '../jobs/jobs-query-builder.js';

const LATEST_JOBS = 5;
const MAXIMUM_PLACES = 10;
/** `$in` and not "any status", so the index on Status and companyKey can be used. */
const ANY_STATUS = { $in: ['active', 'expired'] };

const countBy = (field) => [
  { $match: { [field]: { $ne: null } } },
  { $group: { _id: `$${field}`, openJobs: { $sum: 1 } } },
  { $sort: { openJobs: -1, _id: 1 } },
];
const countPlaces = (part) => [
  { $project: { value: { $setUnion: [`$places.${part}`] } } },
  { $unwind: '$value' }, ...countBy('value'), { $limit: MAXIMUM_PLACES },
];

/** { counts, countries, cities, opportunityTypes, latestJobs } of the open jobs. */
export async function summarizeOpenJobs(companyKey) {
  const jobs = await col('jobs');
  const [summary] = await jobs.aggregate([
    { $match: { Status: 'active', companyKey, ...NOT_ADMIN_HIDDEN } },
    { $project: { JobTitle: 1, listedAt: 1, entryLevel: 1, opportunityType: 1, places: 1, countryCode: 1, city: 1, workMode: 1 } },
    { $facet: {
      counts: [{ $group: { _id: null, openJobs: { $sum: 1 }, entryLevelJobs: { $sum: { $cond: [{ $eq: ['$entryLevel', 'yes'] }, 1, 0] } } } }, { $project: { _id: 0 } }],
      countries: countPlaces('countryCode'),
      cities: countPlaces('city'),
      opportunityTypes: countBy('opportunityType'),
      latestJobs: [{ $sort: { listedAt: -1, _id: -1 } }, { $limit: LATEST_JOBS }, { $project: { places: 0 } }],
    } },
  ]).toArray();
  return { ...summary, counts: summary.counts[0] ?? { openJobs: 0, entryLevelJobs: 0 } };
}

/** One job per source, to recognise the company's boards by, and since when we have watched it. */
export async function findCompanySources(companyKey) {
  const jobs = await col('jobs');
  return jobs.aggregate([
    { $match: { Status: ANY_STATUS, companyKey, ...NOT_ADMIN_HIDDEN } },
    { $group: {
      _id: '$sourceSite', companyName: { $first: '$Company' }, JobID: { $first: '$JobID' },
      ApplicationURL: { $first: '$ApplicationURL' }, watchedSince: { $min: '$scrapedAt' },
    } },
    { $project: { _id: 0, sourceSite: '$_id', companyName: 1, JobID: 1, ApplicationURL: 1, watchedSince: 1 } },
  ]).toArray();
}

/** Jobs listed since a date, open or closed by now: [{ _id: weeks ago, newJobs }]. */
export async function countNewJobsByWeek(companyKey, since, now) {
  const jobs = await col('jobs');
  return jobs.aggregate([
    { $match: { Status: ANY_STATUS, companyKey, listedAt: { $gt: since, $lte: now }, ...NOT_ADMIN_HIDDEN } },
    { $group: { _id: { $floor: { $divide: [{ $subtract: [now, '$listedAt'] }, 7 * 86_400_000] } }, newJobs: { $sum: 1 } } },
  ]).toArray();
}
