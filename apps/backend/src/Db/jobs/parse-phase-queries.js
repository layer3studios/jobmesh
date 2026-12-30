// FILE: src/Db/jobs/parse-phase-queries.js
// The read behind the scraper's parse phase: one scraped job, and only the fields
// the description reader needs.

import { col } from '../connection.js';

const PARSE_FIELDS = { JobID: 1, JobTitle: 1, Company: 1, Description: 1, parsedRequirements: 1 };

/** One scraped job by its JobID, or null. Native postings are never returned. */
export async function findJobForParsing(jobId) {
  const jobs = await col('jobs');
  return jobs.findOne({ JobID: jobId, sourceSite: { $exists: true } }, { projection: PARSE_FIELDS });
}
