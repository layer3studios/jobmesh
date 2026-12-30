// FILE: tests/core/location/india-cities.test.js
// Every case here was once a wrong choice in the live City filter: "Bangalore" next to
// "Bengaluru", "IND", "published", "Mumbai Remote".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocation } from '../../../src/core/location/resolve-location.js';
import { findCityNames } from '../../../src/core/location/city-index.js';
import { CITY_ALIASES } from '../../../src/core/location/india-city-spellings.js';

const cityOf = (text) => resolveLocation(text).places.map((place) => place.city).filter(Boolean).join('+') || null;

test('every spelling is stored, and searched, under the one name JobMesh shows', () => {
  for (const [shownName, spellings] of Object.entries(CITY_ALIASES)) {
    for (const spelling of spellings) {
      assert.ok(findCityNames(spelling).includes(shownName), `${spelling} → ${shownName}`);
    }
  }
  assert.deepEqual(findCityNames('Nowhereville'), ['Nowhereville']);
});

test('the city is found whatever surrounds it', () => {
  const cases = {
    'Bengaluru, Karnataka, India': 'Bengaluru', 'India - Hyderabad': 'Hyderabad', 'India – Bengaluru': 'Bengaluru',
    'Remote - Chennai': 'Chennai', 'Hybrid | Noida': 'Noida', 'On-site/Kochi': 'Kochi', 'Mumbai Remote': 'Mumbai',
    'Hybrid in Bangalore': 'Bengaluru', 'Manyata Embassy Business Park': 'Bengaluru', 'Hyderabad-Waverock': 'Hyderabad',
    'Bengaluru-EPIP Industrial Area': 'Bengaluru', 'Chennai ITEC': 'Chennai', 'Navi Mumbai, Maharashtra': 'Mumbai',
    "Bengaluru's Whitefield": 'Bengaluru', PUNE: 'Pune', Vizag: 'Visakhapatnam', SANAND: 'Sanand',
    'New Delhi Country Program Office': 'Delhi',
  };
  for (const [text, city] of Object.entries(cases)) assert.equal(cityOf(text), city, text);
});

test('countries, work modes and broken values are never a city', () => {
  for (const text of ['IND', 'IN', 'India', 'APAC', 'Global', 'Remote', 'In-Office', 'Work From Home', 'Pan India',
    'Anywhere', 'N/A', '', 'published', 'active', 'null', 'undefined', 'location', '12345', '#4821',
    'https://example.com/jobs']) {
    assert.equal(cityOf(text), null, text);
  }
});

test('Salt Lake City is in Utah, not in Kolkata', () => {
  assert.deepEqual(resolveLocation('Salt Lake City').places.map((place) => place.countryCode), ['US']);
});
