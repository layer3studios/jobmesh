// FILE: src/api/public/public-query-helpers.js
// Reads query strings of the public explore routes. A value we do not know is a 400, not
// a filter that is quietly left out.

import { HttpError } from '../../middleware/error-handler-middleware.js';
import { parseCountryCodes } from '../../core/target-countries.js';

const MAXIMUM_PAGE = 1_000;

/** ?kind=a,b and ?kind=a&kind=b both mean two values. */
const readList = (value) => [].concat(value ?? []).join(',').split(',').map((item) => item.trim()).filter(Boolean);

export function readChoices(query, name, choices) {
  const values = readList(query[name]);
  if (values.some((value) => !choices.includes(value))) throw new HttpError(400, `${name} must be one of: ${choices.join(', ')}`);
  return values;
}

export function readCountryCodes(query, name) {
  const values = readList(query[name]);
  const codes = parseCountryCodes(values.join(','));
  if (codes.length < new Set(values.map((value) => value.toUpperCase())).size) throw new HttpError(400, `${name} takes two-letter country codes`);
  return codes;
}

export function readPage(query) {
  const page = Number(query.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > MAXIMUM_PAGE) throw new HttpError(400, 'page must be a whole number from 1');
  return page;
}
