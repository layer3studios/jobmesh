// FILE: src/core/location/resolve-location.js
// Turns the location text of a posting into places: country, city, or neither.
//
// NEVER A GUESS. "Cambridge" alone is in England, Massachusetts and Ontario, so it
// has a city name and no country. A bare city only gets a country when one place
// of that name is clearly the big one (London, Hyderabad).

import { findCities, findRegions } from './city-index.js';
import {
  findCountryByName, findAreaCountries, isVagueArea, isCountryCode, toPlaceKey,
} from './country-names.js';

/** How many times larger a city must be than its namesakes abroad to be the one meant. */
const CLEARLY_LARGER = 2.5;
/** Well-known tech cities that share their name with a mid-sized city abroad. */
const WELL_KNOWN = new Set(['IN|Kochi']);
/** Countries whose states are written on their own in postings: "Victoria", "Ontario". */
const STATE_COUNTRIES = new Set(['US', 'CA', 'AU']);
/** "Chennai ITEC" is read as Chennai only when the first words name a city this big. */
const BIG_CITY_POPULATION = 500_000;

const PLACE_SEPARATOR = /[;•|\n]|\s\/\s|\/(?=\p{Lu})|\s(?:or|and|&)\s/u;
const WORLDWIDE = /\b(?:worldwide|world\s?wide|anywhere(?! in\b)|global(?:ly)?|any location|work from anywhere)\b/i;
const REMOTE = /\b(?:remote(?:ly)?|work from home|wfh|telecommute|home[\s-]?based|distributed)\b/i;
const NOISE = new RegExp([
  'fully remote', 'remote(?:ly)?', 'hybrid', 'on-?site', 'in-?office', 'work from (?:home|anywhere)', 'wfh', 'telecommute',
  'home[\\s-]?based', 'distributed', 'worldwide', 'anywhere(?: in)?', 'global(?:ly)?', 'flexible', 'headquarters', 'hq',
  'office', 'metropolitan', 'metro', 'area', 'greater', 'city of', 'campus', 'based in', 'only', 'multiple locations',
  '\\d+ locations?', 'various', 'within', 'in(?= [A-Z])',
].map((words) => `(?<![\\p{L}])(?:${words})(?![\\p{L}])`).join('|'), 'giu');

/** "US-CA-Santa Clara" and "IND-Pune" use dashes where others use commas. */
const splitCodePrefix = (text) => (/^[A-Z]{2,3}\s?-\s?\p{L}/u.test(text) ? text.replace(/\s?-\s?/g, ', ') : text);

/** One place's text as clean segments: "Remote (Berlin, Germany)" → ["Berlin", "Germany"]. */
function toSegments(placeText) {
  return splitCodePrefix(placeText.trim())
    .replace(/[()[\]]/g, ',').replace(/\s[-–—]\s/g, ',').replace(/:/g, ',')
    .split(',')
    .flatMap((segment) => (findCities(segment).length || findCountryByName(segment) ? [segment] : [segment.replace(NOISE, ' ')]))
    .map((segment) => segment.replace(/^[\s\-–—]+|[\s\-–—]+$/g, '').replace(/\s+/g, ' '))
    .filter(Boolean)
    .map(dropCampus);
}

const isKnownPlace = (segment) => findCities(segment).length > 0 || findRegions(segment).length > 0
  || findCountryByName(segment) !== null || findAreaCountries(segment) !== null;

