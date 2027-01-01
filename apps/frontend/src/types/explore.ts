// FILE: src/types/explore.ts
// Answers of /api/public/explore/*.

interface JobCounts { openJobs: number; entryLevelJobs: number }
interface Coordinates { latitude: number; longitude: number }

export interface MapCountry extends JobCounts, Coordinates { countryCode: string; name: string }
export interface MapCity extends JobCounts, Coordinates { city: string }
export interface MapCompany extends JobCounts { companyKey: string; companyName: string }

/** One answer shape per step of the map: the world, a country, a city. */
export interface WorldMap { countries: MapCountry[] }
export interface CountryMap { country: { countryCode: string; name: string } & Coordinates; cities: MapCity[]; jobsWithoutCity: number }
export interface CityMap { country: { countryCode: string; name: string } & Coordinates; city: string; companyCount: number; companies: MapCompany[] }

export interface YcCompany {
  companyKey: string;
  slug: string;
  name: string;
  batch: string | null;
  oneLiner: string | null;
  industry: string | null;
  locations: string | null;
  teamSize: number | null;
  isHiring: boolean;
  website: string | null;
  ycUrl: string;
  /** Their jobs are in our feed. */
  hasJobBoard?: boolean;
}

export interface FundedStartup {
  _id: string;
  companyKey: string;
  companyName: string;
  website: string | null;
  countryCodes: string[];
  roundType: string;
  amount: number | null;
  currency: string | null;
  announcedAt: string;
  sourceUrl: string;
  sourceName: string | null;
}

interface Page { totalPages: number; currentPage: number }
export interface YcPage extends Page { companies: YcCompany[]; totalCompanies: number }
export interface FundedPage extends Page { startups: FundedStartup[]; totalStartups: number }

export interface SalaryGroup {
  roleCategory: string;
  countryCode: string;
  countryName: string;
  currency: string;
  typicalMinimum: number;
  typicalMaximum: number;
  median: number;
  sampleSize: number;
  companyCount: number;
}

export interface CompanyProfile extends MapCompany {
  countries: { countryCode: string; name: string; openJobs: number }[];
  cities: { city: string; openJobs: number }[];
  latestJobs: { _id: string; JobTitle: string; city: string | null; countryCode: string | null }[];
  hiringTrend: { direction: 'growing' | 'steady' | 'slowing' | 'unknown'; newJobsLast4Weeks: number; newJobsPrevious4Weeks: number };
  yc: Omit<YcCompany, 'companyKey' | 'hasJobBoard'> | null;
  fundingRounds: FundedStartup[];
  hiringEmails: { email: string; quote: string | null; sourceType: string; sourceUrl: string }[];
}
