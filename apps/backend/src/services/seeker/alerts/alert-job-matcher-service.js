// FILE: src/services/seeker/alerts/alert-job-matcher-service.js
// Finds the recent jobs one saved search matches. Mongo narrows the field with the
// same query the job board uses; the exact rules then run here, because the board's
// text search matches ANY word ("software engineer" also finds "sales engineer"),
// which is fine for a ranked page and wrong for an email.

import { col } from '../../../Db/connection.js';
import { buildJobsQuery } from '../../../Db/jobs/jobs-query-builder.js';
import {
  JOB_FACTS_PROJECTION, buildCountryClause, readJobCountryCodes, readOpportunityType,
} from '../../shared/job-facts-adapter.js';

/** A job older than this is never "new", which also bounds the sent-jobs ledger. */
export const NEW_JOB_WINDOW_DAYS = 14;
const MAXIMUM_CANDIDATES = 500;
const DAY_MILLISECONDS = 86_400_000;
const PLAIN_JOB_TYPE = 'job';

export const ALERT_JOB_PROJECTION = Object.freeze({
  ...JOB_FACTS_PROJECTION,
  Company: 1, Department: 1, PostedDate: 1, createdAt: 1, Status: 1,
  SalaryMin: 1, SalaryMax: 1, SalaryCurrency: 1, SalaryInterval: 1,
});

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-word match that also accepts common endings: "intern" finds "internship". */
function buildWordMatcher(word) {
  const singular = word.length > 4 && /[^s]s$/.test(word) ? word.slice(0, -1) : word;
  const endings = /^[a-z]{4,}$/.test(singular) ? '(?:s|es|ing|ed|er|ers|ship|ships)?' : '';
  return new RegExp(`(^|[^a-z0-9+#])${escapeRegex(singular)}${endings}($|[^a-z0-9+#])`, 'i');
}

/** "react developer, node" means (react AND developer) OR node. */
export function buildKeywordMatcher(keywords) {
  if (!keywords) return () => true;
  const alternatives = keywords.split(',')
    .map((phrase) => phrase.trim().split(/\s+/).filter(Boolean).map(buildWordMatcher))
    .filter((matchers) => matchers.length > 0);
  return (job) => {
    const text = [job.JobTitle, job.Company, job.Department, ...(job.autoTags?.techStack ?? [])]
      .filter(Boolean).join(' | ');
    return alternatives.some((matchers) => matchers.every((matcher) => matcher.test(text)));
  };
}

/** The rules Mongo cannot apply on its own. */
export function buildJobMatcher(criteria) {
  const matchesKeywords = buildKeywordMatcher(criteria.keywords);
  return (job) => {
    if (!matchesKeywords(job)) return false;
    if (criteria.countryCode && !readJobCountryCodes(job).includes(criteria.countryCode)) return false;
    if (criteria.opportunityType) {
      // Older jobs carry no type; an ordinary job is what an untyped one is.
      const opportunityType = readOpportunityType(job) ?? PLAIN_JOB_TYPE;
      if (opportunityType !== criteria.opportunityType) return false;
    }
    return true;
  };
}

/** Quotes and minus signs are operators in Mongo text search; users mean them literally. */
const toSearchText = (keywords) => keywords?.replace(/["\-,]/g, ' ').replace(/\s+/g, ' ').trim() || null;

/** Matching jobs first seen inside the window, newest first. */
export async function findNewJobsForCriteria(criteria, { now = new Date(), limit = MAXIMUM_CANDIDATES } = {}) {
  const jobs = await col('jobs');
  const boardQuery = buildJobsQuery({
    workplace: criteria.workMode,
    entryLevel: criteria.isEntryLevelOnly || null,
    searchFilter: toSearchText(criteria.keywords),
    locations: criteria.city ? [criteria.city] : [],
  });
  const firstSeenAfter = new Date(now.getTime() - NEW_JOB_WINDOW_DAYS * DAY_MILLISECONDS);
  const clauses = [{ createdAt: { $gte: firstSeenAfter } }, boardQuery];
  if (criteria.countryCode) clauses.push(buildCountryClause(criteria.countryCode));
  const candidates = await jobs
    .find({ $and: clauses }, { projection: ALERT_JOB_PROJECTION })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .toArray();
  return candidates.filter(buildJobMatcher(criteria));
}
