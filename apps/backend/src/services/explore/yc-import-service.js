// FILE: src/services/explore/yc-import-service.js
// Daily import of Y Combinator companies from the unofficial list at
// github.com/yc-oss/api, which republishes YC's public company directory.
//
// It is read one YC batch at a time, so the whole list is never in memory. When the
// list, or one batch of it, cannot be read, what we already have stays as it is.

import { SITES_CONFIG } from '../../config.js';
import { requestBoard } from '../../core/board-request-helpers.js';
import { resolveLocation } from '../../core/location/resolve-location.js';
import { saveYcCompanies, markUnlistedYcCompanies } from '../../models/explore/yc-company-model.js';
import { sleep } from '../../utils.js';
import { toCompanyKey } from '../../core/company-key-helpers.js';
import { indexBoards, matchBoards } from './yc-board-matcher.js';

const LIST_URL = 'https://yc-oss.github.io/api/meta.json';
const BATCH_URL_PREFIX = 'https://yc-oss.github.io/api/batches/';
const BATCH_DELAY_MILLISECONDS = 200;
const MAXIMUM_TAGS = 8;
/** "Inactive" companies have shut down. */
const CLOSED_STATUS = 'Inactive';

const readCountryCodes = (locations) => [...new Set(String(locations ?? '').split(';')
  .flatMap((location) => resolveLocation(location).places.map((place) => place.countryCode)))];

/** The fields we keep. Null for an entry we could not show or link back to YC. */
export function readYcCompany(listed) {
  const hasYcPage = String(listed?.url ?? '').startsWith('https://www.ycombinator.com/companies/');
  if (!listed?.slug || !listed.name || !hasYcPage) return null;
  return {
    slug: listed.slug,
    name: listed.name,
    nameKey: toCompanyKey(listed.name),
    ycUrl: listed.url,
    website: listed.website || null,
    oneLiner: listed.one_liner || null,
    batch: listed.batch || null,
    status: listed.status || null,
    stage: listed.stage || null,
    industry: listed.industry || null,
    tags: (listed.tags ?? []).slice(0, MAXIMUM_TAGS),
    teamSize: listed.team_size > 0 ? listed.team_size : null,
    locations: listed.all_locations || null,
    countryCodes: readCountryCodes(listed.all_locations),
    isHiring: listed.isHiring === true,
  };
}

/** Returns what happened. Never throws because the list is down. */
export async function importYcCompanies({
  request = requestBoard, siteConfigs = SITES_CONFIG, wait = sleep, importedAt = new Date(),
} = {}) {
  const summary = { savedCount: 0, matchedCount: 0, unlistedCount: 0, failedBatches: [], isListDown: false };
  let batches;
  try {
    batches = Object.values((await request(LIST_URL))?.batches ?? {}).filter((batch) => batch.api?.startsWith(BATCH_URL_PREFIX));
  } catch (error) {
    console.warn(`[yc-import] the list could not be read, keeping the saved companies: ${error.message}`);
    batches = [];
  }
  if (batches.length === 0) return { ...summary, isListDown: true };

  const boardsByKey = indexBoards(siteConfigs);
  for (const batch of batches) {
    try {
      const listed = await request(batch.api);
      if (!Array.isArray(listed) || listed.length < batch.count) throw new Error('the batch is incomplete');
      const companies = listed.map(readYcCompany).filter(Boolean);
      for (const company of companies) {
        company.boards = company.status === CLOSED_STATUS ? [] : await matchBoards(company, boardsByKey);
      }
      await saveYcCompanies(companies, importedAt);
      summary.savedCount += companies.length;
      summary.matchedCount += companies.filter((company) => company.boards.length > 0).length;
    } catch (error) {
      summary.failedBatches.push(batch.name);
      console.warn(`[yc-import] batch ${batch.name} kept as it was: ${error.message}`);
    }
    await wait(BATCH_DELAY_MILLISECONDS);
  }

  // Only a complete read can say that a company is gone.
  if (summary.failedBatches.length === 0) summary.unlistedCount = await markUnlistedYcCompanies(importedAt);
  console.log(`[yc-import] ${summary.savedCount} companies saved, ${summary.matchedCount} matched to a job board, ${summary.failedBatches.length} batches failed`);
  return summary;
}
