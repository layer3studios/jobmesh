// FILE: src/lib/countries.ts
// Country names from two-letter codes, and the list for country pickers.
import { COUNTRY_NAMES } from './country-names';

/** "IN" → "India". An unknown code is shown as it is. */
export const countryName = (countryCode: string): string => COUNTRY_NAMES.get(countryCode) ?? countryCode;

/** "India, Nepal and Sri Lanka" */
export function listCountryNames(countryCodes: string[]): string {
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(countryCodes.map(countryName));
}

export interface CountryOption { value: string; label: string }

/** Every country, by name. */
export const COUNTRY_OPTIONS: CountryOption[] = [...COUNTRY_NAMES].map(([value, label]) => ({ value, label }));
