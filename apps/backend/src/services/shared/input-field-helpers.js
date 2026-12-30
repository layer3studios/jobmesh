// FILE: src/services/shared/input-field-helpers.js
// Checks an admin's JSON body field by field against a small description of each field.
//
//   readFields(body, { title: { read: readText(120), isRequired: true } }, { isPartial })
//
// Returns { value, errors }: only known fields are kept, and errors has one message per
// bad field. A reader returns the clean value, or throws a message for the admin.

import { isCountryCode } from '../../core/location/country-names.js';

export function readFields(body, fields, { isPartial = false } = {}) {
  const source = body && typeof body === 'object' ? body : {};
  const value = {};
  const errors = {};
  for (const [name, { read, isRequired = false }] of Object.entries(fields)) {
    const isEmpty = source[name] === undefined || source[name] === null || source[name] === '';
    if (isEmpty) {
      if (isRequired && (!isPartial || Object.hasOwn(source, name))) errors[name] = 'Required';
      else if (Object.hasOwn(source, name) || !isPartial) value[name] = null;
      continue;
    }
    try { value[name] = read(source[name]); } catch (error) { errors[name] = error.message; }
  }
  return { value, errors };
}

const fail = (message) => { throw new Error(message); };

export const readText = (maximumLength) => (input) => {
  if (typeof input !== 'string') fail('Must be text');
  const text = input.trim();
  if (!text) fail('Required');
  return text.length > maximumLength ? fail(`At most ${maximumLength} characters`) : text;
};

export const readChoice = (choices) => (input) => (choices.includes(input) ? input : fail(`Must be one of: ${choices.join(', ')}`));

export const readBoolean = (input) => (typeof input === 'boolean' ? input : fail('Must be true or false'));

/** Only https links: these are shown to students as the official page. */
export function readHttpsUrl(input) {
  const url = URL.parse(String(input).trim());
  return url?.protocol === 'https:' && url.hostname.includes('.') ? url.href : fail('Must be a link that starts with https://');
}

/** A day alone means the end of that day, which is what "apply by 1 February" means. */
export const readDate = ({ isEndOfDay = false } = {}) => (input) => {
  const text = String(input).trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) fail('Must be a date such as 2027-02-01');
  const date = new Date(isEndOfDay && text.length === 10 ? `${text}T23:59:59Z` : text);
  return Number.isNaN(date.getTime()) ? fail('Must be a date such as 2027-02-01') : date;
};

export function readCountryCodes(input) {
  if (!Array.isArray(input)) fail('Must be a list of country codes');
  const codes = [...new Set(input.map((code) => String(code).trim().toUpperCase()))];
  const unknownCode = codes.find((code) => !isCountryCode(code));
  return unknownCode ? fail(`Unknown country code: ${unknownCode}`) : codes;
}

export const readAmount = (input) => (typeof input === 'number' && Number.isFinite(input) && input > 0 ? input : fail('Must be a number above 0'));
