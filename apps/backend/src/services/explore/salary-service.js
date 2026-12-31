// FILE: src/services/explore/salary-service.js
// Pay ranges by role and country, from postings that state their pay.

import { findStatedPay } from '../../Db/explore/salary-queries.js';
import { getCountryName } from '../../core/location/country-names.js';
import { createBoundedCache } from '../shared/bounded-cache.js';

/** Fewer postings than this say more about one company than about the role. */
export const MINIMUM_SAMPLE_SIZE = 5;
const CACHE_MILLISECONDS = 60 * 60_000;
const MAXIMUM_CACHED_ANSWERS = 300;

const cache = createBoundedCache({ ttlMilliseconds: CACHE_MILLISECONDS, maxEntries: MAXIMUM_CACHED_ANSWERS });
export const clearSalaryCache = () => cache.clear();

/** The value a share of the numbers lies below: 0.5 is the median. */
export function calculatePercentile(numbers, share) {
  const sorted = [...numbers].sort((first, second) => first - second);
  const position = (sorted.length - 1) * share;
  const lower = sorted[Math.floor(position)];
  return Math.round(lower + (sorted[Math.ceil(position)] - lower) * (position % 1));
}

function toSalaryRange({ roleCategory, countryCode, payCurrency, minimums, maximums, companyKeys }) {
  const middles = minimums.map((minimum, position) => (minimum + maximums[position]) / 2);
  return {
    roleCategory,
    countryCode,
    countryName: getCountryName(countryCode),
    currency: payCurrency,
    typicalMinimum: calculatePercentile(minimums, 0.5),
    typicalMaximum: calculatePercentile(maximums, 0.5),
    median: calculatePercentile(middles, 0.5),
    lowerQuarter: calculatePercentile(middles, 0.25),
    upperQuarter: calculatePercentile(middles, 0.75),
    sampleSize: minimums.length,
    companyCount: companyKeys.length,
  };
}

/** The largest samples first. `role` is one of the feed's roleCategory values. */
export async function getSalaryRanges({ countryCode = null, entryLevel = null, role = null } = {}) {
  const key = `${countryCode}|${entryLevel}`;
  let ranges = cache.get(key);
  if (!ranges) {
    ranges = (await findStatedPay({ countryCode, entryLevel, minimumSampleSize: MINIMUM_SAMPLE_SIZE })).map(toSalaryRange)
      .sort((first, second) => second.sampleSize - first.sampleSize || first.roleCategory.localeCompare(second.roleCategory));
    cache.set(key, ranges);
  }
  return role ? ranges.filter((range) => range.roleCategory.toLowerCase() === role.toLowerCase()) : ranges;
}
