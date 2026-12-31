// FILE: src/tasks/collect-hiring-emails-script.js
// Runs the daily hiring address collection once:  node src/tasks/collect-hiring-emails-script.js

import { pathToFileURL } from 'node:url';
import { closeDb } from '../Db/connection.js';
import { ensureHiringEmailIndexes } from '../models/explore/hiring-email-model.js';
import { collectHiringEmails } from '../services/explore/hiring-email-collector.js';

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  ensureHiringEmailIndexes()
    .then(collectHiringEmails)
    .catch((error) => { console.error('[hiring-emails] failed:', error.message); process.exitCode = 1; })
    .finally(closeDb);
}
