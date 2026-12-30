// FILE: src/tasks/seed-opportunities-script.js
// Adds the programmes in src/data/verified-opportunities.json. Each was read on its
// official page on the entry's lastCheckedAt date.
//
//   node src/tasks/seed-opportunities-script.js --dry-run     checks, changes nothing
//   node src/tasks/seed-opportunities-script.js               adds what is missing
//
// Safe to repeat: an official link that is already listed is left alone, so an admin's
// edits are never overwritten.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { closeDb } from '../Db/connection.js';
import {
  validateOpportunity, insertOpportunity, findAllOpportunities, ensureOpportunityIndexes,
} from '../models/explore/opportunity-model.js';

const SEED_FILE = new URL('../data/verified-opportunities.json', import.meta.url);

export async function seedOpportunities({ isDryRun = false } = {}) {
  const entries = JSON.parse(readFileSync(SEED_FILE, 'utf8'));
  const summary = { entries: entries.length, added: 0, alreadyListed: 0 };
  if (!isDryRun) await ensureOpportunityIndexes();
  const listedUrls = new Set((await findAllOpportunities()).map((opportunity) => opportunity.officialUrl));
  for (const entry of entries) {
    const { value, errors } = validateOpportunity(entry);
    if (Object.keys(errors).length > 0) throw new Error(`${entry.title}: ${JSON.stringify(errors)}`);
    const isListed = listedUrls.has(value.officialUrl) || (!isDryRun && !(await insertOpportunity(value, null)));
    summary[isListed ? 'alreadyListed' : 'added'] += 1;
  }
  return summary;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const isDryRun = process.argv.includes('--dry-run');
  seedOpportunities({ isDryRun })
    .then((summary) => console.log(`[seed-opportunities]${isDryRun ? ' dry run:' : ''}`, summary))
    .catch((error) => { console.error('[seed-opportunities] failed:', error.message); process.exitCode = 1; })
    .finally(closeDb);
}
