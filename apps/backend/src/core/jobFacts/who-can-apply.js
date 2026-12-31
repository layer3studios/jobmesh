// FILE: src/core/jobFacts/who-can-apply.js
// Who may apply: people in certain countries, anyone worldwide, or unknown.
//
// An office job in Pune is unknown, not "India only": the posting may welcome people
// who would move there. Only a remote job tied to a place, or a sentence that states
// the rule, gives an answer. A stated rule beats a general "we hire globally".

import { resolveLocation } from '../location/resolve-location.js';
import { findCountryByName, findAreaCountries, COUNTRY_PHRASES } from '../location/country-names.js';
import { getLocationTexts } from './location-facts.js';
import { findSentence, toQuote } from './posting-text.js';

/** Country names that are also ordinary words or people's names. */
const AMBIGUOUS_NAMES = new Set(['georgia', 'jordan', 'chad', 'jersey', 'guinea', 'turkey', 'mali', 'niger', 'can', 'ger', 'ind', 'us', 'america']);
const longNames = COUNTRY_PHRASES.filter((name) => name.length > 3 && !AMBIGUOUS_NAMES.has(name))
  .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const COUNTRY_NAMES = new RegExp(`(?<![\\p{L}])(?:${longNames.join('|')}|european union|europe|north america)(?![\\p{L}])`, 'giu');
/** Capitals only, or "contact us" would be the United States. */
const COUNTRY_CODES = /(?<![\p{L}])(?:U\.?S\.?A?\.?|U\.?K\.?|UAE|EU|EEA)(?![\p{L}])/gu;

const RULE = new RegExp([
  "\\b(?:must|need to|should|required to|have to) (?:currently |already |also )?(?:be|reside|live)\\b[^.;]{0,40}?\\b(?:based|located|resid(?:e|ing|ent)|living|live|in)\\b",
  '\\b(?:legally |currently )?(?:authori[sz]ed|eligible|permitted|entitled|able) to (?:legally )?work\\b[^.;]{0,30}?\\b(?:in|within|for)\\b',
  '\\b(?:right|authori[sz]ation|eligibility|permission|permit) to work\\b[^.;]{0,30}?\\b(?:in|within)\\b',
  '\\bwork (?:authori[sz]ation|permit|rights)\\b[^.;]{0,30}?\\b(?:in|within|for)\\b',
  '\\b(?:only|exclusively)\\b[^.;]{0,50}?\\b(?:candidates|applicants|applications|residents|people)\\b[^.;]{0,40}?\\b(?:in|from|within|of)\\b',
  '\\b(?:open|available|restricted|limited)(?: only)? to (?:candidates|applicants|people|residents|those)\\b[^.;]{0,40}?\\b(?:in|from|within|of)\\b',
  '\\b(?:candidates|applicants) (?:must|should|need to) be\\b[^.;]{0,30}?\\b(?:in|from|within)\\b',
  '\\bremote (?:within|from|in|across|anywhere in)\\b',
].join('|'), 'i');
const CITIZENS = /\b(U\.?S\.?|United States|UK|Canadian|Australian|Indian|Singaporean?|German|Irish|Dutch) (?:citizens?(?:hip)?|persons?|nationals?)\b[^.;]{0,30}\b(?:only|required|must)\b|\bmust be (?:an? )?(U\.?S\.?|Canadian|Australian|Indian|Singaporean?|German|Irish|Dutch|UK) (?:citizen|person|national)/i;
const NATIONALITIES = { canadian: 'CA', australian: 'AU', indian: 'IN', singapore: 'SG', singaporean: 'SG', german: 'DE', irish: 'IE', dutch: 'NL' };

const ANYWHERE = '(?:anywhere(?: in the world)?|all over the world|around the world|across the (?:world|globe)|any country|worldwide|globally(?! \\w+ing\\b))';
/** The sentence must be about hiring or about where YOU work, not about the product. */
const WORLDWIDE = new RegExp([
  `\\b(?:candidates|applicants|applications|talent)\\b[^.;]{0,30}\\b(?:from|in) ${ANYWHERE}\\b`,
  `\\bwe (?:\\w+ )?(?:hire|recruit)\\w*\\b[^.;]{0,25}\\b${ANYWHERE}\\b`,
  `\\b(?:you|role|position|job)\\b[^.;]{0,30}\\b(?:work|based|located|live|remote(?:ly)?|performed|done)\\b[^.;]{0,15}\\b${ANYWHERE}\\b`,
  '^\\W*(?:location:? )?(?:fully )?remote[ ,(-]+(?:worldwide|global|anywhere)\\b',
  '^\\W*work from anywhere(?: in the world)?\\W*$',
].join('|'), 'i');
/** "Work from anywhere for four weeks a year" is a perk, and "customers worldwide" is not a rule. */
const NOT_WORLDWIDE = /\b(?:up to|for|per|\d+|two|three|four|six|eight) (?:\w+ )?(?:days|weeks|months)\b|\b(?:customers|clients|users|offices|teams|colleagues|employees|companies|businesses|partners) (?:\w+ ){0,3}(?:worldwide|globally|around the world|across the (?:world|globe)|all over the world)\b|\banywhere (?:in|within) (?!the world)/i;

