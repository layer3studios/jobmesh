// FILE: src/Db/explore/salary-queries.js
// Stated yearly pay, by role, country and currency. Postings that state no pay are not
// counted and nothing is estimated.
//
// Open and closed postings of the last twelve months both count: a closed posting's pay
// was just as real. The same role posted for ten cities is one sample, not ten.

import { col } from '../connection.js';
import { NOT_ADMIN_HIDDEN } from '../jobs/jobs-query-builder.js';

/** What the tagger says when no role fits. A pay range for it would mean nothing. */
const UNKNOWN_ROLE = 'Other';
const MILLISECONDS_PER_YEAR = 365 * 86_400_000;

/** [{ roleCategory, countryCode, payCurrency, minimums, maximums, companyKeys }] with at least minimumSampleSize postings. */
export async function findStatedPay({ countryCode = null, entryLevel = null, minimumSampleSize }, now = new Date()) {
  const jobs = await col('jobs');
  return jobs.aggregate([
    { $match: {
      payYearlyMaximum: { $gt: 0 },
      payCurrency: { $type: 'string' },
      countryCode: countryCode ?? { $type: 'string' },
      'autoTags.roleCategory': { $type: 'string', $ne: UNKNOWN_ROLE },
      listedAt: { $gte: new Date(now.getTime() - MILLISECONDS_PER_YEAR) },
      ...(entryLevel && { entryLevel }),
      ...NOT_ADMIN_HIDDEN,
    } },
    { $group: { _id: {
      roleCategory: '$autoTags.roleCategory', countryCode: '$countryCode', payCurrency: '$payCurrency',
      companyKey: { $ifNull: ['$companyKey', '$Company'] }, title: { $toLower: '$JobTitle' },
      minimum: '$payYearlyMinimum', maximum: '$payYearlyMaximum',
    } } },
    { $group: {
      _id: { roleCategory: '$_id.roleCategory', countryCode: '$_id.countryCode', payCurrency: '$_id.payCurrency' },
      minimums: { $push: '$_id.minimum' }, maximums: { $push: '$_id.maximum' }, companyKeys: { $addToSet: '$_id.companyKey' },
    } },
    { $match: { [`minimums.${minimumSampleSize - 1}`]: { $exists: true } } },
    { $project: { _id: 0, roleCategory: '$_id.roleCategory', countryCode: '$_id.countryCode', payCurrency: '$_id.payCurrency', minimums: 1, maximums: 1, companyKeys: 1 } },
  ], { allowDiskUse: true }).toArray();
}
