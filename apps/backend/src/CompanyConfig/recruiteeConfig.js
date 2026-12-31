import { assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { getCompanyLocations } from '../core/source-location-helpers.js';
import { hasTargetLocation } from '../core/target-countries.js';
import { companySlugs } from './recruitee-companies.js';
import { randomDelay, fetchRecruiteeBoard } from './recruitee-fetch.js';

/** Every place an offer lists, with its country spelled out in English. */
export function readRecruiteeLocations(offer) {
  const locations = Array.isArray(offer.locations) ? offer.locations : [];
  return getCompanyLocations(locations.map((location) => ({
    text: [location.city, location.state].filter(Boolean).join(', '), country: location.country_code || location.country,
  })));
}

/** One company's offers in the target countries, or null when it is not on Recruitee. */
async function readRecruiteeBoard(slug) {
  const board = await fetchRecruiteeBoard(slug);
  if (!board) return null;
  const offers = assertJobList(board.offers, 'offers');
  const targetOffers = offers.filter((offer) => hasTargetLocation(readRecruiteeLocations(offer)));
  if (targetOffers.length > 0) {
    console.log(`[Recruitee] ${slug}: ${targetOffers.length} matching jobs (${offers.length} total)`);
  }
  return targetOffers.map((offer) => ({ ...offer, _slug: slug, _companyName: offer.company_name || slug }));
}

export const recruiteeConfig = {
  siteName: 'Recruitee Jobs',

  ...createCompanyPages({
    companies: companySlugs,
    readCompany: readRecruiteeBoard,
    describeBoard: (slug) => ({ name: slug, savedJobField: 'JobID', savedJobPrefix: `recruitee_${slug}_` }),
    delayMilliseconds: randomDelay,
  }),

  extractJobID(offer) {
    return `recruitee_${offer._slug}_${offer.id}`;
  },

  extractJobTitle(offer) {
    return offer.title;
  },

  extractCompany(offer) {
    return offer.company_name || offer._companyName || offer._slug;
  },

  extractLocation(offer) {
    return readRecruiteeLocations(offer).join('; ') || null;
  },

  extractDescription(offer) {
    const parts = [offer.description, offer.requirements].filter(Boolean);
    return parts.join('\n\n') || '';
  },

  extractURL(offer) {
    return offer.careers_apply_url || offer.careers_url || null;
  },

  extractPostedDate(offer) {
    if (!offer.published_at) return null;
    const date = new Date(offer.published_at);
    return isNaN(date.getTime()) ? null : date;
  },
};
