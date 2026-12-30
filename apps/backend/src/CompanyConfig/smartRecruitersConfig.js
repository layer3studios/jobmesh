import { companyIdentifiers } from './smartrecruiters-companies.js';
import { smartRecruitersExtractors } from './smartrecruiters-extractors.js';
import { StripHtml, sleep } from '../utils.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';

const BASE_URL = 'https://api.smartrecruiters.com/v1/companies';

// ─── Description assembly ────────────────────────────────────────────────
// SmartRecruiters splits descriptions into 4 named sections:
//   companyDescription, jobDescription, qualifications, additionalInformation
// We concatenate them with section headers preserved.
function assembleDescription(sections, asHtml) {
    if (!sections || typeof sections !== 'object') return '';
    const order = ['companyDescription', 'jobDescription', 'qualifications', 'additionalInformation'];
    const parts = [];
    for (const key of order) {
        const section = sections[key];
        if (!section || !section.text) continue;
        const title = section.title || key;
        if (asHtml) {
            parts.push(`<h3>${title}</h3>${section.text}`);
        } else {
            parts.push(`${title}\n${StripHtml(section.text)}`);
        }
    }
    return parts.join(asHtml ? '\n' : '\n\n');
}

// country=in filters to India at the API level; language=en gates out non-English
// postings before they reach the pipeline.
const LIST_FILTERS = { country: 'in', language: 'en' };
const LIST_PAGE_SIZE = 100; // the API's own maximum
const MAXIMUM_LIST_PAGES = 30; // safety cap: 3,000 jobs per company
const REQUEST_DELAY_MILLISECONDS = 250;
const REQUEST_OPTIONS = { headers: { 'Accept': 'application/json' } };

const postingsUrl = (companyId) => `${BASE_URL}/${encodeURIComponent(companyId)}/postings`;

/** One company's listed jobs, or null when it is not on SmartRecruiters. */
async function readSmartRecruitersBoard(companyId) {
    const jobs = [];
    let readError = null;
    for (let pageIndex = 0; pageIndex < MAXIMUM_LIST_PAGES; pageIndex += 1) {
        if (pageIndex > 0) await sleep(REQUEST_DELAY_MILLISECONDS);
        try {
            const parameters = new URLSearchParams({
                limit: LIST_PAGE_SIZE, offset: pageIndex * LIST_PAGE_SIZE, ...LIST_FILTERS,
            });
            const listPage = await requestBoard(`${postingsUrl(companyId)}?${parameters}`, REQUEST_OPTIONS);
            if (!listPage && pageIndex === 0) return null;
            const listedJobs = assertJobList(listPage?.content, 'content');
            jobs.push(...listedJobs.map((job) => ({ ...job, _companyId: companyId })));
            if (listedJobs.length < LIST_PAGE_SIZE) return jobs;
        } catch (error) {
            if (pageIndex === 0) throw error;
            readError = error.message; // keep what was listed before the board broke off
            break;
        }
    }
    return { jobs, readError: readError ?? `stopped after ${MAXIMUM_LIST_PAGES} pages` };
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
        const posting = await requestBoard(`${postingsUrl(listedJob._companyId)}/${listedJob.id}`, REQUEST_OPTIONS);
        if (!posting) return null;
        return {
            Description: assembleDescription(posting.jobAd?.sections, false),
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
