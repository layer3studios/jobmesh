import { companyTargets } from './personio-companies.js';
import { XMLParser } from 'fast-xml-parser';
import { StripHtml, SanitizeHtml } from '../utils.js';
import { isIndiaString } from '../core/Locationprefilters.js';
import { requestBoard } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';

const COMPANY_DELAY_MILLISECONDS = 500;
const FEED_ELEMENT = 'workzag-jobs';

// ─── Seniority mapping (Personio → JobMesh ExperienceLevel) ───────────────
const SENIORITY_MAP = {
    'student':       'Entry Level',
    'entry-level':   'Entry Level',
    'experienced':   'Mid Level',
    'lead':          'Senior',
    'senior':        'Senior',
    'manager':       'Manager',
    'director':      'Leadership',
    'executive':     'Leadership',
};

// ─── Schedule mapping ─────────────────────────────────────────────────────
const SCHEDULE_MAP = {
    'full-time': 'Full-time',
    'part-time': 'Part-time',
};

// ─── XML parser config ────────────────────────────────────────────────────
// Personio quirk: a feed with 1 job returns <position> as object, multi-job
// returns an array. Same for jobDescription. Force these to always be arrays.
const xmlParser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    trimValues: true,
    isArray: (name) => ['position', 'jobDescription'].includes(name),
});

// ─── Description assembly ────────────────────────────────────────────────
// Personio splits descriptions into named sections (Intro / Your tasks /
// Your profile / Benefits). We concatenate them with section headers
// preserved so the autoTags generator + frontend get the full context.
function assembleDescription(jobDescriptionsBlock, asHtml) {
    const sections = jobDescriptionsBlock?.jobDescription || [];
    if (!Array.isArray(sections) || sections.length === 0) return '';

    if (asHtml) {
        return sections
            .map(s => `<h3>${s.name || ''}</h3>${s.value || ''}`)
            .join('\n');
    }
    return sections
        .map(s => `${s.name || ''}\n${StripHtml(s.value || '')}`)
        .join('\n\n');
}

// ─── India detection ─────────────────────────────────────────────────────
function collectAllOffices(job) {
    const extras = job.additionalOffices?.office;
    return [job.office, ...(Array.isArray(extras) ? extras : [extras])]
        .filter((office) => typeof office === 'string' && office);
}

function isIndiaJob(job) {
    return collectAllOffices(job).some((office) => isIndiaString(office));
}

/** One company's India jobs from its XML feed, or null when the feed is gone. */
async function readPersonioFeed({ subdomain, tld }) {
    const xmlText = await requestBoard(`https://${subdomain}.jobs.personio.${tld}/xml?language=en`, {
        headers: { 'Accept': 'application/xml,text/xml' },
        isText: true,
    });
    if (xmlText === null) return null;

    const feed = xmlParser.parse(xmlText);
    // An open feed with no jobs is an empty <workzag-jobs>. A page without that
    // element is something else entirely, such as a login or error page.
    if (!Object.hasOwn(feed, FEED_ELEMENT)) throw new Error('response is not a Personio job feed');
    const positions = feed[FEED_ELEMENT]?.position || [];

    const indiaJobs = positions.filter(isIndiaJob);
    if (indiaJobs.length > 0) {
        console.log(`[Personio] ${subdomain}: ${indiaJobs.length} matching jobs (${positions.length} total)`);
    }
    return indiaJobs.map((job) => ({ ...job, _subdomain: subdomain, _tld: tld }));
}

export const personioConfig = {
    siteName: "Personio Jobs",
    baseUrl: null, // not used — each company has its own subdomain

    companyTargets,
    isIndiaJob,

    ...createCompanyPages({
        companies: companyTargets,
        readCompany: readPersonioFeed,
        describeBoard: ({ subdomain }) => ({
            name: subdomain, savedJobField: 'JobID', savedJobPrefix: `personio_${subdomain}_`,
        }),
        delayMilliseconds: COMPANY_DELAY_MILLISECONDS,
    }),

    // ─── Field extractors ─────────────────────────────────────────────────
    extractJobID(job) {
        return `personio_${job._subdomain}_${job.id}`;
    },

    extractJobTitle(job) {
        return job.name || '';
    },

    extractCompany(job) {
        if (job.subcompany) return job.subcompany;
        return String(job._subdomain || '')
            .split(/[-_]/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
    },

    extractLocation(job) {
        return job.office || 'India';
    },

    extractDescription(job) {
        return assembleDescription(job.jobDescriptions, false);
    },

    extractDescriptionHtml(job) {
        return SanitizeHtml(assembleDescription(job.jobDescriptions, true));
    },

    extractURL(job) {
        return `https://${job._subdomain}.jobs.personio.${job._tld}/job/${job.id}?language=en`;
    },

    extractPostedDate(job) {
        return job.createdAt || null;
    },
};
