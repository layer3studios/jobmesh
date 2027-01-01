// FILE: src/api/explore-api.ts
// The public explore routes: jobs on the map, startups and salaries.
import type { CityMap, CompanyProfile, CountryMap, FundedPage, SalaryGroup, WorldMap, YcPage } from '../types/explore';
import { requestData } from './seeker-request';

type Query = Record<string, string | number | boolean | undefined>;

function explorePath(route: string, query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value) params.set(name, String(value));
  return `/public/explore/${route}${params.size ? `?${params}` : ''}`;
}

export const fetchWorldMap = (signal?: AbortSignal) => requestData<WorldMap>(explorePath('map'), { signal });
export const fetchCountryMap = (country: string, signal?: AbortSignal) => requestData<CountryMap>(explorePath('map', { country }), { signal });
export const fetchCityMap = (country: string, city: string, signal?: AbortSignal) =>
  requestData<CityMap>(explorePath('map', { country, city }), { signal });

export const fetchYcCompanies = (query: { country: string; isHiring: boolean; hasJobBoard: boolean; page: number }, signal?: AbortSignal) =>
  requestData<YcPage>(explorePath('yc-companies', query), { signal });
export const fetchFundedStartups = (query: { country: string; page: number }, signal?: AbortSignal) =>
  requestData<FundedPage>(explorePath('funded-startups', query), { signal });
export const fetchSalaries = (query: { country: string; role: string; entryLevel?: 'yes' }, signal?: AbortSignal) =>
  requestData<{ salaries: SalaryGroup[] }>(explorePath('salaries', query), { signal });

export const fetchCompanyProfile = async (companyKey: string, signal?: AbortSignal): Promise<CompanyProfile> =>
  (await requestData<{ company: CompanyProfile }>(explorePath(`companies/${encodeURIComponent(companyKey)}`), { signal })).company;
