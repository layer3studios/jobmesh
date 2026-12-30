import { sleep } from '../utils.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { workableExtractors } from './workable-extractors.js';

// ─── Pagination & Fetching ────────────────────────────────────────────────
// The old per-company API (www.workable.com/api/accounts/{slug}) is unreliable
// — it returns 302s, 404s, and needs proxy workarounds for datacenter IPs.
//
// The working API is jobs.workable.com/api/v1/jobs which is a search/aggregator
// endpoint. We query it with location=India to get ALL Workable India jobs
// in one go, paginated via nextPageToken. No slugs, no proxy needed.
// ───────────────────────────────────────────────────────────────────────────

const API_BASE = 'https://jobs.workable.com/api/v1/jobs';
const MAX_PAGES = 20;
const PAGE_DELAY_MILLISECONDS = 500;
const REQUEST_TIMEOUT_MILLISECONDS = 20_000;

// Indian cities for location filtering
const INDIAN_CITIES = [
    'bangalore', 'bengaluru', 'mumbai', 'delhi', 'new delhi',
    'hyderabad', 'pune', 'chennai', 'noida', 'gurgaon', 'gurugram',
    'kolkata', 'ahmedabad', 'jaipur', 'lucknow', 'chandigarh',
    'indore', 'nagpur', 'coimbatore', 'kochi', 'cochin',
    'thiruvananthapuram', 'trivandrum', 'visakhapatnam', 'vizag',
    'bhubaneswar', 'mangalore', 'mysore', 'mysuru', 'vadodara',
    'surat', 'patna', 'ranchi', 'guwahati', 'bhopal',
];

function hasIndiaLocation(job) {
    // Check country name
    const country = (job.location?.countryName || '').toLowerCase();
    if (country === 'india') return true;

    // Check city against known Indian cities
    const city = (job.location?.city || '').toLowerCase();
    if (INDIAN_CITIES.some(c => city.includes(c))) return true;

    // Check locations array (full location strings like "Bangalore, Karnataka, India")
    if (Array.isArray(job.locations)) {
        for (const loc of job.locations) {
            const lower = loc.toLowerCase();
            if (lower.includes('india') || INDIAN_CITIES.some(c => lower.includes(c))) return true;
        }
    }

    return false;
}

const REQUEST_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'application/json',
};

// Where the current run has got to. Offset 0 always starts a new search, so a
// token left over from yesterday, or from a run that failed, is never reused.
const searchPosition = { nextPageToken: null, pagesRead: 0 };

async function fetchSearchPage(pageIndex) {
    if (pageIndex > 0) await sleep(PAGE_DELAY_MILLISECONDS);
    const pageToken = pageIndex === 0 ? null : searchPosition.nextPageToken;
    // Cleared before the request: if it fails there is no token to continue from,
    // and getTotal ends the run instead of restarting the search.
    searchPosition.nextPageToken = null;
    searchPosition.pagesRead = pageIndex + 1;

    const parameters = new URLSearchParams({ location: 'India' });
    if (pageToken) parameters.set('pageToken', pageToken);
    const searchPage = await requestBoard(`${API_BASE}?${parameters}`, {
        headers: REQUEST_HEADERS,
        timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS,
    });
    const jobs = assertJobList(searchPage?.jobs, 'jobs');
    if (jobs.length > 0) searchPosition.nextPageToken = searchPage.nextPageToken || null;

    // Double-check India location (the API's location filter is fuzzy)
    const indiaJobs = jobs.filter(hasIndiaLocation);
    console.log(`[Workable] Page ${pageIndex + 1}: ${indiaJobs.length} India jobs (${jobs.length} raw)`);
    const isCutShort = pageIndex + 1 >= MAX_PAGES && searchPosition.nextPageToken !== null;
    return { jobs: indiaJobs, readError: isCutShort ? `stopped after ${MAX_PAGES} pages` : null };
}

export const workableConfig = {
    siteName: 'Workable Jobs',
    needsDescriptionScraping: false, // description comes from the API response

    // One engine page = one page of the search, saved before the next is requested.
    limit: 1,
    ignoreLengthCheck: true,
    getTotal: () => Math.min(searchPosition.pagesRead + (searchPosition.nextPageToken ? 1 : 0), MAX_PAGES),
    fetchPage: fetchSearchPage,
    getJobs: (searchPage) => searchPage.jobs,
    // One search covers every company, so a missing page could hide any saved job.
    describeBoard: (pageIndex) => ({
        name: `search page ${pageIndex + 1}`, savedJobField: 'JobID', savedJobPrefix: 'workable_',
    }),

    // ─── Field extractors ─────────────────────────────────────────────────
    // The jobs.workable.com API returns objects with this shape:
    //   { id, title, state, description, employmentType, benefitsSection,
    //     requirementsSection, url, language, locations, location { city,
    //     subregion, countryName }, created, updated, company { id, title,
    //     website, image, description, url }, workplace, department }

    // Field readers live in workable-extractors.js; spread here so the exported
    // config keeps the exact shape scraperEngine already reads.
    ...workableExtractors,
};
