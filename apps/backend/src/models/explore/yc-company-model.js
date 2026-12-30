// FILE: src/models/explore/yc-company-model.js
// `yc_companies`: the few public facts we keep about each Y Combinator company, with
// the link back to its YC page. Filled by services/explore/yc-import-service.js.
//
// `boards` are the job boards we scrape that belong to the company, each with the link of
// a posting that proves it. savedJobField and savedJobPrefix say how its saved jobs are
// recognised.

import { col } from '../../Db/connection.js';

const COLLECTION = 'yc_companies';

/** Idempotent index setup. Called from server boot. */
export async function ensureYcCompanyIndexes() {
  const companies = await col(COLLECTION);
  await companies.createIndex({ slug: 1 }, { unique: true, name: 'yc_companies_slug' });
  await companies.createIndex({ nameKey: 1 }, { name: 'yc_companies_name_key' });
  await companies.createIndex({ 'boards.name': 1 }, { name: 'yc_companies_board' });
}

/** Add or refresh companies by slug. */
export async function saveYcCompanies(ycCompanies, importedAt) {
  if (ycCompanies.length === 0) return;
  const companies = await col(COLLECTION);
  await companies.bulkWrite(ycCompanies.map(({ slug, ...facts }) => ({
    updateOne: {
      filter: { slug },
      update: { $set: { ...facts, isListed: true, importedAt }, $setOnInsert: { createdAt: importedAt } },
      upsert: true,
    },
  })), { ordered: false });
}

/** After a complete import: companies YC no longer lists are marked, not deleted. */
export async function markUnlistedYcCompanies(importedAt) {
  const companies = await col(COLLECTION);
  const { modifiedCount } = await companies.updateMany({ isListed: true, importedAt: { $lt: importedAt } }, { $set: { isListed: false } });
  return modifiedCount;
}