/** "Engineer (100% Remote, Worldwide)", but not "Head of Remote Worldwide Sales". */
const WORLDWIDE_TITLE = /\bremote\b\s*[,(:/–-]+\s*(?:worldwide|anywhere|global)\b|\b(?:worldwide|global|anywhere)\s*[,(:/–-]+\s*(?:\w+ )?remote\b/i;

const unknown = { applyScope: 'unknown', applyCountryCodes: [], applyQuote: null };
const inCountries = (countryCodes, applyQuote) => ({ applyScope: 'countries', applyCountryCodes: [...new Set(countryCodes)], applyQuote });

function readCountries(text) {
  const phrases = [...(text.match(COUNTRY_NAMES) ?? []), ...(text.match(COUNTRY_CODES) ?? [])];
  return phrases.flatMap((phrase) => findAreaCountries(phrase) ?? findCountryByName(phrase) ?? []);
}

/** "Must be based in Bengaluru" names the country through its city. */
function readCityCountries(textAfterRule) {
  const [, placeText] = /^\s*(?:the )?((?:\p{Lu}[\p{L}.'-]+[ ,]*){1,4})/u.exec(textAfterRule) ?? [];
  return placeText ? resolveLocation(placeText.trim()).places.map((place) => place.countryCode) : [];
}

function readStatedRule(sentences) {
  for (const sentence of sentences) {
    if (sentence.includes('?')) continue;
    const citizens = CITIZENS.exec(sentence);
    if (citizens) {
      const nationality = (citizens[1] ?? citizens[2]).toLowerCase().replace(/\./g, '');
      const code = NATIONALITIES[nationality] ?? findCountryByName(nationality);
      if (code) return inCountries([code], toQuote(sentence, citizens.index));
    }
    const rule = RULE.exec(sentence);
    if (!rule) continue;
    const afterRule = sentence.slice(rule.index + rule[0].length, rule.index + rule[0].length + 120).split(/[;:]|\bwithout\b/)[0];
    const countryCodes = readCountries(afterRule);
    const found = countryCodes.length > 0 ? countryCodes : readCityCountries(afterRule);
    if (found.length > 0) return inCountries(found, toQuote(sentence, rule.index));
  }
  return null;
}

/** "Remote - US" and "Remote" + "Germany": the place of a remote job is where you may live. */
function readRemoteLocation(job, workMode) {
  const title = String(job.JobTitle ?? '');
  if (WORLDWIDE_TITLE.test(title)) return { applyScope: 'worldwide', applyCountryCodes: [], applyQuote: toQuote(title) };
  const texts = getLocationTexts(job);
  const resolved = texts.map(resolveLocation);
  const worldwideIndex = resolved.findIndex((location) => location.isWorldwide && !location.namesSomewhere);
  if (worldwideIndex >= 0) return { applyScope: 'worldwide', applyCountryCodes: [], applyQuote: toQuote(texts[worldwideIndex]) };
  if (workMode !== 'remote') return null;
  // One ambiguous place would make the list of countries incomplete.
  if (resolved.some((location) => location.ambiguous.length > 0)) return null;
  const countryCodes = resolved.flatMap((location) => [...location.places.map((place) => place.countryCode), ...location.areaCountryCodes]);
  return countryCodes.length > 0 ? inCountries(countryCodes, toQuote(texts.join('; '))) : null;
}

export function readWhoCanApply(job, sentences, workMode) {
  const stated = readStatedRule(sentences);
  if (stated) return stated;
  const fromLocation = readRemoteLocation(job, workMode);
  if (fromLocation) return fromLocation;
  const worldwide = findSentence(sentences, WORLDWIDE, (sentence) => NOT_WORLDWIDE.test(sentence));
  return worldwide ? { applyScope: 'worldwide', applyCountryCodes: [], applyQuote: worldwide.quote } : unknown;
}
