// FILE: src/tasks/runScraper.js
// Orchestrates a full scrape pass across every configured ATS, in two phases.
//
// Phase 1 FETCH — every site is scraped and cleaned up. This never touches AI,
//   so it always completes regardless of quota.
// Phase 2 PARSE — the new jobs are loaded one by one and parsed, gated by
//   SCRAPER_JD_EXTRACTION_ENABLED and stoppable by rate limits.
//
// The split matters: previously a rate limit hit while parsing site #2 meant
// sites #3+ were never even FETCHED. Now a quota wall costs only parsing, and
// the unparsed jobs are picked up next run (extraction is idempotent).

import { SITES_CONFIG } from '../config.js';
import { SCRAPER_JD_EXTRACTION_ENABLED } from '../env.js';
import { loadAllExistingIDs, expireStaleJobs, expireUnseenJobs } from '../Db/jobs/index.js';
import { scrapeSite } from '../core/scraperEngine.js';
import { runParsePhase } from './scraper-parse-phase.js';
import { newRunId, recordScrapeRun } from '../models/admin/scrape-run-model.js';

let isScraping = false;

/** Live view of the scrape lock, for the admin health dashboard's run-now route. */
export const isScraperRunning = () => isScraping;

/**
 * Phase 1: scrape + clean up every site.
 * Each site also emits one scrape_runs row. The recording is fire-and-forget
 * (recordScrapeRun swallows its own errors). A site that fails is recorded and
 * the loop moves on: one broken source must not cost the others their scrape.
 */
export async function fetchAllSites(existingIDsMap, runId, siteConfigs = SITES_CONFIG) {
  const allNewJobs = []; // JobIDs only, and only while the parse phase is enabled
  let totalNewJobCount = 0;

  for (const siteConfig of siteConfigs) {
    if (!siteConfig?.siteName) continue;

    const startedAt = new Date();
    let seen = 0;
    let fetchedNewJobs = 0;
    let deletedExpired = 0;

    try {
      const { newJobs, newJobCount, seenJobIds, scrapedSuccessfully } = await scrapeSite(
        siteConfig, existingIDsMap, { shouldCollectNewJobs: SCRAPER_JD_EXTRACTION_ENABLED },
      );
      console.log(`[${siteConfig.siteName}] ${newJobCount} new jobs`);
      totalNewJobCount += newJobCount;
      allNewJobs.push(...newJobs);
      seen = seenJobIds.size;
      fetchedNewJobs = newJobCount;

      // Cleanup stays per-site and immediate — it depends on that site's crawl.
      if (scrapedSuccessfully && seenJobIds.size > 0) {
        deletedExpired = await expireUnseenJobs(siteConfig.siteName, seenJobIds);
      } else {
        console.log(`[${siteConfig.siteName}] scrape incomplete — 7-day fallback cleanup`);
        deletedExpired = await expireStaleJobs(siteConfig.siteName);
      }

      await recordScrapeRun({
        runId,
        siteName: siteConfig.siteName,
        startedAt,
        jobsFetched: seen,
        newJobs: fetchedNewJobs,
        deletedExpired,
        scrapedSuccessfully,
        errorMessage: null,
      });
    } catch (err) {
      await recordScrapeRun({
        runId,
        siteName: siteConfig.siteName,
        startedAt,
        jobsFetched: seen,
        newJobs: fetchedNewJobs,
        deletedExpired,
        scrapedSuccessfully: false,
        errorMessage: err?.message ?? String(err),
      });
      console.error(`[${siteConfig.siteName}] failed, moving on to the next source: ${err?.message ?? err}`);
    }
  }

  return { allNewJobs, totalNewJobCount };
}

export async function runScraper() {
  if (isScraping) {
    console.log('[scraper] already running — skipping');
    return;
  }
  isScraping = true;
  console.log('[scraper] starting');

  try {
    const existingIDsMap = await loadAllExistingIDs();

    const { allNewJobs, totalNewJobCount } = await fetchAllSites(existingIDsMap, newRunId());
    console.log(`[scraper] fetched ${totalNewJobCount} new jobs across all sites`);

    await runParsePhase(allNewJobs);

    console.log('[scraper] all sites done');
  } catch (err) {
    console.error('[scraper] error:', err);
  } finally {
    isScraping = false;
  }
}
