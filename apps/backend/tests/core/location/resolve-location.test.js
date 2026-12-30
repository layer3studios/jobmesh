// FILE: tests/core/location/resolve-location.test.js
// Real location strings from the job boards, and what each one really says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocation } from '../../../src/core/location/resolve-location.js';
import { findCities } from '../../../src/core/location/city-index.js';
import { CITY_ALIASES } from '../../../src/core/location/india-city-spellings.js';

const placesOf = (text) => resolveLocation(text).places.map(({ countryCode, city }) => (city ? `${countryCode}:${city}` : countryCode));

const EXPECTED_PLACES = {
  'Bengaluru, Karnataka, India': ['IN:Bengaluru'], 'Bangalore': ['IN:Bengaluru'], 'IND-Pune': ['IN:Pune'],
  'San Francisco, CA • New York, NY • United States': ['US:San Francisco', 'US:New York'], 'US-CA-Santa Clara': ['US:Santa Clara'],
  'Toronto, ON': ['CA:Toronto'], 'Toronto, CA': ['CA:Toronto'], 'London, Ontario, Canada': ['CA:London'], London: ['GB:London'],
  'Greater London, United Kingdom': ['GB:London'], 'Dublin, Ohio': ['US:Dublin'], Dublin: ['IE:Dublin'],
  'München, Germany': ['DE:Munich'], 'Berlin, DE': ['DE:Berlin'], 'Dover, DE': ['US:Dover'], 'Baden-Württemberg, Germany': ['DE'],
  'Utrecht, Utrecht, Nederland': ['NL:Utrecht'], 'Den Haag': ['NL:The Hague'], Singapore: ['SG:Singapore'],
  'Melbourne, Victoria, Australia': ['AU:Melbourne'], 'Sydney, NSW': ['AU:Sydney'], 'Dubai, UAE': ['AE:Dubai'],
  'Atlanta, Georgia': ['US:Atlanta'], 'Tbilisi, Georgia': ['GE:Tbilisi'], 'Hyderabad-Waverock': ['IN:Hyderabad'],
  'Bangalore, Hyderabad, Pune, India': ['IN:Bengaluru', 'IN:Hyderabad', 'IN:Pune'], 'Bengaluru / Pune': ['IN:Bengaluru', 'IN:Pune'],
  'Remote - US': ['US'], 'Remote (India)': ['IN'], 'Remote within Canada': ['CA'], 'United States, Canada': ['US', 'CA'],
  'Berlin, Germany, Paris, France': ['DE:Berlin', 'FR:Paris'], 'Remote, Brazil': ['BR'],
};

for (const [text, expected] of Object.entries(EXPECTED_PLACES)) {
  test(`"${text}" is ${expected.join(' and ')}`, () => { assert.deepEqual(placesOf(text), expected); });
}

test('a two-letter code is read by the city beside it: Indiana or India', () => {
  assert.deepEqual(placesOf('Indianapolis, IN'), ['US:Indianapolis']);
  assert.deepEqual(placesOf('Bengaluru, IN'), ['IN:Bengaluru']);
});

test('a name shared by several countries is never guessed', () => {
  for (const text of ['Cambridge', 'Victoria', 'Richmond, CA', 'Georgia', 'Ontario']) {
    assert.deepEqual(placesOf(text), [], text);
  }
  assert.ok(resolveLocation('Cambridge').ambiguous[0].countryCodes.includes('GB'));
  assert.deepEqual(placesOf('Cambridge, MA'), ['US:Cambridge']);
});

test('text that is not a place resolves to nothing', () => {
  for (const text of ['published', '2 Locations', 'Head Office', 'Indiana University', '', null, undefined, 42, 'https://example.com']) {
    const resolved = resolveLocation(text);
    assert.deepEqual([resolved.places, resolved.namesSomewhere], [[], false], String(text));
  }
});

test('remote, worldwide and wider areas are reported beside the places', () => {
  assert.deepEqual([resolveLocation('Remote').isRemote, resolveLocation('Remote').namesSomewhere], [true, false]);
  assert.equal(resolveLocation('Anywhere in the world').isWorldwide, false, '"anywhere in" always goes on to name a place');
  assert.equal(resolveLocation('Work from anywhere').isWorldwide, true);
  assert.ok(resolveLocation('Remote - Europe').areaCountryCodes.includes('DE'));
  assert.equal(resolveLocation('Remote - EMEA').namesSomewhere, true);
});

test('places carry coordinates, and every Indian city already in use is in the list', () => {
  const [pune] = resolveLocation('Pune, India').places;
  assert.ok(Math.abs(pune.latitude - 18.52) < 0.1 && Math.abs(pune.longitude - 73.86) < 0.1);
  const missing = Object.keys(CITY_ALIASES).filter((name) => !findCities(name).some((city) => city.countryCode === 'IN'));
  assert.deepEqual(missing, []);
});
