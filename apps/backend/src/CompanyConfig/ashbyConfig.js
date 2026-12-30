import { isTargetLocation } from '../core/target-countries.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companyBoardNames } from './ashby-boards.js';
import { ashbyExtractors } from './ashby-extractors.js';

const BASE_URL = 'https://api.ashbyhq.com/posting-api/job-board';
const COMPANY_DELAY_MILLISECONDS = 300;

// Delegates to core/target-countries.js. This used to be a private copy of
// an Indian city list — one of four such copies — so enabling a country
// meant editing every ATS config and the shared prefilter besides.
function hasIndiaLocation(job) {
    if (job.location && isTargetLocation(job.location)) return true;
    const secondary = Array.isArray(job.secondaryLocations) ? job.secondaryLocations : [];
    return secondary.some((loc) => isTargetLocation(loc?.location));
}

/** One company's jobs in the target countries, or null when the board is gone. */
async function readAshbyBoard(boardName) {
    const board = await requestBoard(`${BASE_URL}/${boardName}`);
    if (!board) return null;
    const jobs = assertJobList(board.jobs, 'jobs');
    const targetJobs = jobs.filter(hasIndiaLocation);
    if (targetJobs.length > 0) {
        console.log(`[Ashby] ${boardName}: ${targetJobs.length} matching jobs (${jobs.length} total)`);
    }
    return targetJobs.map((job) => ({ ...job, _boardName: boardName }));
}

export const ashbyConfig = {
    siteName: "Ashby Jobs",
    baseUrl: BASE_URL,

    companyBoardNames,
    hasIndiaLocation,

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
