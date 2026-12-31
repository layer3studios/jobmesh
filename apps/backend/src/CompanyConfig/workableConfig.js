// FILE: src/CompanyConfig/workableConfig.js
// Workable, through its public job search (jobs.workable.com/api/v1/jobs). One
// search per target country covers every company, so there are no company slugs.
//
// The search is asked for RECENT jobs only. A country can hold 70,000 jobs at 20 per
// request, so reading everything daily is not possible. A job missing from the
// answer is therefore older, not closed: listsRecentJobsOnly tells the clean-up so,
// and the daily liveness check is what closes Workable jobs.

import { sleep } from '../utils.js';
import { assertJobList } from '../core/board-request-helpers.js';
import { requestBoardWithRetry } from '../core/board-retry-helpers.js';
import { ENABLED_COUNTRIES, hasTargetLocation } from '../core/target-countries.js';
import { getCountryName } from '../core/location/country-names.js';
import { workableExtractors, readWorkableLocations } from './workable-extractors.js';

const API_BASE = 'https://jobs.workable.com/api/v1/jobs';
const RECENT_DAYS = 14;
const MAXIMUM_PAGES_PER_COUNTRY = 100; // 2,000 jobs
const PAGE_DELAY_MILLISECONDS = 500;
const REQUEST_TIMEOUT_MILLISECONDS = 20_000;

const REQUEST_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'application/json',
};

/**
 * Pages through one search per country. The engine asks for page 0, 1, 2…; page 0
 * always starts over, so a token left by yesterday's run is never reused.
 */
export function createCountrySearch(countryCodes = ENABLED_COUNTRIES) {
    const position = { countryIndex: 0, countryPage: 0, nextPageToken: null, pagesRead: 0 };

    const moveToNextCountry = () => {
        Object.assign(position, { countryIndex: position.countryIndex + 1, countryPage: 0, nextPageToken: null });
    };

    async function fetchPage(pageIndex) {
        if (pageIndex === 0) Object.assign(position, { countryIndex: 0, countryPage: 0, nextPageToken: null });
        else await sleep(PAGE_DELAY_MILLISECONDS);
        position.pagesRead = pageIndex + 1;

        const countryName = getCountryName(countryCodes[position.countryIndex]);
        const parameters = new URLSearchParams({ location: countryName, day_range: RECENT_DAYS });
        if (position.nextPageToken) parameters.set('pageToken', position.nextPageToken);

        let searchPage;
        try {
            searchPage = await requestBoardWithRetry(`${API_BASE}?${parameters}`, {
                headers: REQUEST_HEADERS, timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS,
            });
            assertJobList(searchPage?.jobs, 'jobs');
        } catch (error) {
            moveToNextCountry(); // without this page there is no token to continue from
            throw error;
        }

        // The search matches places loosely, so check each job again.
        const jobs = searchPage.jobs.filter((job) => hasTargetLocation(readWorkableLocations(job), countryCodes));
        console.log(`[Workable] ${countryName} page ${position.countryPage + 1}: ${jobs.length} jobs (${searchPage.jobs.length} raw)`);

        const nextPageToken = searchPage.jobs.length > 0 ? searchPage.nextPageToken || null : null;
        const isCutShort = nextPageToken !== null && position.countryPage + 1 >= MAXIMUM_PAGES_PER_COUNTRY;
        if (nextPageToken && !isCutShort) {
            Object.assign(position, { nextPageToken, countryPage: position.countryPage + 1 });
        } else moveToNextCountry();
        return { jobs, readError: isCutShort ? `${countryName} stopped after ${MAXIMUM_PAGES_PER_COUNTRY} pages` : null };
    }

    return {
        fetchPage,
        getTotal: () => position.pagesRead + (position.countryIndex < countryCodes.length ? 1 : 0),
    };
}

export const workableConfig = {
    siteName: 'Workable Jobs',
    needsDescriptionScraping: false, // description comes from the API response
    listsRecentJobsOnly: true,

    // One engine page = one page of a search, saved before the next is requested.
    limit: 1,
    ignoreLengthCheck: true,
    ...createCountrySearch(),
    getJobs: (searchPage) => searchPage.jobs,
    // One search covers every company, so a missing page could hide any saved job.
    describeBoard: (pageIndex) => ({
        name: `search page ${pageIndex + 1}`, savedJobField: 'JobID', savedJobPrefix: 'workable_',
    }),

    // Field readers live in workable-extractors.js; spread here so the exported
    // config keeps the exact shape scraperEngine already reads.
    ...workableExtractors,
};
