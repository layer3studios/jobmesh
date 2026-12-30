// FILE: src/services/seeker/alerts/alert-validator.js
// Checks and normalises a saved search. Normalising is what makes grouping work: two
// users who typed "React " and "react" must end up with the same queryKey.

import crypto from 'node:crypto';
import { IANAZone } from 'luxon';
import { HttpError } from '../../../middleware/error-handler-middleware.js';

export const ALERT_FREQUENCIES = Object.freeze({ DAILY: 'daily', WEEKLY: 'weekly' });
export const WORK_MODES = Object.freeze(['remote', 'hybrid', 'on-site']);
export const DEFAULT_SEND_HOUR = 8;
export const DEFAULT_WEEKDAY = 1; // ISO weekday: 1 is Monday, 7 is Sunday

const MAXIMUM_NAME_LENGTH = 80;
const MAXIMUM_KEYWORDS_LENGTH = 120;
const MAXIMUM_CITY_LENGTH = 80;
const OPPORTUNITY_TYPE_PATTERN = /^[a-z][a-z-]{1,39}$/;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

const reject = (message, code) => { throw new HttpError(400, message, code); };
const isBlank = (value) => value === undefined || value === null || value === '';

function readText(value, fieldName, maximumLength) {
  if (isBlank(value)) return null;
  if (typeof value !== 'string') reject(`${fieldName} must be text`, 'INVALID_ALERT');
  const text = value.replace(CONTROL_CHARACTERS, ' ').replace(/\s+/g, ' ').trim();
  if (text.length > maximumLength) reject(`${fieldName} must be ${maximumLength} characters or fewer`, 'INVALID_ALERT');
  return text || null;
}

/** An ISO country code such as "IN", or null when none was given. */
export function readCountryCode(value) {
  if (isBlank(value)) return null;
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  // ZZ is the standard's own code for "unknown region".
  if (!/^[A-Z]{2}$/.test(code) || code === 'ZZ' || !regionNames.of(code)) {
    reject('countryCode must be a two-letter country code, such as IN', 'INVALID_COUNTRY');
  }
  return code;
}

export function readTimezoneId(value) {
  if (typeof value !== 'string' || !IANAZone.isValidZone(value)) {
    reject('timezoneId must be a time zone name, such as Asia/Kolkata', 'INVALID_TIMEZONE');
  }
  return value;
}

function readInteger(value, { fieldName, minimum, maximum, fallback }) {
  if (isBlank(value)) return fallback;
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    reject(`${fieldName} must be a whole number from ${minimum} to ${maximum}`, 'INVALID_ALERT');
  }
  return value;
}

export function readBoolean(value, fieldName, fallback = false) {
  if (isBlank(value)) return fallback;
  if (typeof value !== 'boolean') reject(`${fieldName} must be true or false`, 'INVALID_ALERT');
  return value;
}

/** The search itself. At least one criterion is required. */
export function validateCriteria(input) {
  const source = input && typeof input === 'object' ? input : {};
  const workMode = isBlank(source.workMode) ? null : source.workMode;
  if (workMode !== null && !WORK_MODES.includes(workMode)) {
    reject(`workMode must be one of: ${WORK_MODES.join(', ')}`, 'INVALID_ALERT');
  }
  const opportunityType = isBlank(source.opportunityType) ? null : source.opportunityType;
  if (opportunityType !== null
    && !(typeof opportunityType === 'string' && OPPORTUNITY_TYPE_PATTERN.test(opportunityType))) {
    reject('opportunityType must be a short name, such as internship', 'INVALID_ALERT');
  }
  const criteria = {
    keywords: readText(source.keywords, 'keywords', MAXIMUM_KEYWORDS_LENGTH)?.toLowerCase() ?? null,
    countryCode: readCountryCode(source.countryCode),
    city: readText(source.city, 'city', MAXIMUM_CITY_LENGTH),
    workMode,
    opportunityType,
    isEntryLevelOnly: readBoolean(source.isEntryLevelOnly, 'isEntryLevelOnly'),
  };
  if (!Object.values(criteria).some(Boolean)) {
    reject('Choose at least one thing to search for', 'EMPTY_ALERT');
  }
  return criteria;
}

/** Equal searches get equal keys, whoever saved them. */
export function buildQueryKey(criteria) {
  const { keywords, countryCode, city, workMode, opportunityType, isEntryLevelOnly } = criteria;
  return crypto.createHash('sha256')
    .update(JSON.stringify([keywords, countryCode, city?.toLowerCase() ?? null, workMode, opportunityType, isEntryLevelOnly]))
    .digest('hex');
}

/** "react · Bengaluru · IN": the default name for an unnamed alert. */
export function describeCriteria(criteria) {
  return [
    criteria.keywords, criteria.isEntryLevelOnly ? 'entry level' : null, criteria.opportunityType,
    criteria.workMode, criteria.city, criteria.countryCode,
  ].filter(Boolean).join(' · ').slice(0, MAXIMUM_NAME_LENGTH);
}

/**
 * A whole alert. `existing` supplies the values a partial update leaves out, so an
 * update is validated as the full alert it produces.
 */
export function validateAlert(body, existing = null) {
  const source = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const pick = (fieldName, fallback) => (source[fieldName] === undefined ? fallback : source[fieldName]);

  const frequency = pick('frequency', existing?.frequency ?? ALERT_FREQUENCIES.DAILY);
  if (!Object.values(ALERT_FREQUENCIES).includes(frequency)) {
    reject('frequency must be daily or weekly', 'INVALID_ALERT');
  }
  const criteria = validateCriteria({ ...(existing?.criteria ?? {}), ...(source.criteria ?? {}) });
  return {
    name: readText(pick('name', existing?.name), 'name', MAXIMUM_NAME_LENGTH) ?? describeCriteria(criteria),
    criteria,
    queryKey: buildQueryKey(criteria),
    frequency,
    timezoneId: readTimezoneId(pick('timezoneId', existing?.timezoneId)),
    sendHour: readInteger(pick('sendHour', existing?.sendHour), {
      fieldName: 'sendHour', minimum: 0, maximum: 23, fallback: DEFAULT_SEND_HOUR,
    }),
    weekday: readInteger(pick('weekday', existing?.weekday), {
      fieldName: 'weekday', minimum: 1, maximum: 7, fallback: DEFAULT_WEEKDAY,
    }),
    // Off unless the user says otherwise: nobody is emailed without asking for it.
    isEnabled: readBoolean(pick('isEnabled', existing?.isEnabled), 'isEnabled', false),
  };
}
