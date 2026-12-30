// FILE: tests/gemma/scraper-extraction-flag.test.js
// The switch spends AI quota, so only the literal 'true' may turn it on.
import '../_helpers/test-db.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** env.js reads process.env once per import, so each case needs a fresh copy. */
async function readFlag(value) {
  if (value === undefined) delete process.env.SCRAPER_JD_EXTRACTION_ENABLED;
  else process.env.SCRAPER_JD_EXTRACTION_ENABLED = value;
  const env = await import(`../../src/env.js?flag=${value}`);
  return env.SCRAPER_JD_EXTRACTION_ENABLED;
}

test("only 'true' switches scraper description reading on; unset means off", async () => {
  assert.equal(await readFlag('true'), true);
  for (const value of [undefined, '', 'false', '1', 'yes']) {
    assert.equal(await readFlag(value), false, `value: ${value}`);
  }
});
