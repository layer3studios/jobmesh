// FILE: src/services/seeker/match/work-country-service.js
// Where a student can work without a visa: what they saved, else the country their
// resume's city is in, which is marked as a guess so the UI can ask.

import { HttpError } from '../../../middleware/error-handler-middleware.js';
import { getProfileForUser } from '../../../models/seeker/seeker-profile-helpers.js';
import { getWorkCountryCodes, setWorkCountryCodes } from '../../../models/seeker/work-country-model.js';
import { isCountryCode } from '../../shared/country-code-helpers.js';
import { toCountryCode } from '../../shared/job-facts-adapter.js';

const MAXIMUM_COUNTRIES = 40; // more than the whole EU

function readResumeCountry(profile) {
  const { city, state } = profile?.currentLocation ?? {};
  // A bare two-letter state, such as "MH", must not be read as a country code.
  const place = [city, state].filter((part) => typeof part === 'string' && part.trim().length > 2).join(', ');
  return place ? toCountryCode(place) : null;
}

export async function readWorkCountries(userId, profile = undefined) {
  const saved = await getWorkCountryCodes(userId);
  if (saved) return { countryCodes: saved, source: 'saved' };
  const guessed = readResumeCountry(profile === undefined ? await getProfileForUser(userId) : profile);
  return guessed ? { countryCodes: [guessed], source: 'resume_location' } : { countryCodes: [], source: 'none' };
}

export async function saveWorkCountries(userId, value) {
  const codes = Array.isArray(value)
    ? [...new Set(value.map((code) => (typeof code === 'string' ? code.trim().toUpperCase() : '')))] : null;
  if (!codes || codes.length > MAXIMUM_COUNTRIES || !codes.every(isCountryCode)) {
    throw new HttpError(400, 'countryCodes must be a list of two-letter country codes, such as ["IN"]', 'INVALID_COUNTRY');
  }
  if (!(await setWorkCountryCodes(userId, codes))) throw new HttpError(404, 'User not found', 'USER_NOT_FOUND');
  return { countryCodes: codes, source: 'saved' };
}
