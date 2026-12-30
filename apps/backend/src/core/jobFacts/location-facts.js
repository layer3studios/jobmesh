// FILE: src/core/jobFacts/location-facts.js
// Country and city, from the location fields only. The description names too many
// other places (head office, customers) to be used.

import { resolveLocation } from '../location/resolve-location.js';
import { ENABLED_COUNTRIES } from '../target-countries.js';
import { toQuote } from './posting-text.js';

const MAXIMUM_PLACES = 30;

/** The job's location strings, main one first. */
export function getLocationTexts(job) {
  const all = Array.isArray(job.AllLocations) ? job.AllLocations : [];
  return [...new Set([job.Location, ...all].filter((text) => typeof text === 'string' && text.trim() && text !== 'N/A'))];
}

/**
 * places holds every country/city pair, with the city's coordinates for the map. countryCode and city are the main one: the
 * first in a country JobMesh covers, so "San Francisco; Pune" on an India board is Pune.
 * "Cambridge" alone could be in two countries, so its country stays null.
 */
export function readLocationFacts(job) {
  const places = [];
  const quotes = [];
  const addPlace = ({ countryCode, city, latitude = null, longitude = null }, text) => {
    if (places.length >= MAXIMUM_PLACES) return;
    if (places.some((place) => place.countryCode === countryCode && place.city === city)) return;
    // The resolver knew which Springfield it is, and the name alone no longer does.
    places.push({ countryCode, city, ...(city && latitude !== null && { latitude, longitude }) });
    quotes.push(toQuote(text));
  };
  for (const text of getLocationTexts(job)) {
    const { places: knownPlaces, ambiguous } = resolveLocation(text);
    knownPlaces.forEach((place) => addPlace(place, text));
    ambiguous.forEach(({ city }) => addPlace({ countryCode: null, city }, text));
  }
  if (places.length === 0) return { places, countryCode: null, city: null, locationQuote: null };

  const isCovered = ({ countryCode }) => ENABLED_COUNTRIES.includes(countryCode);
  const main = [isCovered, ({ countryCode }) => countryCode !== null, () => true]
    .map((isWanted) => places.findIndex(isWanted)).find((index) => index >= 0);
  return { places, countryCode: places[main].countryCode, city: places[main].city, locationQuote: quotes[main] };
}
