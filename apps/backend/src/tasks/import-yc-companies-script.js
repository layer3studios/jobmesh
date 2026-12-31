// FILE: src/tasks/import-yc-companies-script.js
// Runs the daily YC import once, by hand:  node src/tasks/import-yc-companies-script.js

import { pathToFileURL } from 'node:url';
import { closeDb } from '../Db/connection.js';
import { ensureYcCompanyIndexes } from '../models/explore/yc-company-model.js';
import { importYcCompanies } from '../services/explore/yc-import-service.js';

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  ensureYcCompanyIndexes()
    .then(() => importYcCompanies())
    .then((summary) => console.log('[yc-import]', summary))
    .catch((error) => { console.error('[yc-import] failed:', error.message); process.exitCode = 1; })
    .finally(closeDb);
}
