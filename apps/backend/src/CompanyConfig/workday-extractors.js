// FILE: src/CompanyConfig/workday-extractors.js
// Per-field readers for one Workday posting. The list gives a title, a place and an
// id; everything else comes from the posting itself (toJobDetails).

import { StripHtml } from '../utils.js';
import { resolveLocation } from '../core/location/resolve-location.js';
import { hasTargetLocation } from '../core/target-countries.js';

/** "3 Locations": the list hides where the job is, so only the posting can say. */
export const hasHiddenLocation = (listedJob) => /^\d+ locations?$/i.test((listedJob.locationsText ?? '').trim());

/**
 * The requisition number. It is the first bullet, unless the company shows a label
 * there first: Intel's "Spotlight Job" gave every such job the same JobID.
 */
export function readRequisitionId(listedJob) {
  const bullets = Array.isArray(listedJob.bulletFields) ? listedJob.bulletFields : [];
  return bullets.find((bullet) => /\d/.test(bullet)) ?? bullets[0] ?? '';
}

/** Workday writes "Pune" and gives the country separately. */
function addCountry(locationText, countryName) {
  if (!locationText) return countryName ?? null;
  if (!countryName || resolveLocation(locationText).places.length > 0) return locationText;
  return `${locationText}, ${countryName}`;
}

/** The fields to add to a listed job, or { skip } when it is not in a country we want. */
export function toJobDetails(posting, listedJob) {
  const info = posting.jobPostingInfo || {};
  const countryName = info.country?.descriptor || info.jobRequisitionLocation?.country?.descriptor;
  const mainLocation = addCountry(info.location || listedJob.locationsText, countryName);
  const allLocations = [mainLocation, ...(info.additionalLocations ?? [])].filter(Boolean);
  if (hasHiddenLocation(listedJob) && !hasTargetLocation(allLocations)) return { skip: true };

  const remoteType = String(info.remoteType || listedJob.remoteType || '').toLowerCase();
  return {
    Description: info.jobDescription || null,
    DescriptionPlain: StripHtml(info.jobDescription || ''),
    ApplicationURL: info.externalUrl || null,
    DirectApplyURL: info.externalUrl || null,
    ContractType: info.timeType || null,
    PostedDate: info.startDate ? new Date(info.startDate) : null,
    Company: posting.hiringOrganization?.name || listedJob._companyName,
    Location: mainLocation,
    AllLocations: allLocations,
    ...(remoteType ? { WorkplaceType: remoteType } : {}),
  };
}

export const workdayExtractors = {
  extractJobID: (listedJob) => `workday_${listedJob._company}_${readRequisitionId(listedJob)}`,
  extractJobTitle: (listedJob) => listedJob.title,
  extractCompany: (listedJob) => listedJob._companyName,
  extractLocation: (listedJob) => listedJob.locationsText || '',
  // The list has none of these; getDetails fills them in for new jobs.
  extractDescription: () => null,
  extractURL: () => null,
  extractPostedDate: () => null,
};
