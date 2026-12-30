// FILE: src/Db/jobs/job-sighting-queries.js
// Recording that a crawl saw a job on its board.
//
// Known jobs are skipped by the processor and never rewritten, so without this
// nothing on the document says it is still listed. `lastSeenAt` is that record,
// and it is what the stale clean-up trusts.

import { col } from '../connection.js';
import { notifyChangedJobPages } from '../../services/seo/changed-job-pages-service.js';
import { NOT_ENGLISH_REASON } from './job-expiry-queries.js';
import { getListedDate } from '../../core/jobFacts/index.js';

const JOBS = 'jobs';
const SIGHTING_BATCH_SIZE = 500;

/**
 * Re-open the expired jobs in this batch: being on the board is proof they are
 * open. Admin-hidden jobs, and jobs closed because they are not in English, stay closed.
 */
async function reopenListedJobs(jobs, sightedJobs, seenAt) {
  const expiredJobs = await jobs
    .find({ ...sightedJobs, Status: 'expired', adminHiddenAt: null, expiredReason: { $ne: NOT_ENGLISH_REASON } }, { projection: { _id: 1 } })
    .toArray();
  if (expiredJobs.length === 0) return 0;

  const jobIds = expiredJobs.map((job) => job._id);
  const result = await jobs.updateMany(
    { _id: { $in: jobIds }, Status: 'expired', adminHiddenAt: null },
    {
      $set: { Status: 'active', resurrectedAt: seenAt },
      $unset: { expiredAt: '', expiredReason: '' },
    },
  );
  // The page goes from noindex back to a live job posting.
  await notifyChangedJobPages(jobIds, { Status: 'active', resurrectedAt: seenAt });
  return result.modifiedCount;
}

/**
 * Stamp lastSeenAt on every job a page listed, and re-open the expired ones.
 * Scoped by sourceSite, which native employer postings never have.
 *
 * @param {string} siteName
 * @param {string[]} jobIds JobIDs seen on the page
 * @returns {Promise<number>} jobs re-opened
 */
export async function recordJobSightings(siteName, jobIds, seenAt = new Date()) {
  const jobs = await col(JOBS);
  let reopenedCount = 0;
  for (let start = 0; start < jobIds.length; start += SIGHTING_BATCH_SIZE) {
    const sightedJobs = {
      sourceSite: siteName, JobID: { $in: jobIds.slice(start, start + SIGHTING_BATCH_SIZE) },
    };
    await jobs.updateMany(sightedJobs, { $set: { lastSeenAt: seenAt } });
    reopenedCount += await reopenListedJobs(jobs, sightedJobs, seenAt);
  }
  if (reopenedCount > 0) console.log(`[${siteName}] Re-opened ${reopenedCount} jobs that are listed again.`);
  return reopenedCount;
}

/**
 * Give known jobs the posted date they were saved without. Ashby and Greenhouse dates
 * were not read for a long time. A date that is already there is never replaced.
 *
 * @param {string} siteName
 * @param {Map<string, Date|null>} postedDates JobID → posted date, for one page
 * @returns {Promise<number>} jobs given a date
 */
export async function fillMissingPostedDates(siteName, postedDates) {
  const jobs = await col(JOBS);
  const datedJobIds = [...postedDates].filter(([, postedDate]) => postedDate && !Number.isNaN(new Date(postedDate).getTime())).map(([jobId]) => jobId);
  let filledCount = 0;
  for (let start = 0; start < datedJobIds.length; start += SIGHTING_BATCH_SIZE) {
    const undatedJobs = await jobs.find(
      { sourceSite: siteName, JobID: { $in: datedJobIds.slice(start, start + SIGHTING_BATCH_SIZE) }, PostedDate: null },
      { projection: { JobID: 1 } },
    ).toArray();
    if (undatedJobs.length === 0) continue;
    const result = await jobs.bulkWrite(undatedJobs.map(({ _id, JobID }) => {
      const PostedDate = new Date(postedDates.get(JobID));
      return { updateOne: { filter: { _id, PostedDate: null }, update: { $set: { PostedDate, listedAt: getListedDate({ PostedDate }) } } } };
    }), { ordered: false });
    filledCount += result.modifiedCount;
  }
  return filledCount;
}
