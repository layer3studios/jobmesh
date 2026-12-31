// FILE: src/models/explore/yc-company-model.js
// `yc_companies`: the few public facts we keep about each Y Combinator company, with
// the link back to its YC page. Filled by services/explore/yc-import-service.js.
//
// `boards` are the job boards we scrape that belong to the company, each with the link of
// a posting that proves it. savedJobField and savedJobPrefix say how its saved jobs are
// recognised.

import { col } from '../../Db/connection.js';

const COLLECTION = 'yc_companies';
const PAGE_SIZE = 20;
const SITE_CHECK_INTERVAL_MILLISECONDS = 30 * 86_400_000;

/** Idempotent index setup. Called from server boot. */
export async function ensureYcCompanyIndexes() {
  const companies = await col(COLLECTION);
  await companies.createIndex({ slug: 1 }, { unique: true, name: 'yc_companies_slug' });
  await companies.createIndex({ nameKey: 1 }, { name: 'yc_companies_name_key' });
  await companies.createIndex({ isListed: 1, isHiring: 1, siteCheckedAt: 1 }, { name: 'yc_companies_site_checks' });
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

/** Listed companies with this name. Different companies can share one. */
export async function findYcCompaniesByKey(nameKey) {
  return (await col(COLLECTION)).find({ nameKey, isListed: true }).toArray();
}

/** { companies, totalCompanies, totalPages, currentPage }, by name. hasJobBoard: their jobs are in our feed. */
export async function findYcCompanies({ countryCodes = [], isHiringOnly = false, hasJobsOnly = false, page = 1 } = {}) {
  const companies = await col(COLLECTION);
  const query = {
    isListed: true,
    ...(countryCodes.length > 0 && { countryCodes: { $in: countryCodes } }),
    ...(isHiringOnly && { isHiring: true }),
    ...(hasJobsOnly && { 'boards.0': { $exists: true } }),
  };
  const [list, totalCompanies] = await Promise.all([
    companies.find(query, { projection: { _id: 0, isListed: 0, importedAt: 0, createdAt: 0, siteCheckedAt: 0 } })
      .sort({ nameKey: 1, slug: 1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    companies.countDocuments(query),
  ]);
  return {
    companies: list.map(({ boards = [], nameKey, ...company }) => ({ companyKey: nameKey, ...company, hasJobBoard: boards.length > 0 })),
    totalCompanies, totalPages: Math.ceil(totalCompanies / PAGE_SIZE), currentPage: page,
  };
}

/** Hiring companies whose site was not read for a month, the longest unread first. */
export async function findSitesToCheck(limit, now) {
  const companies = await col(COLLECTION);
  return companies.find({
    isListed: true, isHiring: true, website: { $type: 'string' },
    $or: [{ siteCheckedAt: null }, { siteCheckedAt: { $lt: new Date(now.getTime() - SITE_CHECK_INTERVAL_MILLISECONDS) } }],
  }, { projection: { slug: 1, name: 1, nameKey: 1, website: 1 } }).sort({ siteCheckedAt: 1 }).limit(limit).toArray();
}

export async function markSiteChecked(slug, siteCheckedAt) {
  await (await col(COLLECTION)).updateOne({ slug }, { $set: { siteCheckedAt } });
}

/** After a complete import: companies YC no longer lists are marked, not deleted. */
export async function markUnlistedYcCompanies(importedAt) {
  const companies = await col(COLLECTION);
  const { modifiedCount } = await companies.updateMany({ isListed: true, importedAt: { $lt: importedAt } }, { $set: { isListed: false } });
  return modifiedCount;
}