/** "Hyderabad-Waverock" and "Chennai ITEC" → the city; anything else is returned as it was. */
function dropCampus(segment) {
  if (isKnownPlace(segment)) return segment;
  const words = segment.replace(/['’]s(?!\p{L})/gu, '').split(/[\s-]+/); // "Bengaluru's Whitefield"
  for (let wordCount = words.length - 1; wordCount > 0; wordCount -= 1) {
    const start = words.slice(0, wordCount).join(' ');
    if (findCities(start).some((city) => city.population >= BIG_CITY_POPULATION)) return start;
  }
  return segment;
}

const largest = (cities) => cities.reduce((best, city) => (city.population > best.population ? city : best));
const uniqueCountries = (entries) => [...new Set(entries.map((entry) => entry.countryCode))];

/** The one city a bare name clearly means, or null. */
function pickClearCity(segment) {
  const cities = findCities(segment);
  const best = largest(cities);
  if (WELL_KNOWN.has(`${best.countryCode}|${best.name}`)) return best;
  // "Victoria" is a city in several countries and a state in another.
  if (findRegions(segment).some(({ countryCode }) => countryCode !== best.countryCode && STATE_COUNTRIES.has(countryCode))) return null;
  const abroad = cities.filter((city) => city.countryCode !== best.countryCode);
  if (abroad.length === 0) return best;
  return best.population >= CLEARLY_LARGER * largest(abroad).population ? best : null;
}

const toPlace = (city) => ({
  countryCode: city.countryCode, city: city.name, latitude: city.latitude, longitude: city.longitude,
});

/** Country named by a two-letter code beside a city: "Berlin, DE", "Austin, TX", "Pune, IN". */
function readCode(code, otherSegments) {
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const namedCities = otherSegments.flatMap((segment) => findCities(segment));
  const asRegion = findRegions(code).filter((region) => namedCities.some(
    (city) => city.countryCode === region.countryCode && city.region === region.region));
  const isCountry = isCountryCode(code) && namedCities.some((city) => city.countryCode === code);
  if (asRegion.length === 1 && !isCountry) return asRegion[0].countryCode;
  if (isCountry && asRegion.length === 0) return code;
  if (asRegion.length > 0 || isCountry) return null; // "Richmond, CA" is both
  const regions = findRegions(code);
  if (regions.length === 0) return isCountryCode(code) ? code : null;
  return regions.length === 1 && !isCountryCode(code) ? regions[0].countryCode : null;
}

/** The regions named beside a city that really contain a city of that name. */
function matchRegion(cities, segments) {
  const regions = segments
    // "Richmond, CA" could be California or Canada, so the code settles nothing.
    .filter((segment) => !(isCountryCode(segment) && cities.some((city) => city.countryCode === segment)))
    .flatMap((segment) => findRegions(segment));
  return cities.filter((city) => regions.some(
    (region) => region.countryCode === city.countryCode && region.region === city.region));
}

/** "Berlin, Germany, Paris, France" → one list of segments per country named. */
function splitByCountry(segments) {
  const codes = new Set(segments.map(findCountryByName).filter(Boolean));
  if (codes.size < 2 || segments.some((segment) => findCountryByName(segment) && findRegions(segment).length > 0)) return [segments];
  const groups = [[]];
  segments.forEach((segment) => {
    groups.at(-1).push(segment);
    if (findCountryByName(segment)) groups.push([]);
  });
  return groups.filter((group) => group.length > 0);
}

function resolveSegments(segments) {
  const countrySegments = segments.filter((segment) => findCountryByName(segment)
    && !(findRegions(segment).length > 0 && segments.length > 1)); // "Atlanta, Georgia"
  let countryCode = countrySegments.length > 0 ? findCountryByName(countrySegments.at(-1)) : null;
  // Singapore, and Georgia on its own, are a country and something else at once.
  if (segments.length === 1 && countryCode && findRegions(segments[0]).length > 0
    && uniqueCountries(findRegions(segments[0])).some((code) => code !== countryCode)) countryCode = null;

  // "APAC" is an area here, not the town of Apac in Uganda.
  const remaining = segments.filter((segment) => !isVagueArea(segment)).filter((segment) => !countrySegments.includes(segment) || findCities(segment)
    .some((city) => city.countryCode === countryCode && toPlaceKey(city.name) === toPlaceKey(segment)));
  countryCode ??= remaining.map((segment) => readCode(segment, remaining.filter((other) => other !== segment)))
    .find(Boolean) ?? null;

  const places = [];
  const ambiguous = [];
  const addPlace = (city) => {
    if (!places.some((place) => place.city === city.name && place.countryCode === city.countryCode)) places.push(toPlace(city));
  };
  remaining.forEach((segment, position) => {
    const otherSegments = remaining.filter((_, other) => other !== position);
    let cities = findCities(segment);
    if (countryCode) cities = cities.filter((city) => city.countryCode === countryCode);
    if (cities.length === 0) return;
    // A region written after its own city ("Utrecht, Utrecht") is not a second city.
    if (position > 0 && places.length > 0 && findRegions(segment).some((region) => region.countryCode === places[0].countryCode)) return;
    const inRegion = matchRegion(cities, otherSegments);
    if (inRegion.length > 0 && uniqueCountries(inRegion).length === 1) addPlace(largest(inRegion));
    else if (countryCode) addPlace(largest(cities));
    else if (pickClearCity(segment)) addPlace(pickClearCity(segment));
    else ambiguous.push({ city: segment, countryCodes: uniqueCountries(cities) });
  });

  if (places.length === 0 && !countryCode) {
    const regionCountries = uniqueCountries(remaining.flatMap((segment) => (segment.length > 3 ? findRegions(segment) : [])));
    if (regionCountries.length === 1 && ambiguous.length === 0) [countryCode] = regionCountries;
  }
  if (places.length === 0 && countryCode) places.push({ countryCode, city: null, latitude: null, longitude: null });
  return { places, ambiguous, areas: segments.map(findAreaCountries).filter(Boolean), isVague: segments.some(isVagueArea) };
}

/**
 * Resolve one location string.
 *
 * @returns {{ places: Array<{countryCode, city, latitude, longitude}>,
 *   ambiguous: Array<{city, countryCodes}>, areaCountryCodes: string[],
 *   isRemote: boolean, isWorldwide: boolean, namesSomewhere: boolean }}
 */
export function resolveLocation(locationText) {
  const text = typeof locationText === 'string' ? locationText.trim() : '';
  const resolved = { places: [], ambiguous: [], areaCountryCodes: [], isRemote: REMOTE.test(text), isWorldwide: WORLDWIDE.test(text), namesSomewhere: false };
  if (!text || text.includes('://')) return resolved;
  for (const segments of text.split(PLACE_SEPARATOR).flatMap((placeText) => splitByCountry(toSegments(placeText)))) {
    const { places, ambiguous, areas, isVague } = resolveSegments(segments);
    for (const place of places) {
      if (!resolved.places.some((known) => known.countryCode === place.countryCode && known.city === place.city)) resolved.places.push(place);
    }
    resolved.ambiguous.push(...ambiguous);
    resolved.areaCountryCodes.push(...areas.flat());
    if (isVague) resolved.namesSomewhere = true;
  }
  // "Berlin, Munich, Germany • Germany" adds nothing about Germany as a whole.
  resolved.places = resolved.places.filter((place) => place.city
    || !resolved.places.some((other) => other.city && other.countryCode === place.countryCode));
  resolved.namesSomewhere ||= resolved.places.length + resolved.ambiguous.length + resolved.areaCountryCodes.length > 0;
  return resolved;
}
