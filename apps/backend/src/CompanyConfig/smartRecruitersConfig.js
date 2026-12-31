import { companyIdentifiers } from './smartrecruiters-companies.js';
import { smartRecruitersExtractors, assembleDescription, readSmartRecruitersLocation } from './smartrecruiters-extractors.js';
import { sleep } from '../utils.js';
import { assertJobList } from '../core/board-request-helpers.js';
import { requestBoardWithRetry } from '../core/board-retry-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { ENABLED_COUNTRIES, isTargetLocation } from '../core/target-countries.js';

const BASE_URL = 'https://api.smartrecruiters.com/v1/companies';

// language=en leaves most non-English postings out before they reach the pipeline.
const LANGUAGE_FILTER = { language: 'en' };
const LIST_PAGE_SIZE = 100; // the API's own maximum
const MAXIMUM_LIST_PAGES = 30; // safety cap per list: 3,000 jobs
/** Above this, asking country by country is fewer requests than reading everything. */
const LARGE_COMPANY_JOB_COUNT = 1_000;
const REQUEST_DELAY_MILLISECONDS = 250;
const REQUEST_OPTIONS = { headers: { 'Accept': 'application/json' } };

const postingsUrl = (companyId) => `${BASE_URL}/${encodeURIComponent(companyId)}/postings`;

function fetchListPage(companyId, pageIndex, filters) {
    const parameters = new URLSearchParams({
        limit: LIST_PAGE_SIZE, offset: pageIndex * LIST_PAGE_SIZE, ...filters, ...LANGUAGE_FILTER,
    });
    return requestBoardWithRetry(`${postingsUrl(companyId)}?${parameters}`, REQUEST_OPTIONS);
}

/**
 * Every page of one list. { jobs: null } means the company is not on SmartRecruiters;
 * isTooLarge means the list was left after its first page.
 */
async function readList(companyId, filters, maximumJobCount = Infinity) {
    const jobs = [];
    for (let pageIndex = 0; pageIndex < MAXIMUM_LIST_PAGES; pageIndex += 1) {
        if (pageIndex > 0) await sleep(REQUEST_DELAY_MILLISECONDS);
        try {
            const listPage = await fetchListPage(companyId, pageIndex, filters);
            if (!listPage && pageIndex === 0) return { jobs: null, readError: null };
            const listedJobs = assertJobList(listPage?.content, 'content');
            if (listPage.totalFound > maximumJobCount) return { jobs, readError: null, isTooLarge: true };
            jobs.push(...listedJobs.map((job) => ({ ...job, _companyId: companyId })));
            if (listedJobs.length < LIST_PAGE_SIZE) return { jobs, readError: null };
        } catch (error) {
            if (pageIndex === 0) throw error;
            return { jobs, readError: error.message }; // keep what was listed before the board broke off
        }
    }
    return { jobs, readError: `stopped after ${MAXIMUM_LIST_PAGES} pages` };
}

/** One list per country, joined. The API takes one country at a time. */
async function readListPerCountry(companyId) {
    const jobs = [];
    let readError = null;
    for (const countryCode of ENABLED_COUNTRIES) {
        const list = await readList(companyId, { country: countryCode.toLowerCase() });
        if (list.jobs === null) return null;
        jobs.push(...list.jobs);
        readError ??= list.readError;
        if (ENABLED_COUNTRIES.length > 1) await sleep(REQUEST_DELAY_MILLISECONDS);
    }
    return { jobs, readError };
}

/** One company's jobs in the target countries, or null when it is not on SmartRecruiters. */
async function readSmartRecruitersBoard(companyId) {
    if (ENABLED_COUNTRIES.length === 1) return readListPerCountry(companyId);
    const { jobs, readError, isTooLarge } = await readList(companyId, {}, LARGE_COMPANY_JOB_COUNT);
    if (isTooLarge) return readListPerCountry(companyId);
    if (jobs === null) return null;
    return { jobs: jobs.filter((job) => isTargetLocation(readSmartRecruitersLocation(job))), readError };
}

export const smartRecruitersConfig = {
    siteName: "SmartRecruiters Jobs",
    baseUrl: BASE_URL,
    companyIdentifiers,

    ...createCompanyPages({
        companies: companyIdentifiers,
        readCompany: readSmartRecruitersBoard,
        describeBoard: (companyId) => ({
            name: companyId, savedJobField: 'JobID', savedJobPrefix: `sr_${companyId}_`,
        }),
        delayMilliseconds: REQUEST_DELAY_MILLISECONDS,
    }),

    // The list has no description or apply link. getDetails fetches both, and the
    // processor only calls it for new jobs that passed the title filters. One at a
    // time, so the pause below really is the gap between two requests.
    needsDescriptionScraping: true,
    processConcurrency: 1,

    /** Throws when the posting could not be read, so the job is retried next run. */
    async getDetails(listedJob) {
        await sleep(REQUEST_DELAY_MILLISECONDS);
        const posting = await requestBoardWithRetry(`${postingsUrl(listedJob._companyId)}/${listedJob.id}`, REQUEST_OPTIONS);
        if (!posting) return null;
        return {
            Description: assembleDescription(posting.jobAd?.sections),
            ApplicationURL: posting.postingUrl || posting.applyUrl
                || `https://jobs.smartrecruiters.com/${listedJob._companyId}/${listedJob.id}`,
            PostedDate: listedJob.releasedDate || posting.releasedDate || null,
        };
    },

    // Field readers live in smartrecruiters-extractors.js; spread here so the exported
    // config keeps the exact shape scraperEngine already reads.
    ...smartRecruitersExtractors,
};

export default smartRecruitersConfig;
