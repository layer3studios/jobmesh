// FILE: src/services/explore/job-map-service.js
// The answers of the map API, with names and coordinates. Cached: the numbers only
// change when the daily scrape runs.

import { countJobsByCountry, countJobsByCity, countJobsByCompany } from '../../Db/explore/job-map-queries.js';
import { getCountryName } from '../../core/location/country-names.js';
import { findCityNames, getCountryCentre } from '../../core/location/city-index.js';
import { createBoundedCache } from '../shared/bounded-cache.js';

const CACHE_MILLISECONDS = 30 * 60_000;
/** The keys come from the address bar, so the cache must not grow with them. */
const MAXIMUM_CACHED_ANSWERS = 500;

const cache = createBoundedCache({ ttlMilliseconds: CACHE_MILLISECONDS, maxEntries: MAXIMUM_CACHED_ANSWERS });
export const clearJobMapCache = () => cache.clear();

async function getCached(key, load) {
  const cached = cache.get(key);
  if (cached) return cached;
  const value = await load();
  cache.set(key, value);
  return value;
}

const describeCountry = (countryCode) => ({ countryCode, name: getCountryName(countryCode), ...getCountryCentre(countryCode) });

export const getCountriesOnMap = () => getCached('countries', async () => ({
  countries: (await countJobsByCountry()).map(({ _id, ...counts }) => ({ ...describeCountry(_id), ...counts })),
}));

export const getCitiesOnMap = (countryCode) => getCached(countryCode, async () => {
  const rows = await countJobsByCity(countryCode);
  const withoutCity = rows.find((row) => !row._id.city);
  return {
    country: describeCountry(countryCode),
    cities: rows.filter((row) => row._id.city).map(({ _id, ...counts }) => ({ ..._id, ...counts })),
    // Jobs that name the country and no city there, such as "Remote, India".
    jobsWithoutCity: withoutCity?.openJobs ?? 0,
  };
});

export function getCompaniesOnMap(countryCode, city) {
  const cityNames = findCityNames(city);
  return getCached(`${countryCode}|${cityNames.join('|')}`, async () => ({
    country: describeCountry(countryCode), city: cityNames[0], ...await countJobsByCompany(countryCode, cityNames),
  }));
}
