// FILE: src/services/mcp/mcp-job-service.js
// What the public MCP tools answer: short lists with a JobMesh link on every item.
// Answers are small on purpose, because they are read into someone's AI conversation.

import { col } from '../../Db/connection.js';
import { getCompanyDirectoryStats } from '../../Db/companies/directory.js';
import { FIRST_SEEN_INDEX, readWithIndex } from '../../Db/jobs/job-index-choice.js';
import { canRankByRelevance, readRanked } from '../../Db/jobs/job-text-ranking.js';
import { hasTextSearch } from '../../Db/jobs/jobs-query-builder.js';
import { slugify as slugifyCompanyName } from '../../models/employer/company-slug-helpers.js';
import { buildJobUrl, buildWebsiteUrl, toSingleLine } from '../email/templates/job-item-helpers.js';
import { createBoundedCache } from '../shared/bounded-cache.js';
import { toCompanyKey } from '../../core/company-key-helpers.js';
import { getCompanyProfile } from '../explore/company-profile-service.js';
import { buildJobSearchQuery, JOB_FACTS_PROJECTION, readJobFacts } from '../shared/job-facts-adapter.js';
import { loadJobSummary } from '../shared/job-summary-helpers.js';

const SEARCH_TIMEOUT_MILLISECONDS = 5000;
const MAXIMUM_DESCRIPTION_LENGTH = 3500;
const MAXIMUM_HIRING_EMAILS = 3;
const COMPANIES_CACHE_KEY = 'companies';
/** Counting every company reads all active jobs, so the answer is kept ten minutes. */
const companyCache = createBoundedCache({ ttlMilliseconds: 10 * 60_000, maxEntries: 1 });

const toIsoDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null;
};

/** The facts as every tool names them. Null: the posting does not say. */
const toFactFields = (facts) => ({
  countryCodes: facts.countryCodes, workMode: facts.workMode, type: facts.opportunityType,
  isEntryLevel: facts.isEntryLevel, offersVisa: facts.offersVisa, whoCanApply: facts.whoCanApply,
  closesOn: toIsoDate(facts.closesAt),
});

function toJobItem(job) {
  return {
    id: job._id.toString(),
    title: toSingleLine(job.JobTitle),
    company: toSingleLine(job.Company, 80),
    location: job.Location ? toSingleLine(job.Location, 80) : null,
    ...toFactFields(readJobFacts(job)),
    postedOn: toIsoDate(job.PostedDate),
    url: buildJobUrl(job._id),
  };
}

const toSearchText = (keywords) => keywords?.replace(/["-]/g, ' ').replace(/\s+/g, ' ').trim() || null;

/** One page of open jobs, best match first when there are keywords, else newest. */
export async function searchJobs({ keywords, page, limit, ...filters }) {
  const query = buildJobSearchQuery({ ...filters, searchText: toSearchText(keywords) });
  const collection = await col('jobs');
  const isRanked = await canRankByRelevance(collection, query);
  const relevance = { relevance: { $meta: 'textScore' } };
  // One extra row says whether there is a next page, without counting them all.
  const readPage = (options) => collection
    .find(query, {
      ...options,
      projection: { ...JOB_FACTS_PROJECTION, Company: 1, PostedDate: 1, createdAt: 1, ...(isRanked ? relevance : {}) },
      maxTimeMS: SEARCH_TIMEOUT_MILLISECONDS,
    })
    .sort(isRanked ? { ...relevance, createdAt: -1, _id: -1 } : { createdAt: -1, _id: -1 })
    .skip((page - 1) * limit).limit(limit + 1).toArray();
  const jobs = isRanked ? await readRanked(readPage) : await readWithIndex(hasTextSearch(query) ? null : FIRST_SEEN_INDEX, readPage);
  return { jobs: jobs.slice(0, limit).map(toJobItem), page, hasMore: jobs.length > limit };
}

/** Addresses the company published for applicants, each with the page it was read on. */
async function listHiringEmails(companyName) {
  const companyKey = companyName ? toCompanyKey(companyName) : null;
  const profile = companyKey ? await getCompanyProfile(companyKey) : null;
  return (profile?.hiringEmails ?? []).slice(0, MAXIMUM_HIRING_EMAILS).map(({ email, sourceUrl }) => ({ email, sourceUrl }));
}

/** One job. "Not stated" stays null, so an assistant does not report it as a no. */
export async function readJob(jobId) {
  const job = await loadJobSummary(jobId);
  const isShortened = job.descriptionText.length > MAXIMUM_DESCRIPTION_LENGTH;
  return {
    id: job.id, title: toSingleLine(job.title), isOpen: job.isOpen, company: job.company, location: job.location,
    ...toFactFields(job.facts), isRemote: job.facts.isRemote,
    visaQuote: job.facts.visaQuote, whoCanApplyQuote: job.facts.whoCanApplyQuote, entryLevelQuote: job.facts.entryLevelQuote,
    hiringEmails: await listHiringEmails(job.company),
    skills: job.requiredSkills.slice(0, 20), minimumExperienceYears: job.minimumExperienceYears,
    education: job.requiredEducation,
    description: job.descriptionText.slice(0, MAXIMUM_DESCRIPTION_LENGTH), isDescriptionShortened: isShortened,
    url: buildJobUrl(job.id),
  };
}

async function loadCompanies() {
  const cached = companyCache.get(COMPANIES_CACHE_KEY);
  if (cached) return cached;
  const companies = (await getCompanyDirectoryStats()).filter((company) => company.openRoles > 0);
  if (companies.length > 0) companyCache.set(COMPANIES_CACHE_KEY, companies);
  return companies;
}

/** Companies with open jobs, most jobs first. */
export async function listCompanies({ nameContains, page, limit }) {
  const search = nameContains?.trim().toLowerCase();
  const matches = (await loadCompanies())
    .filter((company) => !search || company.companyName.toLowerCase().includes(search));
  const start = (page - 1) * limit;
  return {
    companies: matches.slice(start, start + limit).map((company) => ({
      name: toSingleLine(company.companyName, 80), openJobs: company.openRoles, cities: company.cities,
      url: buildWebsiteUrl(`/company/${slugifyCompanyName(company.companyName)}`),
    })),
    page, hasMore: matches.length > start + limit,
  };
}
