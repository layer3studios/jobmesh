import { hasTargetLocation } from '../core/target-countries.js';
import { resolveLocation } from '../core/location/resolve-location.js';
import { requestBoard, assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companyBoardTokens } from './greenhouse-boards.js';

const BASE_URL = 'https://boards-api.greenhouse.io/v1/boards';
const COMPANY_DELAY_MILLISECONDS = 500;

/** The job's own place, or its offices when that names nowhere ("Remote", "Hybrid"). */
export function readGreenhouseLocations(job) {
    const ownLocation = job.location?.name || '';
    if (resolveLocation(ownLocation).namesSomewhere) return [ownLocation];
    const offices = Array.isArray(job.offices) ? job.offices : [];
    return [ownLocation, ...offices.map((office) => office.location?.name || office.location || office.name)]
        .filter((text) => typeof text === 'string' && text);
}

/** One company's jobs in the target countries, or null when the board is gone. */
async function readGreenhouseBoard(boardToken) {
    const board = await requestBoard(`${BASE_URL}/${boardToken}/jobs?content=true&pay_transparency=true`);
    if (!board) return null;
    const jobs = assertJobList(board.jobs, 'jobs');
    const targetJobs = jobs.filter((job) => hasTargetLocation(readGreenhouseLocations(job)));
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
        return readGreenhouseLocations(job).join('; ') || null;
    },
    
    // Extract description
    extractDescription(job) {
        return job.content || '';
    },
    
    // Extract URL
    extractURL(job) {
        return job.absolute_url;
    },
    
    // updated_at moves with every edit, so it is never used as the posted date.
    extractPostedDate(job) {
        return job.first_published || null;
    },
};
