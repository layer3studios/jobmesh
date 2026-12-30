// FILE: src/CompanyConfig/workdayConfig.js
// Workday: one board per company, listed 20 jobs at a time.
//
// Workday turns scrapers away with HTTP 429 more than any other source, so every
// request here retries with growing waits, runs few at a time, and leaves a pause.

import { sleep } from '../utils.js';
import { assertJobList } from '../core/board-request-helpers.js';
import { requestBoardWithRetry } from '../core/board-retry-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { isTargetLocation } from '../core/target-countries.js';
import { companyBoards } from './workday-boards.js';
import { workdayExtractors, hasHiddenLocation, toJobDetails } from './workday-extractors.js';

const COMPANY_DELAY_MILLISECONDS = 1_000;
const LIST_PAGE_DELAY_MILLISECONDS = 400;
const DETAILS_DELAY_MILLISECONDS = 400;
const DETAILS_CONCURRENCY = 2;
const LIST_PAGE_SIZE = 20;

const isWantedJob = (listedJob) => hasHiddenLocation(listedJob) || isTargetLocation(listedJob.locationsText);

const boardApiUrl = ({ company, instance, site }) =>
    `https://${company}.${instance}.myworkdayjobs.com/wday/cxs/${company}/${site}`;

function fetchListPage(board, offset) {
    return requestBoardWithRetry(`${boardApiUrl(board)}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ appliedFacets: {}, limit: LIST_PAGE_SIZE, offset, searchText: '' }),
    });
}

/**
 * One company's jobs in the target countries, or null when the board is gone. Only
 * the first page carries a reliable total.
 */
async function readWorkdayBoard(board) {
    const firstPage = await fetchListPage(board, 0);
    if (!firstPage) return null;
    const total = firstPage.total || 0;

    if (total === 0) return [];

    const wantedJobs = assertJobList(firstPage.jobPostings, 'jobPostings').filter(isWantedJob);
    let readError = null;
    try {
        for (let offset = LIST_PAGE_SIZE; offset < total; offset += LIST_PAGE_SIZE) {
            await sleep(LIST_PAGE_DELAY_MILLISECONDS);
            const listPage = await fetchListPage(board, offset);
            wantedJobs.push(...assertJobList(listPage?.jobPostings, 'jobPostings').filter(isWantedJob));
        }
    } catch (error) {
        readError = error.message; // keep what was listed before the board broke off
    }

    if (wantedJobs.length > 0) {
        console.log(`[Workday] ${board.company} (${board.name}): ${wantedJobs.length} matching jobs (${total} total)`);
    }
    const jobs = wantedJobs.map((job) => ({
        ...job, _company: board.company, _instance: board.instance, _site: board.site, _companyName: board.name,
    }));
    return { jobs, readError };
}

export const workdayConfig = {
    siteName: 'Workday Jobs',
    companyBoards,
    needsDescriptionScraping: true,
    processConcurrency: DETAILS_CONCURRENCY,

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

    ...workdayExtractors,

    /** The description, place and apply link, fetched only for new jobs. Throws when unreadable. */
    async getDetails(rawJob, sessionHeaders) {
        const { _company, _instance, _site, externalPath } = rawJob;
        if (!_company || !_instance || !_site || !externalPath) return null;
        await sleep(DETAILS_DELAY_MILLISECONDS);
        const board = { company: _company, instance: _instance, site: _site };
        const posting = await requestBoardWithRetry(`${boardApiUrl(board)}${externalPath}`, {
            headers: { 'Accept': 'application/json', ...(sessionHeaders || {}) },
        });
        return posting ? toJobDetails(posting, rawJob) : null;
    },
};
