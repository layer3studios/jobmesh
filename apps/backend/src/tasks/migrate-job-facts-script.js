// FILE: src/tasks/migrate-job-facts-script.js
// Gives the jobs already in the database the facts new jobs are saved with: country,
// city, work mode, who can apply, visa, entry-level, type, pay and the sort date.
//
//   node src/tasks/migrate-job-facts-script.js --dry-run     counts, changes nothing
//   node src/tasks/migrate-job-facts-script.js               writes
//   …  --all               also jobs that already have the current facts
//   …  --refetch-places    ask Workable for the real place of jobs saved as "published"
//
// SAFE TO REPEAT AND TO STOP. A job is done once its factsVersion is current, so a
// second run only takes what is left. Run it just BEFORE the new version is deployed
// (the old one ignores these fields) and once more after, for jobs saved in between.
//
// It only adds fields, with one exception: open jobs that are not in English are closed
// the way the scraper closes a job (Status 'expired', with the reason), never deleted.
// Employer postings share this collection and are not touched: they have no sourceSite.

import { col, closeDb } from '../Db/connection.js';
import { NOT_ENGLISH_REASON } from '../Db/jobs/job-expiry-queries.js';
import { readJobFacts, FACTS_VERSION } from '../core/jobFacts/index.js';
import { isEnglishPosting } from '../core/jobFacts/language.js';
import { toSentences } from '../core/jobFacts/posting-text.js';
import { requestBoardWithRetry } from '../core/board-retry-helpers.js';
import { readWorkableLocations } from '../CompanyConfig/workable-extractors.js';
import { normalizeWorkMode } from '../core/processor/mappers/mapper-helpers.js';
import { sleep } from '../utils.js';

const BATCH_SIZE = 200;
const REFETCH_DELAY_MILLISECONDS = 300;
const WORKABLE_JOB_URL = 'https://jobs.workable.com/api/v1/jobs';
/** A job that still needs its place looked up. It is taken again by the next run. */
const UNFINISHED_VERSION = 0;
const COUNTED_FACTS = ['countryCode', 'workMode', 'applyScope', 'visaSponsorship', 'entryLevel', 'opportunityType', 'payCurrency'];

/** The old Workable mapper read the publishing state as the place. */
const hasBrokenLocation = (job) => job.sourceSite === 'Workable Jobs'
  && (job.Location === 'published' || job.factsVersion === UNFINISHED_VERSION);

/** The job's real place and work mode from Workable, or null when the job is gone. */
async function refetchWorkablePlace(job) {
  await sleep(REFETCH_DELAY_MILLISECONDS);
  const id = String(job.JobID).replace(/^workable_/, '');
  const listedJob = await requestBoardWithRetry(`${WORKABLE_JOB_URL}/${encodeURIComponent(id)}`, { headers: { Accept: 'application/json' } });
  if (!listedJob) return null;
  const locations = readWorkableLocations(listedJob);
  return { Location: locations[0] ?? 'N/A', AllLocations: locations, WorkplaceType: normalizeWorkMode(listedJob.workplace) };
}

/** What to write for one job: its facts, and what had to be repaired first. */
async function buildUpdate(job, { shouldRefetchPlaces }, summary) {
  const repaired = {};
  let isPlaceMissing = false;
  if (hasBrokenLocation(job)) {
    Object.assign(repaired, { Location: 'N/A', AllLocations: [] });
    if (shouldRefetchPlaces) {
      const place = await refetchWorkablePlace(job).catch(() => undefined); // null: the job is gone
      if (place) Object.assign(repaired, place);
      isPlaceMissing = place === undefined;
      if (!isPlaceMissing) summary[place ? 'placesRefetched' : 'placesGone'] += 1;
    } else isPlaceMissing = true;
    if (isPlaceMissing) summary.placesMissing += 1;
  }
  const currentJob = { ...job, ...repaired };
  const fields = { ...repaired, ...readJobFacts(currentJob) };
  if (isPlaceMissing) fields.factsVersion = UNFINISHED_VERSION;
  const isEnglish = isEnglishPosting(job.JobTitle, toSentences(job.Description).join(' '), job.sourceLanguage);
  if (!isEnglish && job.Status === 'active') {
    summary.closedNotEnglish += 1;
    Object.assign(fields, { Status: 'expired', expiredAt: new Date(), expiredReason: NOT_ENGLISH_REASON });
  }
  return fields;
}

function countFacts(summary, fields) {
  for (const name of COUNTED_FACTS) {
    const value = fields[name] ?? 'none';
    summary.facts[name] ??= {};
    summary.facts[name][value] = (summary.facts[name][value] ?? 0) + 1;
  }
}

/**
 * @param {object} [options]
 * @param {boolean} [options.isDryRun] read and count, write nothing
 * @param {boolean} [options.shouldRedoAll]
 * @param {boolean} [options.shouldRefetchPlaces] never done in a dry run
 */
export async function migrateJobFacts({ isDryRun = false, shouldRedoAll = false, shouldRefetchPlaces = false } = {}) {
  const jobs = await col('jobs');
  const query = { sourceSite: { $exists: true }, ...(!shouldRedoAll && { factsVersion: { $ne: FACTS_VERSION } }) };
  const summary = { read: 0, updated: 0, closedNotEnglish: 0, placesMissing: 0, placesRefetched: 0, placesGone: 0, facts: {} };
  let operations = [];

  const writeBatch = async () => {
    if (operations.length > 0 && !isDryRun) {
      const result = await jobs.bulkWrite(operations, { ordered: false });
      summary.updated += result.modifiedCount;
    }
    operations = [];
    console.log(`[migrate-job-facts] ${summary.read} read, ${summary.updated} updated`);
  };

  // One batch in memory at a time. Sorting on _id keeps the walk steady while it writes.
  const cursor = jobs.find(query, { projection: { DescriptionPlain: 0, DescriptionCleaned: 0, autoTags: 0 } })
    .sort({ _id: 1 }).batchSize(BATCH_SIZE);
  for await (const job of cursor) {
    const fields = await buildUpdate(job, { shouldRefetchPlaces: shouldRefetchPlaces && !isDryRun }, summary);
    countFacts(summary, fields);
    summary.read += 1;
    // Status is checked again: an admin may have changed the job since it was read.
    operations.push({ updateOne: { filter: { _id: job._id, Status: job.Status }, update: { $set: fields } } });
    if (operations.length >= BATCH_SIZE) await writeBatch();
  }
  await writeBatch();
  return summary;
}

if (process.argv[1]?.endsWith('migrate-job-facts-script.js')) {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`[migrate-job-facts] ${isDryRun ? 'DRY RUN, nothing is written' : 'writing'}`);
  migrateJobFacts({
    isDryRun, shouldRedoAll: process.argv.includes('--all'), shouldRefetchPlaces: process.argv.includes('--refetch-places'),
  })
    .then((summary) => console.log(JSON.stringify(summary, null, 2)))
    .catch((error) => { console.error(`[migrate-job-facts] failed: ${error.message}`); process.exitCode = 1; })
    .finally(closeDb);
}
