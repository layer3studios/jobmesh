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
import { findRefusedBoards } from '../models/admin/refused-board-model.js';
import { newRunId, recordScrapeRun } from '../models/admin/scrape-run-model.js';
import { alertOnQuietSources } from '../services/admin/quiet-source-alert-service.js';

const MAXIMUM_NAMED_BOARDS = 5;

let isScraping = false;

/** Live view of the scrape lock, for the admin health dashboard's run-now route. */
export const isScraperRunning = () => isScraping;

/** Why some boards went unread, short enough for one line of the run history. */
function summariseUnreadBoards(unreadBoards, boardsRead) {
  if (unreadBoards.length === 0) return null;
  const examples = unreadBoards.slice(0, MAXIMUM_NAMED_BOARDS).map(({ name, reason }) => `${name} (${reason})`);
  return `${unreadBoards.length} of ${unreadBoards.length + boardsRead} boards not fully read: ${examples.join(', ')}`;
}

/**
 * Close the jobs that left their board. Boards that were not read are left alone,
 * apart from jobs nobody has seen for a week. A source that lists only its recent
 * jobs says nothing by leaving one out, so there only that week-long rule applies,
 * and the validator's own daily check keeps a job that is still open.
 */
async function closeMissingJobs({ siteName, listsRecentJobsOnly = false }, siteRun) {
  const { scrapedSuccessfully, seenJobIds, unreadBoards, errorMessage } = siteRun;
  const isComplete = scrapedSuccessfully && seenJobIds.size > 0 && !listsRecentJobsOnly;
  const unseenCount = isComplete ? await expireUnseenJobs(siteName, seenJobIds, unreadBoards) : 0;
  if (isComplete && unreadBoards.length === 0) return unseenCount;

  console.log(`[${siteName}] not every job was listed — checking for jobs not seen in 7 days`);
  const refusedBoards = await findRefusedBoards(siteName);
  return unseenCount + await expireStaleJobs(siteName, {
    unreadBoards, refusedBoards, isCutShort: Boolean(errorMessage),
  });
}

/**
 * Phase 1 for one site: scrape, clean up, and record one scrape_runs row. Never
 * throws: one broken source must not cost the others their scrape. The recording
 * is fire-and-forget (recordScrapeRun swallows its own errors).
 */
async function scrapeAndRecordSite(siteConfig, existingIDsMap, runId) {
  const { siteName } = siteConfig;
  const startedAt = new Date();
  let siteRun = { newJobs: [], newJobCount: 0, seenJobIds: new Set(), boardsRead: 0, unreadBoards: [] };
  let closedJobCount = 0;
  let errorMessage = null;

  try {
    siteRun = await scrapeSite(siteConfig, existingIDsMap, { shouldCollectNewJobs: SCRAPER_JD_EXTRACTION_ENABLED });
    errorMessage = siteRun.errorMessage;
    closedJobCount = await closeMissingJobs(siteConfig, siteRun);
  } catch (error) {
    errorMessage = error?.message ?? String(error);
    console.error(`[${siteName}] failed, moving on to the next source: ${errorMessage}`);
  }

  await recordScrapeRun({
    runId,
    siteName,
    startedAt,
    jobsFetched: siteRun.seenJobIds.size,
    newJobs: siteRun.newJobCount,
    deletedExpired: closedJobCount,
    boardsRead: siteRun.boardsRead,
    boardsFailed: siteRun.unreadBoards.length,
    scrapedSuccessfully: errorMessage === null && siteRun.scrapedSuccessfully,
    errorMessage: errorMessage ?? summariseUnreadBoards(siteRun.unreadBoards, siteRun.boardsRead),
  });
  return siteRun;
}

/** Phase 1: scrape + clean up every site, one after another. */
export async function fetchAllSites(existingIDsMap, runId, siteConfigs = SITES_CONFIG) {
  const allNewJobs = []; // JobIDs only, and only while the parse phase is enabled
  let totalNewJobCount = 0;
  for (const siteConfig of siteConfigs) {
    if (!siteConfig?.siteName) continue;
    const { newJobs, newJobCount } = await scrapeAndRecordSite(siteConfig, existingIDsMap, runId);
    allNewJobs.push(...newJobs);
    totalNewJobCount += newJobCount;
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

    // Before parsing, which can take hours. Never throws.
    await alertOnQuietSources(SITES_CONFIG.map((siteConfig) => siteConfig.siteName));

    await runParsePhase(allNewJobs);

    console.log('[scraper] all sites done');
  } catch (err) {
    console.error('[scraper] error:', err);
  } finally {
    isScraping = false;
  }
}
