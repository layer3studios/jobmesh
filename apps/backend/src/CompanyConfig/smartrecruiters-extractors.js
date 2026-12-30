// FILE: src/CompanyConfig/smartrecruiters-extractors.js
// Per-field readers for one SmartRecruiters posting. Split out of
// smartRecruitersConfig.js (section 2).

import { StripHtml } from '../utils.js';

const DESCRIPTION_SECTIONS = ['companyDescription', 'jobDescription', 'qualifications', 'additionalInformation'];

/** Join a posting's named description sections, keeping their headings. */
export function assembleDescription(sections) {
    return DESCRIPTION_SECTIONS
        .filter((sectionName) => sections?.[sectionName]?.text)
        .map((sectionName) => `${sections[sectionName].title || sectionName}\n${StripHtml(sections[sectionName].text)}`)
        .join('\n\n');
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
        const loc = job.location || {};
        return loc.fullLocation || [loc.city, loc.region, loc.country?.toUpperCase()].filter(Boolean).join(', ') || 'India';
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
