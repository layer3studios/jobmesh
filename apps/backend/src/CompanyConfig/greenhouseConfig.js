import { isTargetLocation } from '../core/target-countries.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companyBoardTokens } from './greenhouse-boards.js';

const BASE_URL = 'https://boards-api.greenhouse.io/v1/boards';
const COMPANY_DELAY_MILLISECONDS = 500;

/** One company's jobs in the target countries, or null when the board is gone. */
async function readGreenhouseBoard(boardToken) {
    const board = await requestBoard(`${BASE_URL}/${boardToken}/jobs?content=true`);
    if (!board) return null;
    const jobs = assertJobList(board.jobs, 'jobs');
    const targetJobs = jobs.filter((job) => isTargetLocation(job.location?.name || ''));
    if (targetJobs.length > 0) {
        console.log(`[Greenhouse] ${boardToken}: ${targetJobs.length} matching jobs (${jobs.length} total)`);
    }
    return targetJobs.map((job) => ({ ...job, _boardToken: boardToken }));
}

export const greenhouseConfig = {
    siteName: "Greenhouse Jobs",
    baseUrl: BASE_URL,
    
    companyBoardTokens,

    ...createCompanyPages({
        companies: companyBoardTokens,
        readCompany: readGreenhouseBoard,
        describeBoard: (boardToken) => ({
            name: boardToken, savedJobField: 'JobID', savedJobPrefix: `greenhouse_${boardToken}_`,
        }),
        delayMilliseconds: COMPANY_DELAY_MILLISECONDS,
    }),
    
    // Extract job ID
    extractJobID(job) {
        return `greenhouse_${job._boardToken}_${job.id}`;
    },
    
    // Extract job title
    extractJobTitle(job) {
        return job.title;
    },
    
    // Extract company name
    extractCompany(job) {
        const boardToken = job._boardToken;
        
        // Try to get from metadata
        if (job.metadata && job.metadata.length > 0) {
            const companyField = job.metadata.find(m => m.name.toLowerCase().includes('company'));
            if (companyField) return companyField.value;
        }
        
        // Format board token to readable name
        return boardToken
            .split(/[-_]/)
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    },
    
    // Extract location
    extractLocation(job) {
        return job.location?.name || 'India';
    },
    
    // Extract description
    extractDescription(job) {
        return job.content || '';
    },
    
    // Extract URL
    extractURL(job) {
        return job.absolute_url;
    },
    
    // Extract posted date
    extractPostedDate(job) {
        return job.updated_at;
    },
    
    // Check if location is in India
    // Delegates to core/target-countries.js. The old version matched /in/,
    // which treated any location containing the word "in" as Indian.
    isIndiaLocation(location) {
        return isTargetLocation(location);
    }
};
