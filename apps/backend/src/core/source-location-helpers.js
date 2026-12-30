// FILE: src/core/source-location-helpers.js
// Joining a source's place text and its separate country field into one string, so
// everything after the scrape can read places the same way for every source.

import { resolveLocation } from './location/resolve-location.js';
import { getCountryName } from './location/country-names.js';

/** "Munich" + "DE" → "Munich, Germany". Text that already names its country is kept as it is. */
export function addCountryName(text, country) {
  const countryName = getCountryName(country) ?? country ?? null;
  const place = String(text ?? '').trim();
  if (!place) return countryName;
  if (!countryName) return place;
  const { places } = resolveLocation(place);
  const [{ countryCode } = {}] = resolveLocation(countryName).places;
  // Say it anyway when the text alone would be read as another country, or as none.
  return places.some((known) => known.countryCode === countryCode) ? place : `${place}, ${countryName}`;
}

/** The distinct places of one job, in the order the source lists them. */
export function getCompanyLocations(entries) {
  return [...new Set(entries.map(({ text, country }) => addCountryName(text, country)).filter(Boolean))];
}
