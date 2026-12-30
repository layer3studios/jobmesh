// FILE: src/services/shared/country-code-helpers.js
// ISO country codes and their English names, from the runtime's own data.

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

/** Codes that name a group or a placeholder rather than a country. */
const NOT_COUNTRIES = new Set([
  'EU', 'EZ', 'QO', 'UN', 'XA', 'XB', 'ZZ', 'UK', 'AN', 'CS', 'DD', 'FX', 'SU', 'TP', 'YU',
]);

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** Every code the runtime can name, in alphabetical order. */
export const ALL_COUNTRY_CODES = Object.freeze(
  LETTERS.flatMap((first) => LETTERS.map((second) => first + second))
    .filter((code) => !NOT_COUNTRIES.has(code) && regionNames.of(code)),
);

const COUNTRY_CODE_SET = new Set(ALL_COUNTRY_CODES);

export const isCountryCode = (value) => COUNTRY_CODE_SET.has(value);

/** "IN" to "India"; an unknown code comes back unchanged. */
export const getCountryName = (countryCode) => (
  isCountryCode(countryCode) ? regionNames.of(countryCode) : countryCode);
