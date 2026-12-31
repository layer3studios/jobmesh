// FILE: src/Db/jobs/job-index-choice.js
// Names the index a job search should use. Many indexes start with Status, so without a
// name Mongo tries them all against each other on every new search. For a late page or a
// count each one reads thousands of whole jobs before a winner is known: with 50,000
// jobs that took over 15 seconds, and about one second with the index named.

import { hasTextSearch } from './jobs-query-builder.js';

const NEWEST_FIRST = { listedAt: -1, _id: -1 };
const MONGO_BAD_VALUE = 2;

export const NEWEST_INDEX = { Status: 1, ...NEWEST_FIRST };
export const FIRST_SEEN_INDEX = { Status: 1, createdAt: -1, _id: -1 };
export const COMPANY_NAME_INDEX = { Status: 1, Company: 1 };
export const ROLE_INDEX = { Status: 1, 'autoTags.roleCategory': 1 };
export const COUNTRY_INDEX = { Status: 1, 'places.countryCode': 1, ...NEWEST_FIRST };
export const CITY_INDEX = { Status: 1, 'places.city': 1, 'places.countryCode': 1, ...NEWEST_FIRST };
const PAY_INDEX = { Status: 1, payCurrency: 1, payYearlyMaximum: 1 };
const ENTRY_LEVEL_INDEX = { Status: 1, entryLevelRank: 1, ...NEWEST_FIRST };

/** The filter that usually leaves the fewest jobs comes first. */
const INDEX_BY_FIELD = [
  ['places.city', CITY_INDEX],
  ['applyCountryCodes', { Status: 1, applyCountryCodes: 1, ...NEWEST_FIRST }],
  ['visaSponsorship', { Status: 1, visaSponsorship: 1, ...NEWEST_FIRST }],
  ['applyScope', { Status: 1, applyScope: 1, ...NEWEST_FIRST }],
  ['places.countryCode', COUNTRY_INDEX],
  ['workMode', { Status: 1, workMode: 1, ...NEWEST_FIRST }],
  ['entryLevelRank', ENTRY_LEVEL_INDEX],
  ['opportunityType', { Status: 1, opportunityType: 1, ...NEWEST_FIRST }],
];

function listFilteredFields(query) {
  return query.$and.flatMap((clause) => {
    const place = clause.places?.$elemMatch;
    return place ? Object.keys(place).map((part) => `places.${part}`) : Object.keys(clause);
  });
}

/** The index that gives one page in the feed's order. Null for a text search, which has its own. */
export function pickFeedIndex(query, sort = 'newest') {
  if (hasTextSearch(query)) return null;
  if (sort === 'entry-level') return ENTRY_LEVEL_INDEX;
  const fields = listFilteredFields(query);
  return INDEX_BY_FIELD.find(([field]) => fields.includes(field))?.[1] ?? NEWEST_INDEX;
}

/** Counting needs no order, so it can use the pay index, which is not in the feed's order. */
export function pickCountIndex(query) {
  return !hasTextSearch(query) && listFilteredFields(query).includes('payCurrency') ? PAY_INDEX : pickFeedIndex(query);
}

/** Runs a read with the index named, or without it while that index is not built yet. */
export async function readWithIndex(index, read) {
  if (!index) return read({});
  try {
    return await read({ hint: index });
  } catch (error) {
    if (error?.code === MONGO_BAD_VALUE && /hint/i.test(error.message)) return read({});
    throw error;
  }
}
