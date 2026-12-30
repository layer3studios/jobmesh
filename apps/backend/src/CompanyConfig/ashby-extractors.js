// FILE: src/CompanyConfig/ashby-extractors.js
// Per-field readers for one Ashby posting. Split out of ashbyConfig.js (section 2):
// these change when Ashby's JSON shape changes, independently of the paging logic.

import { getCompanyLocations } from '../core/source-location-helpers.js';

/** Every place an Ashby job lists, each naming its country where Ashby gives one. */
export function readAshbyLocations(job) {
    const secondary = Array.isArray(job.secondaryLocations) ? job.secondaryLocations : [];
    return getCompanyLocations([job, ...secondary].map((place) => ({
        text: place?.location, country: place?.address?.postalAddress?.addressCountry,
    })));
}

export const ashbyExtractors = {
    // The last part of jobUrl is the unique ID
    extractJobID(job) {
        return `ashby_${job._boardName}_${job.jobUrl.split('/').at(-1)}`;
    },

    extractJobTitle(job) {
        return job.title;
    },

    /** Board name as a readable company name. */
    extractCompany(job) {
        return job._boardName
            .replace(/[-_]/g, ' ')
            .split(' ')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    },

    extractLocation(job) {
        return readAshbyLocations(job).join('; ') || null;
    },

    extractDescription(job) {
        // Prefer plain text, fallback to HTML
        return job.descriptionPlain || job.descriptionHtml || '';
    },

    extractURL(job) {
        return job.applyUrl || job.jobUrl;
    },

    extractPostedDate(job) {
        return job.publishedAt;
    },
};
