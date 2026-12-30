import { StripHtml, sleep } from '../utils.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companyBoards } from './workday-boards.js';

const COMPANY_DELAY_MILLISECONDS = 500;
const LIST_PAGE_DELAY_MILLISECONDS = 200;
const LIST_PAGE_SIZE = 20;

const indianCities = [
    'bangalore', 'bengaluru', 'mumbai', 'delhi', 'new delhi',
    'hyderabad', 'pune', 'chennai', 'noida', 'gurgaon', 'gurugram',
    'kolkata', 'ahmedabad', 'jaipur', 'lucknow', 'chandigarh',
    'indore', 'nagpur', 'coimbatore', 'kochi', 'cochin',
    'thiruvananthapuram', 'trivandrum', 'visakhapatnam', 'vizag',
    'bhubaneswar', 'mangalore', 'mysore', 'mysuru', 'vadodara',
    'surat', 'patna', 'ranchi', 'guwahati', 'bhopal'
];

function isIndiaJob(job) {
    const location = (job.locationsText || '').toLowerCase();
    return location.includes('india') || indianCities.some((city) => location.includes(city));
}

const boardApiUrl = ({ company, instance, site }) =>
    `https://${company}.${instance}.myworkdayjobs.com/wday/cxs/${company}/${site}`;

function fetchListPage(board, offset) {
    return requestBoard(`${boardApiUrl(board)}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ appliedFacets: {}, limit: LIST_PAGE_SIZE, offset, searchText: '' }),
    });
}

/**
 * One company's India jobs, or null when the board is gone. Workday lists 20 jobs
 * at a time and only the first page carries a reliable total.
 */
async function readWorkdayBoard(board) {
    const firstPage = await fetchListPage(board, 0);
    if (!firstPage) return null;
    const total = firstPage.total || 0;

    if (total === 0) return [];

    const indiaJobs = assertJobList(firstPage.jobPostings, 'jobPostings').filter(isIndiaJob);
    let readError = null;
    try {
        for (let offset = LIST_PAGE_SIZE; offset < total; offset += LIST_PAGE_SIZE) {
            await sleep(LIST_PAGE_DELAY_MILLISECONDS);
            const listPage = await fetchListPage(board, offset);
            indiaJobs.push(...assertJobList(listPage?.jobPostings, 'jobPostings').filter(isIndiaJob));
        }
    } catch (error) {
        readError = error.message; // keep what was listed before the board broke off
    }

    if (indiaJobs.length > 0) {
        console.log(`[Workday] ${board.company} (${board.name}): ${indiaJobs.length} matching jobs (${total} total)`);
    }
    const jobs = indiaJobs.map((job) => ({
        ...job, _company: board.company, _instance: board.instance, _site: board.site, _companyName: board.name,
    }));
    return { jobs, readError };
}

export const workdayConfig = {
    siteName: 'Workday Jobs',
    companyBoards,
    needsDescriptionScraping: true,

    ...createCompanyPages({
        companies: companyBoards,
        readCompany: readWorkdayBoard,
        // Some companies have several boards under one JobID prefix. Sparing all of
        // them when one fails is the safe direction.
        describeBoard: ({ company, site }) => ({
            name: `${company}/${site}`, savedJobField: 'JobID', savedJobPrefix: `workday_${company}_`,
        }),
        delayMilliseconds: COMPANY_DELAY_MILLISECONDS,
    }),

    extractJobID(job) {
        // Prefix with workday_{companySlug}_
        return `workday_${job._company}_${job.bulletFields?.[0] || ''}`;
    },

    extractJobTitle(job) {
        return job.title;
    },

    extractCompany(job) {
        return job._companyName;
    },

    extractLocation(job) {
        return job.locationsText || '';
    },

    extractDescription(job) {
        // Always null, filled by getDetails
        return null;
    },

    extractURL(job) {
        // Will be filled by getDetails
        return null;
    },

    extractPostedDate(job) {
        // Not available in list, filled by getDetails
        return null;
    },

    /** The description and apply link, fetched only for new jobs. Throws when unreadable. */
    async getDetails(rawJob, sessionHeaders) {
        const { _company, _instance, _site, externalPath, _companyName } = rawJob;
        if (!_company || !_instance || !_site || !externalPath) return null;
        const board = { company: _company, instance: _instance, site: _site };
        const data = await requestBoard(`${boardApiUrl(board)}${externalPath}`, {
            headers: { 'Accept': 'application/json', ...(sessionHeaders || {}) },
        });
        if (!data) return null;
        const info = data.jobPostingInfo || {};
        const hiringOrg = data.hiringOrganization || {};
        return {
            Description: info.jobDescription || null,
            DescriptionPlain: StripHtml(info.jobDescription || ''),
            ApplicationURL: info.externalUrl || null,
            DirectApplyURL: info.externalUrl || null,
            ContractType: info.timeType || null,
            PostedDate: info.startDate ? new Date(info.startDate) : null,
            Company: hiringOrg.name || _companyName,
        };
    },
};
