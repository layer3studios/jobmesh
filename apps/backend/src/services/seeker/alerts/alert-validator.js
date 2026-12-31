// FILE: src/services/seeker/alerts/alert-validator.js
// Checks and normalises a saved search. Normalising is what makes grouping work: two
// users who typed "React " and "react" must end up with the same queryKey.

import crypto from 'node:crypto';
import { IANAZone } from 'luxon';
import { OPPORTUNITY_TYPES } from '../../../core/jobFacts/opportunity-type.js';
import { HttpError } from '../../../middleware/error-handler-middleware.js';
import { isCountryCode } from '../../shared/country-code-helpers.js';

export const ALERT_FREQUENCIES = Object.freeze({ DAILY: 'daily', WEEKLY: 'weekly' });
export const WORK_MODES = Object.freeze(['remote', 'hybrid', 'on-site']);
export const DEFAULT_SEND_HOUR = 8;
export const DEFAULT_WEEKDAY = 1; // ISO weekday: 1 is Monday, 7 is Sunday

const MAXIMUM_NAME_LENGTH = 80;
const MAXIMUM_KEYWORDS_LENGTH = 120;
const MAXIMUM_CITY_LENGTH = 80;
const KNOWN_OPPORTUNITY_TYPES = Object.values(OPPORTUNITY_TYPES);
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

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
export function readCountryCode(value, fieldName = 'countryCode') {
  if (isBlank(value)) return null;
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!isCountryCode(code)) {
    reject(`${fieldName} must be a two-letter country code, such as IN`, 'INVALID_COUNTRY');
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
  if (opportunityType !== null && !KNOWN_OPPORTUNITY_TYPES.includes(opportunityType)) {
    reject(`opportunityType must be one of: ${KNOWN_OPPORTUNITY_TYPES.join(', ')}`, 'INVALID_ALERT');
  }
  const criteria = {
    keywords: readText(source.keywords, 'keywords', MAXIMUM_KEYWORDS_LENGTH)?.toLowerCase() ?? null,
    countryCode: readCountryCode(source.countryCode),
    city: readText(source.city, 'city', MAXIMUM_CITY_LENGTH),
    workMode,
    opportunityType,
    isEntryLevelOnly: readBoolean(source.isEntryLevelOnly, 'isEntryLevelOnly'),
    // Both keep only jobs that say so in the posting; most postings do not.
    isVisaSponsoredOnly: readBoolean(source.isVisaSponsoredOnly, 'isVisaSponsoredOnly'),
    canApplyFrom: readCountryCode(source.canApplyFrom, 'canApplyFrom'),
  };
  if (!Object.values(criteria).some(Boolean)) {
    reject('Choose at least one thing to search for', 'EMPTY_ALERT');
  }
  return criteria;
}

/** Equal searches get equal keys, whoever saved them. */
export function buildQueryKey(criteria) {
  const {
    keywords, countryCode, city, workMode, opportunityType, isEntryLevelOnly, isVisaSponsoredOnly, canApplyFrom,
  } = criteria;
  return crypto.createHash('sha256')
    .update(JSON.stringify([
      keywords, countryCode, city?.toLowerCase() ?? null, workMode, opportunityType, isEntryLevelOnly,
      Boolean(isVisaSponsoredOnly), canApplyFrom ?? null,
    ]))
    .digest('hex');
}

/** "react · Bengaluru · IN": the default name for an unnamed alert. */
export function describeCriteria(criteria) {
  return [
    criteria.keywords, criteria.isEntryLevelOnly ? 'entry level' : null, criteria.opportunityType,
    criteria.workMode, criteria.city, criteria.countryCode,
    criteria.isVisaSponsoredOnly ? 'visa sponsored' : null,
    criteria.canApplyFrom ? `open to ${criteria.canApplyFrom}` : null,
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
