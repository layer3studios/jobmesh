// FILE: src/core/location/city-index.js
// Looks up cities and regions in the bundled GeoNames list (see src/data/README.md).
// Read once, on first use: about 32,000 rows.

import { readFileSync } from 'node:fs';
import { CITY_ALIASES } from './india-city-spellings.js';
import { toPlaceKey } from './country-names.js';

const DATA_FILE = new URL('../../data/cities.tsv', import.meta.url);

/** Other spellings: [spelling, city name in the list, country]. */
const OTHER_SPELLINGS = [
  ['new york', 'New York City', 'US'], ['nyc', 'New York City', 'US'], ['manhattan', 'New York City', 'US'],
  ['sf', 'San Francisco', 'US'], ['san francisco bay area', 'San Francisco', 'US'], ['bay area', 'San Francisco', 'US'],
  ['washington dc', 'Washington', 'US'], ['washington d c', 'Washington', 'US'], ['saint louis', 'St. Louis', 'US'],
  ['greater boston', 'Boston', 'US'], ['montreal', 'Montréal', 'CA'], ['quebec city', 'Québec', 'CA'],
  ['munchen', 'Munich', 'DE'], ['muenchen', 'Munich', 'DE'], ['koln', 'Cologne', 'DE'], ['koeln', 'Cologne', 'DE'],
  ['nurnberg', 'Nuremberg', 'DE'], ['nuernberg', 'Nuremberg', 'DE'], ['hannover', 'Hanover', 'DE'],
  ['frankfurt', 'Frankfurt am Main', 'DE'], ['frankfurt/main', 'Frankfurt am Main', 'DE'],
  ['dusseldorf', 'Düsseldorf', 'DE'], ['duesseldorf', 'Düsseldorf', 'DE'],
  ['den haag', 'The Hague', 'NL'], ['hague', 'The Hague', 'NL'], ['newcastle upon tyne', 'Newcastle upon Tyne', 'GB'],
];

/** Shorter names shown to visitors. */
const DISPLAY_NAMES = new Map([['US|New York City', 'New York'], ['DE|Frankfurt am Main', 'Frankfurt']]);

const PROVINCE_CODES = {
  CA: { ON: 'Ontario', BC: 'British Columbia', QC: 'Quebec', AB: 'Alberta', MB: 'Manitoba', SK: 'Saskatchewan',
    NS: 'Nova Scotia', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', PE: 'Prince Edward Island' },
  AU: { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia',
    SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory' },
};

let index = null;

function addTo(map, key, value) {
  const existing = map.get(key);
  if (!existing) map.set(key, [value]);
  else if (!existing.includes(value)) existing.push(value);
}

function buildIndex() {
  const cities = new Map(); // key → cities with that name, anywhere
  const regions = new Map(); // key → "US|Texas" entries
  const stateCodes = new Map(); // "TX" → ["US|Texas"]
  const countrySums = new Map(); // "US" → coordinates summed by population
  for (const line of readFileSync(DATA_FILE, 'utf8').split('\n')) {
    if (!line) continue;
    const [listedName, asciiName, countryCode, regionCode, region, latitude, longitude, population] = line.split('\t');
    const city = {
      name: DISPLAY_NAMES.get(`${countryCode}|${listedName}`) ?? listedName, listedName, countryCode, region,
      latitude: Number(latitude), longitude: Number(longitude), population: Number(population),
    };
    addTo(cities, toPlaceKey(listedName), city);
    const sums = countrySums.get(countryCode) ?? { latitude: 0, longitude: 0, population: 0 };
    sums.latitude += city.latitude * city.population;
    sums.longitude += city.longitude * city.population;
    sums.population += city.population;
    countrySums.set(countryCode, sums);
    if (asciiName) addTo(cities, toPlaceKey(asciiName), city);
    if (region) addTo(regions, toPlaceKey(region), `${countryCode}|${region}`);
    if (countryCode === 'US' && region) addTo(stateCodes, regionCode, `US|${region}`);
  }
  for (const [countryCode, provinces] of Object.entries(PROVINCE_CODES)) {
    for (const [code, region] of Object.entries(provinces)) {
      addTo(stateCodes, code, `${countryCode}|${region}`);
      addTo(regions, toPlaceKey(region), `${countryCode}|${region}`);
    }
  }
  const findListed = (name, countryCode) => cities.get(toPlaceKey(name))?.find((city) => city.countryCode === countryCode);
  for (const [spelling, name, countryCode] of OTHER_SPELLINGS) {
    const city = findListed(name, countryCode);
    if (city) addTo(cities, spelling, city);
  }
  // India's spellings and campuses already have an owner. It also decides the shown name.
  for (const [canonicalName, spellings] of Object.entries(CITY_ALIASES)) {
    const city = spellings.map((spelling) => findListed(spelling, 'IN')).find(Boolean);
    if (!city) continue;
    city.name = canonicalName;
    for (const spelling of spellings) {
      const key = toPlaceKey(spelling);
      cities.set(key, [city, ...(cities.get(key) ?? []).filter((other) => other.countryCode !== 'IN')]);
    }
  }
  return { cities, regions, stateCodes, countrySums };
}

const getIndex = () => { index ??= buildIndex(); return index; };

/** Where a country's people live on average: a good place for its marker. Nulls when it has no listed city. */
export function getCountryCentre(countryCode) {
  const sums = getIndex().countrySums.get(countryCode);
  if (!sums?.population) return { latitude: null, longitude: null };
  const toCoordinate = (sum) => Number((sum / sums.population).toFixed(4));
  return { latitude: toCoordinate(sums.latitude), longitude: toCoordinate(sums.longitude) };
}

/** Every city with this name, in any country. */
export const findCities = (name) => getIndex().cities.get(toPlaceKey(name)) ?? [];

const toRegions = (entries = []) => entries.map((entry) => {
  const [countryCode, region] = entry.split('|');
  return { countryCode, region };
});

/** The names a city is stored under: "Bangalore" → ["Bengaluru"]. An unknown name is kept as it is. */
export function findCityNames(name) {
  const cityNames = new Set(findCities(name).map((city) => city.name));
  return cityNames.size > 0 ? [...cityNames] : [name];
}

/** Regions a phrase can mean: a name in any case, or a code in capitals ("TX", "NSW"). */
export function findRegions(phrase) {
  const { regions, stateCodes } = getIndex();
  return toRegions([...(regions.get(toPlaceKey(phrase)) ?? []), ...(stateCodes.get(String(phrase).trim()) ?? [])]);
}
