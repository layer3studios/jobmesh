import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companySiteNames } from './lever-companies.js';
import { hasIndiaLocation } from './lever-location-filter.js';
import { leverExtractors } from './lever-extractors.js';

const LEVER_BASE_URL = 'https://api.lever.co/v0/postings';
const REQUEST_TIMEOUT_MILLISECONDS = 15_000;

/** One company's India jobs, or null when the slug no longer exists. */
async function readLeverBoard(siteName) {
  const postings = await requestBoard(`${LEVER_BASE_URL}/${siteName}?mode=json`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS,
  });
  if (!postings) return null;
  const jobs = assertJobList(postings, 'postings');
  const indiaJobs = jobs.filter(hasIndiaLocation);
  if (indiaJobs.length > 0) {
    console.log(`[Lever] ${siteName}: ${indiaJobs.length} matching jobs (${jobs.length} total)`);
  }
  return indiaJobs;
}

const leverConfig = {
  siteName: 'Lever Jobs',
  needsSession: false,
  baseUrl: LEVER_BASE_URL,

  ...createCompanyPages({
    companies: companySiteNames,
    readCompany: readLeverBoard,
    // Lever JobIDs carry no company, but the link a visitor clicks does.
    describeBoard: (siteName) => ({
      name: siteName, savedJobField: 'ApplicationURL', savedJobPrefix: `https://jobs.lever.co/${siteName}/`,
    }),
  }),

  // Field readers live in lever-extractors.js; spread here so the exported config
  // keeps the exact shape scraperEngine reads.
  ...leverExtractors,
};

export { leverConfig };
