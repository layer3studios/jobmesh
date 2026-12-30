// FILE: src/Db/jobs/queries.js
// Read-side queries for the jobs collection. All return JSON-safe shapes.

import { ObjectId } from 'mongodb';
import { col } from '../connection.js';
import { buildJobsQuery, hasTextSearch, NOT_ADMIN_HIDDEN } from './jobs-query-builder.js';
import { FEED_PROJECTION, clampFeedLimit } from './jobs-feed-projection.js';

const JOBS = 'jobs';

export { NOT_ADMIN_HIDDEN };
export { getJobFacets } from './job-facet-queries.js';

// The active-company list only changes when the scraper runs — no reason to
// recompute a distinct() on every feed request.
const COMPANIES_TTL_MS = 10 * 60 * 1000;
let companiesCache = { value: null, at: 0 };

async function getActiveCompaniesCached(jobs) {
  const now = Date.now();
  if (companiesCache.value && now - companiesCache.at < COMPANIES_TTL_MS) {
    return companiesCache.value;
  }
  const value = await jobs.distinct('Company', { Status: 'active', ...NOT_ADMIN_HIDDEN });
  companiesCache = { value, at: now };
  return value;
}

/**
 * The feed's orders. _id makes each one total: without it, jobs that share a date could
 * change places between two pages, showing one twice and another never.
 */
export const FEED_SORTS = {
  newest: { listedAt: -1, _id: -1 },
  'entry-level': { entryLevelRank: 1, listedAt: -1, _id: -1 },
  relevance: { _searchScore: { $meta: 'textScore' }, listedAt: -1, _id: -1 },
};

/**
 * One page of the job feed, filtered and sorted by the database across all jobs.
 *
 * @param {object} options
 * @param {object} [options.filters] see buildJobsQuery
 * @param {'newest'|'entry-level'|'relevance'} [options.sort] relevance needs a text search
 * @returns {{ jobs, totalJobs, totalPages, currentPage, companies }}
 */
export async function getJobsPaginated({ page = 1, limit = 50, sort = 'newest', filters = {} } = {}) {
  const jobs = await col(JOBS);
  // Clamped here rather than only at the route, so no caller can ask this
  // function for the whole collection.
  const safeLimit = clampFeedLimit(limit);
  const currentPage = Math.max(1, page);
  const query = buildJobsQuery(filters);

  // $text ORs its words, so "software engineer" also matches a job with only one of them.
  const isByRelevance = sort === 'relevance' && hasTextSearch(query);
  const projection = isByRelevance ? { ...FEED_PROJECTION, _searchScore: { $meta: 'textScore' } } : FEED_PROJECTION;
  const order = isByRelevance ? FEED_SORTS.relevance : FEED_SORTS[sort === 'relevance' ? 'newest' : sort];

  const [totalJobs, rows, companies] = await Promise.all([
    jobs.countDocuments(query),
    jobs.find(query).project(projection).sort(order).skip((currentPage - 1) * safeLimit).limit(safeLimit).toArray(),
    getActiveCompaniesCached(jobs),
  ]);

  return {
    jobs: rows.map(({ _searchScore, ...job }) => job), // the score is a sort key, not a field of a job
    totalJobs,
    totalPages: Math.max(1, Math.ceil(totalJobs / safeLimit)),
    currentPage,
    companies,
  };
}

/** Return up to 50 jobs for any list view that needs a simple paginated dump. */
export async function getAllJobs(page = 1, limit = 50) {
  const jobs = await col(JOBS);
  const skip = (Math.max(1, page) - 1) * limit;
  const [total, results] = await Promise.all([
    jobs.countDocuments(),
    jobs.find({}).sort({ PostedDate: -1, createdAt: -1 }).skip(skip).limit(limit).toArray(),
  ]);
  return {
    jobs: results,
    totalJobs: total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    currentPage: page,
  };
}

/** Return the 9 freshest active jobs for the unauthenticated landing page. */
export async function getPublicBaitJobs() {
  const jobs = await col(JOBS);
  return jobs.find({ Status: 'active', ...NOT_ADMIN_HIDDEN })
    .sort({ listedAt: -1, _id: -1 })
    .limit(9)
    .project({
      JobTitle: 1, Company: 1, Location: 1, Department: 1,
      PostedDate: 1, ApplicationURL: 1,
    })
    .toArray();
}

/** Fetch a single job by its Mongo ObjectId string. */
export async function findJobById(id) {
  if (!ObjectId.isValid(id)) return null;
  const jobs = await col(JOBS);
  return jobs.findOne({ _id: new ObjectId(id), ...NOT_ADMIN_HIDDEN });
}
