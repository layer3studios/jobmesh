// FILE: src/core/target-countries.js
// THE one place that decides which countries JobMesh scrapes.
//
// Every source reads a company's whole board and keeps the jobs that pass
// isTargetLocation. Adding a country on the live server is one change:
//
//   TARGET_COUNTRIES=IN,US,GB      (ISO codes, comma separated; default IN)
//
// Any ISO country works, because places are recognised from the bundled city list
// (core/location), not from a list kept here. SUPPORTED_COUNTRIES is the set that
// has been checked and is planned for JobMesh.
//
// Two kinds of job are kept whichever countries are on: one that can be done from
// anywhere, and one that says "Remote" without naming any place. A remote job tied
// to a country that is off ("Remote, Brazil") is not.

import { resolveLocation } from './location/resolve-location.js';
import { getCountryName, isCountryCode } from './location/country-names.js';

export const SUPPORTED_COUNTRIES = Object.freeze(['IN', 'US', 'GB', 'CA', 'IE', 'DE', 'NL', 'SG', 'AU', 'AE']);

const DEFAULT_COUNTRIES = 'IN';

/** "in, UK,xx" → ["IN", "GB"]. Unknown codes are dropped, and the boot log names what is left. */
export function parseCountryCodes(codeList) {
  const codes = String(codeList ?? '').split(',')
    .map((code) => code.trim().toUpperCase())
    .map((code) => (code === 'UK' ? 'GB' : code)) // the code everyone types
    .filter(isCountryCode);
  return [...new Set(codes)];
}

/** ISO codes that are live. */
export const ENABLED_COUNTRIES = Object.freeze(parseCountryCodes(process.env.TARGET_COUNTRIES || DEFAULT_COUNTRIES));

/** The enabled country a location names first, or null when it names none of them. */
export function countryOf(location, enabled = ENABLED_COUNTRIES) {
  return resolveLocation(location).places.find((place) => enabled.includes(place.countryCode))?.countryCode ?? null;
}

/** True when a resolved location is in an enabled country, or can be worked from anywhere. */
export function isTargetPlace(resolved, enabled = ENABLED_COUNTRIES) {
  if (resolved.places.some((place) => enabled.includes(place.countryCode))) return true;
  // "Cambridge" may be the English one: keep the job, and store its country as unknown.
  if (resolved.ambiguous.some(({ countryCodes }) => countryCodes.some((code) => enabled.includes(code)))) return true;
  if (resolved.areaCountryCodes.some((code) => enabled.includes(code))) return true;
  return !resolved.namesSomewhere && (resolved.isRemote || resolved.isWorldwide);
}

export const isTargetLocation = (location, enabled = ENABLED_COUNTRIES) => isTargetPlace(resolveLocation(location), enabled);

/** True when any of a job's locations is one we want. */
export const hasTargetLocation = (locations, enabled = ENABLED_COUNTRIES) =>
  locations.some((location) => isTargetLocation(location, enabled));

/** Human-readable summary for the boot log. */
export function describeEnabledCountries(enabled = ENABLED_COUNTRIES) {
  if (enabled.length === 0) return 'NONE (TARGET_COUNTRIES has no known country code)';
  return enabled.map((code) => `${code} ${getCountryName(code)}`).join(', ');
}
