// FILE: src/CompanyConfig/workable-extractors.js
// Per-field readers for one Workable posting. The search returns:
//   { id, title, state, description, requirementsSection, benefitsSection, url,
//     employmentType, workplace, language, department, created, updated,
//     locations: ["Pune, Maharashtra, India"], location { city, subregion, countryName },
//     company { title, website, … } }
// `state` is the publishing state ("published"), NOT a region.

const REMOTE_MARKER = 'TELECOMMUTE';

/** Every place a job lists. Workable marks remote jobs with a "TELECOMMUTE" entry. */
export function readWorkableLocations(job) {
    const listed = (Array.isArray(job.locations) ? job.locations : []).filter((text) => text && text !== REMOTE_MARKER);
    if (listed.length > 0) return [...new Set(listed)];
    const { city, subregion, countryName } = job.location ?? {};
    const place = [city, subregion, countryName].filter(Boolean).join(', ');
    return place ? [place] : [];
}

/** The posting as HTML. Requirements and benefits come in sections of their own. */
export function joinWorkableDescription(job) {
    return [job.description, job.requirementsSection, job.benefitsSection].filter(Boolean).join('\n');
}

export const workableExtractors = {
    extractJobID: (job) => `workable_${job.id}`,
    extractJobTitle: (job) => job.title || '',
    extractCompany: (job) => job.company?.title || '',
    extractLocation: (job) => readWorkableLocations(job).join('; ') || null,
    extractDescription: (job) => joinWorkableDescription(job),
    extractURL: (job) => job.url || null,
    extractPostedDate: (job) => (job.created ? new Date(job.created) : null),
};
