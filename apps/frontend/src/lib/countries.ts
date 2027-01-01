// FILE: src/lib/countries.ts
// Country names from two-letter codes, and the list for country pickers. Names
// come from the browser's own tables, so nothing here has to be translated.

const COUNTRY_CODES = (
  'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ '
  + 'DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP '
  + 'KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ '
  + 'OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ '
  + 'UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW'
).split(' ');

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** "IN" → "India". An unknown code is shown as it is. */
export function countryName(countryCode: string): string {
  if (!/^[A-Z]{2}$/.test(countryCode)) return countryCode;
  return regionNames.of(countryCode) ?? countryCode;
}

/** "India, Nepal and Sri Lanka" */
export function listCountryNames(countryCodes: string[]): string {
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(countryCodes.map(countryName));
}

export interface CountryOption { value: string; label: string }

/** Every country, by name. */
export const COUNTRY_OPTIONS: CountryOption[] = COUNTRY_CODES
  .map((countryCode) => ({ value: countryCode, label: countryName(countryCode) }))
  .sort((first, second) => first.label.localeCompare(second.label, 'en'));
