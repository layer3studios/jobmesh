// FILE: src/Db/jobs/crud.js
// Write-side operations for the jobs collection.

import { ObjectId } from 'mongodb';
import { notifyIndexNow } from '../../services/seo/indexnow-client.js';
import { col } from '../connection.js';
import { SITES_CONFIG } from '../../config.js';
import { createJobModel } from '../../models/shared/job-model.js';
import { cleanJobDescription } from '../../core/cleanJobDescription/index.js';
import { generateJobTags, getPlainTextForTagging } from '../../core/jobTags/index.js';

const JOBS = 'jobs';

/**
 * Load the set of existing JobIDs for every configured site. Runs the per-site
 * queries in parallel rather than serially.
 */
export async function loadAllExistingIDs() {
  const jobs = await col(JOBS);
  const map = new Map();
  await Promise.all(SITES_CONFIG.map(async (cfg) => {
    if (!cfg?.siteName) return;
    const docs = await jobs.find(
      { sourceSite: cfg.siteName },
      { projection: { JobID: 1 } },
    ).toArray();
    const ids = new Set(docs.map(d => d.JobID));
    map.set(cfg.siteName, ids);
    console.log(`[${cfg.siteName}] ${ids.size} existing jobs.`);
  }));
  return map;
}

/**
 * Bulk-upsert jobs. Dedupes by JobID within the input batch.
 * Re-runs description cleaning + autoTags before saving.
 */
export async function saveJobs(rawJobs) {
  if (!Array.isArray(rawJobs) || rawJobs.length === 0) return 0;
  const jobs = await col(JOBS);

  const seen = new Set();
  const deduped = [];
  for (const j of rawJobs) {
    if (!j?.JobID || seen.has(j.JobID)) continue;
    seen.add(j.JobID);
    deduped.push(j);
  }
  if (deduped.length === 0) return 0;

  const ops = deduped.map(input => {
    const job = { ...input };

    if (job.Description) {
      // DescriptionCleaned is NOT stored. It is cleanJobDescription(Description)
      // and nothing more, so storing it meant a third copy of the same text:
      // measured on live data, the four description fields were 95% of a 19 KB
      // job document, and this one was 30% of it on its own. The single-job
      // endpoint cleans on read instead (api/seeker/seeker-jobs-routes.js) —
      // one document, once, where the formatted body is actually rendered.
      // Description stays because it is the only copy that cannot be recomputed.
      job.DescriptionPlain = getPlainTextForTagging(job);
      const tags = generateJobTags(job);
      job.autoTags = tags;
      job.isEntryLevel = tags.isEntryLevel;
    }

    // Strip timestamps from $setOnInsert payload
    const { createdAt, updatedAt, scrapedAt, ...rest } = job;
    void createdAt; void updatedAt; void scrapedAt;

    const now = new Date();
    return {
      updateOne: {
        filter: { JobID: job.JobID },
        update: {
          $setOnInsert: {
            ...rest,
            createdAt: now,
            updatedAt: now,
            scrapedAt: now,
            lastSeenAt: now,
            // The feed's ordering key. A date sort advertises staleness: filter
            // to one skill and city, see that the newest match is three weeks
            // old, and a board with thousands of live jobs looks abandoned.
            //
            // It has to be a STORED key rather than no sort at all. Without a
            // stable sort Mongo's natural order can differ between the page-1
            // and page-2 queries, so the same job appears twice and another is
            // never shown — worse for a visitor than staleness. Assigned once
            // at insert, so paging is consistent for as long as the job lives,
            // while the order of the board as a whole still turns over as
            // inventory does (about 960 new jobs a day).
            shuffleKey: Math.random(),
          },
        },
        upsert: true,
      },
    };
  });

  const result = await jobs.bulkWrite(ops, { ordered: false });
  // New job pages → Bing/ChatGPT search right away (no-op without INDEXNOW_KEY).
  const newIds = Object.values(result.upsertedIds ?? {});
  if (newIds.length) notifyIndexNow(newIds.map((id) => `/jobs/${id}`));
  return (result.upsertedCount || 0) + (result.modifiedCount || 0);
}

/** Delete a single job by ObjectId. Throws if id is not a valid ObjectId. */
export async function deleteJobById(id) {
  const jobs = await col(JOBS);
  const oid = id instanceof ObjectId ? id : new ObjectId(id);
  return jobs.deleteOne({ _id: oid });
}

/**
 * Admin-only: insert a manually curated job. Throws if required fields are
 * missing or if the ApplicationURL already exists.
 */
export async function addCuratedJob(data) {
  if (!data.JobTitle || !data.ApplicationURL || !data.Company) {
    throw new Error('Job Title, URL, and Company are required.');
  }
  const jobs = await col(JOBS);
  const exists = await jobs.findOne({ ApplicationURL: data.ApplicationURL });
  if (exists) throw new Error('This Application URL already exists in the database.');

  const jobToSave = createJobModel({
    JobID: `curated-${Date.now()}`,
    JobTitle: data.JobTitle,
    ApplicationURL: data.ApplicationURL,
    Company: data.Company,
    Location: data.Location,
    Department: data.Department,
    Description: data.Description || `Manually curated: ${data.JobTitle}`,
    PostedDate: data.PostedDate || new Date().toISOString(),
    ContractType: data.ContractType,
    ExperienceLevel: data.ExperienceLevel,
    isManual: true,
    Status: 'active',
  }, 'Curated');

  await saveJobs([jobToSave]);
  return jobToSave;
}
