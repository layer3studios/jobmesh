// FILE: src/CompanyConfig/smartrecruiters-extractors.js
// Per-field readers for one SmartRecruiters posting. Split out of
// smartRecruitersConfig.js (section 2).

import { StripHtml } from '../utils.js';
import { addCountryName } from '../core/source-location-helpers.js';

const DESCRIPTION_SECTIONS = ['companyDescription', 'jobDescription', 'qualifications', 'additionalInformation'];

/** Join a posting's named description sections, keeping their headings. */
export function assembleDescription(sections) {
    return DESCRIPTION_SECTIONS
        .filter((sectionName) => sections?.[sectionName]?.text)
        .map((sectionName) => `${sections[sectionName].title || sectionName}\n${StripHtml(sections[sectionName].text)}`)
        .join('\n\n');
}

/** "Suzhou, Jiangsu, China", built from the parts when the company gives no full text. */
export function readSmartRecruitersLocation(job) {
    const { fullLocation, city, region, country, remote } = job.location ?? {};
    const place = addCountryName(fullLocation || [city, region].filter(Boolean).join(', '), country?.toUpperCase());
    return place || (remote ? 'Remote' : null);
}

function readWorkplace({ remote, hybrid } = {}) {
    if (hybrid) return 'hybrid';
    if (remote) return 'remote';
    return null; // the API answers false for "not said" too, so on-site is never assumed
}

const smartRecruitersExtractors = {
    // ─── Field extractors ─────────────────────────────────────────────────
    extractJobID(job) {
        return `sr_${job._companyId}_${job.id}`;
    },

    extractJobTitle(job) {
        return job.name || '';
    },

    extractCompany(job) {
        if (job.company?.name) return job.company.name;
        return String(job._companyId || '')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .split(/[-_]/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
    },

    extractLocation(job) {
        return readSmartRecruitersLocation(job);
    },

    /** The fields the readers above have no place for. */
    extractExtraFields(job) {
        return {
            AllLocations: [readSmartRecruitersLocation(job)].filter(Boolean),
            Department: job.department?.label || null,
            ContractType: job.typeOfEmployment?.id === 'intern' ? 'Internship' : job.typeOfEmployment?.label || null,
            WorkplaceType: readWorkplace(job.location),
            sourceSeniority: job.experienceLevel?.id || null,
            sourceLanguage: job.language?.code || null,
        };
    },

    // The list carries neither of these; getDetails fills both for new jobs.
    extractDescription() {
        return '';
    },

    extractURL() {
        return null;
    },

    extractPostedDate(job) {
        return job.releasedDate || null;
    },
};

export { smartRecruitersExtractors };
