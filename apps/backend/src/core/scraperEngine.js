// FILE: src/core/scraperEngine.js
// Orchestrates a single site's scrape: paginate, process, save, repeat.
//
// A board that cannot be read is remembered in `unreadBoards` rather than
// skipped silently: the jobs behind it are unseen, not gone, and the clean-up
// that follows must be able to tell the difference.

import { initializeSession, fetchJobsPage } from './network.js';
import { shouldContinuePaging } from './pagination.js';
import { processJob } from './processor/index.js';
import { findRefusedBoards, updateRefusedBoards } from '../models/admin/refused-board-model.js';
import { findSkippedJobIds, rememberSkippedJobs } from '../models/admin/skipped-job-model.js';
import { saveJobs, recordJobSightings, fillMissingPostedDates } from '../Db/jobs/index.js';
import { sleep } from '../utils.js';

const PROCESS_CONCURRENCY = 10;
const INTER_PAGE_DELAY_MS = 350;

/** Where a failed page came from. Without a description it could be any saved job. */
function describeUnreadBoard(siteConfig, offset, reason) {
  const board = siteConfig.describeBoard?.(offset)
    ?? { name: `offset ${offset}`, savedJobField: 'JobID', savedJobPrefix: '' };
  console.warn(`[${siteConfig.siteName}] could not fully read ${board.name}: ${reason}`);
  return { ...board, reason };
}

/** Map and filter one page. A job that cannot be processed fails alone. */
async function processPage(jobs, siteConfig, existingIDs, sessionHeaders) {
  const pageRecord = { postedDates: new Map(), skippedJobIds: [] };
  const processConcurrency = siteConfig.processConcurrency || PROCESS_CONCURRENCY;
  const newJobs = new Map();
  let processingError = null;
  for (let start = 0; start < jobs.length; start += processConcurrency) {
    const processed = await Promise.all(jobs.slice(start, start + processConcurrency).map(
      (rawJob) => processJob(rawJob, siteConfig, existingIDs, sessionHeaders, pageRecord).catch((error) => {
        processingError = `job could not be processed: ${error.message}`;
        return null;
      }),
    ));
    for (const job of processed) {
      if (job?.JobID && !newJobs.has(job.JobID)) newJobs.set(job.JobID, job);
    }
  }
  return { newJobs: [...newJobs.values()], pageRecord, processingError };
}

/**
 * Scrape one site, saving each page before the next is fetched.
 *
 * New jobs are counted, not kept: a source can add thousands in one run. With
 * shouldCollectNewJobs, only their JobIDs are returned, and the parse phase loads
 * each job when its turn comes.
 *
 * scrapedSuccessfully means at least one board was read in full. It is false, with
 * an errorMessage, when the run broke off before reaching every board.
 */
export async function scrapeSite(siteConfig, existingIDsMap, { shouldCollectNewJobs = false } = {}) {
  const { siteName } = siteConfig;
  const existingIDs = existingIDsMap.get(siteName) || new Set();
  const limit = siteConfig.limit || 20;
  const run = {
    newJobs: [], newJobCount: 0, seenJobIds: new Set(), boardsRead: 0, unreadBoards: [],
  };
  let offset = 0;
  let totalJobs = 0;
  let hasMore = true;

  try {
    const sessionHeaders = await initializeSession(siteConfig);
    for (const jobId of await findSkippedJobIds(siteName)) existingIDs.add(jobId);
    // Boards that refused us last time are read first, before we have used up any goodwill.
    const refusedLastRun = siteConfig.prioritizeBoards ? await findRefusedBoards(siteName) : [];
    siteConfig.prioritizeBoards?.(refusedLastRun.map((board) => board.name));

    while (hasMore) {
      let page = null;
      let readError = null;
      try {
        page = await fetchJobsPage(siteConfig, offset, limit, sessionHeaders);
        readError = page?.readError ?? null;
      } catch (error) {
        readError = error.message;
      }

      const jobs = (page && siteConfig.getJobs(page)) || [];
      if (offset === 0 && page && siteConfig.getTotal) totalJobs = siteConfig.getTotal(page);

      if (jobs.length > 0) {
        const { newJobs, pageRecord, processingError } = await processPage(
          jobs, siteConfig, existingIDs, sessionHeaders,
        );
        readError ??= processingError;
        if (newJobs.length > 0) {
          console.log(`[${siteName}] saving ${newJobs.length} job(s)`);
          await saveJobs(newJobs);
          run.newJobCount += newJobs.length;
          if (shouldCollectNewJobs) run.newJobs.push(...newJobs.map(({ JobID }) => ({ JobID })));
          newJobs.forEach((job) => existingIDs.add(job.JobID));
        }
        const listedJobIds = [...pageRecord.postedDates.keys()];
        await recordJobSightings(siteName, listedJobIds);
        await fillMissingPostedDates(siteName, pageRecord.postedDates);
        await rememberSkippedJobs(siteName, pageRecord.skippedJobIds);
        listedJobIds.forEach((jobId) => run.seenJobIds.add(jobId));
        await sleep(INTER_PAGE_DELAY_MS);
      }

      if (readError) run.unreadBoards.push(describeUnreadBoard(siteConfig, offset, readError));
      else run.boardsRead += 1;

      hasMore = shouldContinuePaging(siteConfig, jobs, offset, limit, totalJobs);
      offset += limit;
    }
    if (siteConfig.prioritizeBoards) await updateRefusedBoards(siteName, run.unreadBoards);
  } catch (error) {
    console.error(`[${siteName}] scrape error: ${error.message}`);
    return { ...run, scrapedSuccessfully: false, errorMessage: error.message };
  }

  console.log(`[${siteName}] done — ${run.newJobCount} new / ${run.seenJobIds.size} seen, `
    + `${run.boardsRead} boards read, ${run.unreadBoards.length} not fully read`);
  return { ...run, scrapedSuccessfully: run.boardsRead > 0, errorMessage: null };
}
