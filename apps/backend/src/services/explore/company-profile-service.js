// FILE: src/services/explore/company-profile-service.js
// Everything we know about one company: its open jobs, whether it is hiring more, its YC
// entry, its funding rounds and its published hiring addresses.

import { summarizeOpenJobs, findCompanySources, countNewJobsByWeek } from '../../Db/explore/company-jobs-queries.js';
import { findYcCompaniesByKey } from '../../models/explore/yc-company-model.js';
import { findFundingRounds } from '../../models/explore/funded-startup-model.js';
import { findHiringEmails } from '../../models/explore/hiring-email-model.js';
import { getCountryName } from '../../core/location/country-names.js';
import { createBoundedCache } from '../shared/bounded-cache.js';
import { describeHiringTrend, getTrendStart } from './hiring-trend.js';

const CACHE_MILLISECONDS = 30 * 60_000;
/** The key comes from the address bar, so the cache must not grow with it. */
const MAXIMUM_CACHED_COMPANIES = 300;
const cache = createBoundedCache({ ttlMilliseconds: CACHE_MILLISECONDS, maxEntries: MAXIMUM_CACHED_COMPANIES });
export const clearCompanyProfileCache = () => cache.clear();

const isFromBoard = (source, board) => source.sourceSite === board.sourceSite
  && String(source[board.savedJobField] ?? '').startsWith(board.savedJobPrefix);

/**
 * The YC company behind these jobs. A shared name is not enough: YC's Cohere is not the
 * Cohere whose jobs we list. With jobs, one must come from a board matched to the YC
 * company; without jobs, the name must be the only one of its kind.
 */
function pickYcCompany(ycCompanies, sources) {
  if (sources.length === 0) return ycCompanies.length === 1 ? ycCompanies[0] : null;
  return ycCompanies.find(({ boards = [] }) => boards.some((board) => sources.some((source) => isFromBoard(source, board)))) ?? null;
}

const toCounts = (rows, name, describe = () => ({})) => rows.map(({ _id, openJobs }) => ({ [name]: _id, ...describe(_id), openJobs }));

function toYcFacts({ slug, name, ycUrl, website, oneLiner, batch, status, stage, industry, teamSize, locations, isHiring }) {
  return { slug, name, ycUrl, website, oneLiner, batch, status, stage, industry, teamSize, locations, isHiring };
}

/** The profile, or null when nothing is known about the company. */
export async function getCompanyProfile(companyKey, now = new Date()) {
  const cached = cache.get(companyKey);
  if (cached) return cached;

  const [sources, ycCompanies, fundingRounds] = await Promise.all([
    findCompanySources(companyKey), findYcCompaniesByKey(companyKey), findFundingRounds(companyKey),
  ]);
  const yc = pickYcCompany(ycCompanies, sources);
  if (sources.length === 0 && !yc && fundingRounds.length === 0) return null;

  const [jobs, newJobsByWeek, hiringEmails] = await Promise.all([
    summarizeOpenJobs(companyKey), countNewJobsByWeek(companyKey, getTrendStart(now), now), findHiringEmails(companyKey, yc?.slug),
  ]);
  const watchedDates = sources.map((source) => source.watchedSince).filter(Boolean);
  const watchedSince = watchedDates.length > 0 ? new Date(Math.min(...watchedDates)) : null;
  const profile = {
    companyKey,
    companyName: sources[0]?.companyName ?? yc?.name ?? fundingRounds[0].companyName,
    ...jobs.counts,
    countries: toCounts(jobs.countries, 'countryCode', (code) => ({ name: getCountryName(code) })),
    cities: toCounts(jobs.cities, 'city'),
    opportunityTypes: toCounts(jobs.opportunityTypes, 'opportunityType'),
    latestJobs: jobs.latestJobs,
    hiringTrend: describeHiringTrend(newJobsByWeek, watchedSince, now),
    yc: yc && toYcFacts(yc),
    fundingRounds,
    hiringEmails,
  };
  cache.set(companyKey, profile);
  return profile;
}
