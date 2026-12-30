import { assertJobList } from '../core/board-request-helpers.js';
import { createCompanyPages } from '../core/company-page-helpers.js';
import { companySlugs } from './recruitee-companies.js';
import { randomDelay, fetchRecruiteeBoard } from './recruitee-fetch.js';

const indianCities = [
  'bangalore', 'bengaluru', 'mumbai', 'delhi', 'new delhi',
  'hyderabad', 'pune', 'chennai', 'noida', 'gurgaon', 'gurugram',
  'kolkata', 'ahmedabad', 'jaipur', 'lucknow', 'chandigarh',
  'indore', 'nagpur', 'coimbatore', 'kochi', 'cochin',
  'thiruvananthapuram', 'trivandrum', 'visakhapatnam', 'vizag',
  'bhubaneswar', 'mangalore', 'mysore', 'mysuru', 'vadodara',
  'surat', 'patna', 'ranchi', 'guwahati', 'bhopal'
];

function hasIndiaLocation(offer) {
  if (!Array.isArray(offer.locations) || offer.locations.length === 0) {
    return false;
  }

  return offer.locations.some(loc => {
    if (loc.country_code === 'IN') return true;
    if (loc.country && loc.country.toLowerCase() === 'india') return true;
    if (loc.city) {
      const cityLower = String(loc.city).toLowerCase();
      if (indianCities.some(c => cityLower.includes(c))) return true;
    }
    return false;
  });
}

/** One company's offers in India, or null when it is not on Recruitee. */
async function readRecruiteeBoard(slug) {
  const board = await fetchRecruiteeBoard(slug);
  if (!board) return null;
  const offers = assertJobList(board.offers, 'offers');
  const indiaOffers = offers.filter(hasIndiaLocation);
  if (indiaOffers.length > 0) {
    console.log(`[Recruitee] ${slug}: ${indiaOffers.length} matching jobs (${offers.length} total)`);
  }
  return indiaOffers.map((offer) => ({ ...offer, _slug: slug, _companyName: offer.company_name || slug }));
}

export const recruiteeConfig = {
  siteName: 'Recruitee Jobs',

  hasIndiaLocation,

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
    if (!Array.isArray(offer.locations) || offer.locations.length === 0) return null;
    const first = offer.locations[0];
    return [first.city, first.state, first.country].filter(Boolean).join(', ') || null;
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
