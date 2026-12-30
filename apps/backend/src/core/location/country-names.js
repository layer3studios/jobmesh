// FILE: src/core/location/country-names.js
// Every way a posting names a country, or a wider area, as a whole phrase.
//
// The English names come from the ISO list built into Node, so a country that is
// not scraped is still recognised as "somewhere else" instead of being ignored.

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

/** Lower case, no accents, no full stops: "U.K." and "uk" are the same key. */
export function toPlaceKey(text) {
  return String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[.’']/g, '').replace(/\s+/g, ' ').trim();
}

/** Names employers use that differ from the ISO English name. */
const OTHER_NAMES = {
  IN: ['bharat', 'ind', 'pan india'],
  US: ['usa', 'us', 'united states of america', 'america', 'the united states'],
  GB: ['uk', 'gbr', 'great britain', 'england', 'scotland', 'wales', 'northern ireland', 'britain'],
  IE: ['republic of ireland', 'eire', 'irl'],
  DE: ['deutschland', 'deu', 'ger'],
  NL: ['holland', 'the netherlands', 'nederland', 'nld'],
  AE: ['uae', 'emirates'],
  AU: ['aus'], CA: ['can'], SG: ['sgp'], NZ: ['nzl'], ZA: ['rsa'],
  CZ: ['czech republic'], TR: ['turkey'], KR: ['korea', 'republic of korea'], RU: ['russian federation'],
  VN: ['viet nam'], HK: ['hong kong'], TW: ['taiwan'], MO: ['macau'], CN: ['prc', 'mainland china'],
  BR: ['brasil'], ES: ['espana'], IT: ['italia'], AT: ['osterreich'], CH: ['schweiz'], BE: ['belgie', 'belgique'],
};

const EUROPEAN_UNION = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT',
  'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];
const EUROPE = [...EUROPEAN_UNION, 'GB', 'NO', 'CH', 'IS', 'LI'];

/** Areas whose members are not in dispute. EMEA, APAC and LATAM are left out on purpose. */
const AREAS = new Map(Object.entries({
  eu: EUROPEAN_UNION, 'european union': EUROPEAN_UNION, eea: [...EUROPEAN_UNION, 'NO', 'IS', 'LI'],
  europe: EUROPE, 'north america': ['US', 'CA', 'MX'], uki: ['GB', 'IE'], dach: ['DE', 'AT', 'CH'],
  benelux: ['BE', 'NL', 'LU'], anz: ['AU', 'NZ'],
}));

const VAGUE_AREAS = new Set(['emea', 'apac', 'latam', 'asia', 'asia pacific', 'americas', 'amer', 'africa',
  'middle east', 'south america', 'latin america', 'mena', 'nordics', 'southeast asia']);

const CODE_BY_NAME = new Map();
for (let first = 65; first <= 90; first += 1) {
  for (let second = 65; second <= 90; second += 1) {
    const code = String.fromCharCode(first, second);
    const name = regionNames.of(code);
    // Old and grouping codes ("UK", "EU", "XA") resolve to names too; keep real countries.
    if (!name || name === code || /^(EU|EZ|UN|QO|ZZ|UK|X[A-Z])$/.test(code)) continue;
    const canonicalCode = new Intl.Locale(`und-${code}`).region;
    if (canonicalCode === code && !CODE_BY_NAME.has(toPlaceKey(name))) CODE_BY_NAME.set(toPlaceKey(name), code);
  }
}
CODE_BY_NAME.set('kosovo', 'XK');
const COUNTRY_CODES = new Set(CODE_BY_NAME.values());
for (const [code, names] of Object.entries(OTHER_NAMES)) names.forEach((name) => CODE_BY_NAME.set(name, code));

export const isCountryCode = (code) => COUNTRY_CODES.has(code);

/** English name for an ISO code, or null for an unknown code. */
export function getCountryName(countryCode) {
  const code = String(countryCode ?? '').toUpperCase();
  return isCountryCode(code) ? regionNames.of(code) ?? null : null;
}

/** The country a whole phrase names ("Germany", "the UK"), or null. */
export function findCountryByName(phrase) {
  const key = toPlaceKey(phrase);
  return CODE_BY_NAME.get(key) ?? CODE_BY_NAME.get(key.replace(/^the /, '')) ?? null;
}

/** The countries in a wider area ("Europe"), or null when it is not one we can list. */
export const findAreaCountries = (phrase) => AREAS.get(toPlaceKey(phrase).replace(/^the /, '')) ?? null;

export const isVagueArea = (phrase) => VAGUE_AREAS.has(toPlaceKey(phrase));

/** Every known country phrase, longest first, for finding countries inside a sentence. */
export const COUNTRY_PHRASES = Object.freeze([...CODE_BY_NAME.keys()].sort((one, two) => two.length - one.length));
