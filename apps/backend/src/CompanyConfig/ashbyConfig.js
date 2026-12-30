import { hasTargetLocation } from '../core/target-countries.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companyBoardNames } from './ashby-boards.js';
import { ashbyExtractors, readAshbyLocations } from './ashby-extractors.js';

const BASE_URL = 'https://api.ashbyhq.com/posting-api/job-board';
const COMPANY_DELAY_MILLISECONDS = 300;

/** One company's jobs in the target countries, or null when the board is gone. */
async function readAshbyBoard(boardName) {
    const board = await requestBoard(`${BASE_URL}/${boardName}?includeCompensation=true`);
    if (!board) return null;
    const jobs = assertJobList(board.jobs, 'jobs');
    const targetJobs = jobs.filter((job) => hasTargetLocation(readAshbyLocations(job)));
    if (targetJobs.length > 0) {
        console.log(`[Ashby] ${boardName}: ${targetJobs.length} matching jobs (${jobs.length} total)`);
    }
    return targetJobs.map((job) => ({ ...job, _boardName: boardName }));
}

export const ashbyConfig = {
    siteName: "Ashby Jobs",
    baseUrl: BASE_URL,

    companyBoardNames,

    ...createCompanyPages({
        companies: companyBoardNames,
        readCompany: readAshbyBoard,
        describeBoard: (boardName) => ({
            name: boardName, savedJobField: 'JobID', savedJobPrefix: `ashby_${boardName}_`,
        }),
        delayMilliseconds: COMPANY_DELAY_MILLISECONDS,
    }),

    // Field readers live in ashby-extractors.js; spread here so the exported
    // config keeps the exact shape scraperEngine already reads.
    ...ashbyExtractors,
};
