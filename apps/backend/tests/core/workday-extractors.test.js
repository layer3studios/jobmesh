// FILE: tests/core/workday-extractors.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRequisitionId, hasHiddenLocation, toJobDetails } from '../../src/CompanyConfig/workday-extractors.js';

const posting = (info) => ({ jobPostingInfo: { jobDescription: '<p>Build it</p>', ...info } });

test('the requisition number is found behind a label, and is unchanged when it comes first', () => {
  assert.equal(readRequisitionId({ bulletFields: ['R0005552'] }), 'R0005552');
  assert.equal(readRequisitionId({ bulletFields: ['REQ 12', 'JR9'] }), 'REQ 12');
  assert.equal(readRequisitionId({ bulletFields: ['Spotlight Job', 'JR0288669'] }), 'JR0288669');
  assert.equal(readRequisitionId({}), '');
});

test('a list entry that only counts its locations is looked up', () => {
  assert.equal(hasHiddenLocation({ locationsText: '3 Locations' }), true);
  assert.equal(hasHiddenLocation({ locationsText: 'Pune' }), false);
});

test('the posting supplies the country, every location and the real date', () => {
  const details = toJobDetails(posting({
    location: 'Building 12', country: { descriptor: 'Ireland' }, additionalLocations: ['Pune, India'], startDate: '2026-12-28',
  }), { locationsText: '2 Locations' });
  assert.equal(details.Location, 'Building 12, Ireland');
  assert.deepEqual(details.AllLocations, ['Building 12, Ireland', 'Pune, India']);
  assert.equal(details.PostedDate.toISOString(), '2026-12-28T00:00:00.000Z');
});

test('a looked-up job that turns out to be elsewhere is skipped', () => {
  assert.deepEqual(toJobDetails(posting({ location: 'Tokyo, Japan' }), { locationsText: '2 Locations' }), { skip: true });
});
