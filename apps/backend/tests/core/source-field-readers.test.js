// FILE: tests/core/source-field-readers.test.js
// Splitting the source configs once left helpers behind in the old file, and a
// field reader that names a missing import only fails when it is called. Call
// every reader of every source once.
import '../_helpers/test-db.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SITES_CONFIG } from '../../src/config.js';

const SAMPLE_JOB = {
  id: 1, title: 'Backend Engineer', name: 'Backend Engineer', location: 'Pune, India', workplace: 'remote',
  description: '<p>Build it</p>', employmentType: 'full', department: 'Engineering', jobUrl: 'https://example.com/a/1',
  _boardToken: 'acme', _boardName: 'acme', _companyId: 'Acme', _subdomain: 'acme', _tld: 'de',
};

for (const siteConfig of SITES_CONFIG) {
  test(`${siteConfig.siteName}: every field reader runs`, () => {
    const readerNames = Object.keys(siteConfig).filter((name) => name.startsWith('extract'));
    assert.ok(readerNames.length > 0);
    for (const readerName of readerNames) {
      assert.doesNotThrow(() => siteConfig[readerName](structuredClone(SAMPLE_JOB)), readerName);
    }
  });
}
