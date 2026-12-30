// FILE: src/services/explore/hiring-email-collector.js
// Fills `hiring_emails`, once a day after the scrape: from the open job posts, and from
// the websites of a few YC companies that are hiring, each about once a month.

import { col } from '../../Db/connection.js';
import { NOT_ADMIN_HIDDEN } from '../../Db/jobs/jobs-query-builder.js';
import { saveHiringEmails } from '../../models/explore/hiring-email-model.js';
import { findSitesToCheck, markSiteChecked } from '../../models/explore/yc-company-model.js';
import { readHiringEmails } from './hiring-email-reader.js';
import { readCompanySite } from './company-site-reader.js';

const BATCH_SIZE = 200;
const SITES_PER_RUN = 60;

/** Walks the open jobs that contain an "@", one batch in memory at a time. */
export async function collectFromJobPosts(seenAt = new Date()) {
  const jobs = await col('jobs');
  const cursor = jobs.find(
    { Status: 'active', companyKey: { $type: 'string' }, Description: /@/, ...NOT_ADMIN_HIDDEN },
    { projection: { Company: 1, companyKey: 1, Description: 1, ApplicationURL: 1 } },
  ).batchSize(BATCH_SIZE);
  let found = new Map();
  let savedCount = 0;
  const save = async () => { await saveHiringEmails([...found.values()], seenAt); savedCount += found.size; found = new Map(); };
  for await (const job of cursor) {
    for (const hit of readHiringEmails(job.Description, { companyName: job.Company })) {
      found.set(`${job.companyKey} ${hit.email}`, {
        ...hit, companyKey: job.companyKey, companyName: job.Company, sourceType: 'job-post', sourceUrl: job.ApplicationURL,
      });
    }
    if (found.size >= BATCH_SIZE) await save();
  }
  await save();
  return savedCount;
}

/** The companies unchecked for longest come first. A site that fails waits its month too. */
export async function collectFromCompanySites({ limit = SITES_PER_RUN, readSite = readCompanySite, now = new Date() } = {}) {
  const summary = { sitesRead: 0, sitesFailed: 0, saved: 0 };
  for (const company of await findSitesToCheck(limit, now)) {
    try {
      const hits = await readSite(company);
      await saveHiringEmails(hits.map((hit) => ({
        ...hit, companyKey: company.nameKey, companyName: company.name, sourceType: 'company-site', ycSlug: company.slug,
      })), now);
      summary.sitesRead += 1;
      summary.saved += hits.length;
    } catch {
      summary.sitesFailed += 1;
    }
    await markSiteChecked(company.slug, now);
  }
  return summary;
}

export async function collectHiringEmails() {
  const summary = { fromJobPosts: await collectFromJobPosts(), companySites: await collectFromCompanySites() };
  console.log('[hiring-emails]', JSON.stringify(summary));
  return summary;
}
