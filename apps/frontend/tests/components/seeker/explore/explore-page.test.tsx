// FILE: tests/components/seeker/explore/explore-page.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as exploreApi from '@/api/explore-api';
import ExplorePage from '@/components/seeker/explore/ExplorePage';
import { describePayRange, describeRound, jobsLink } from '@/components/seeker/explore/explore-text';
import { boundsOf, circleRadius, toPointFeatures } from '@/components/seeker/explore/map-points';

const navigation = vi.hoisted(() => ({ query: '', push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => navigation, usePathname: () => '/explore', useSearchParams: () => new URLSearchParams(navigation.query),
}));
vi.mock('@/api/explore-api');
const showOnMap = vi.hoisted(() => vi.fn());
vi.mock('@/components/seeker/explore/create-jobs-map', () => ({ createJobsMap: showOnMap }));
const api = vi.mocked(exploreApi);

const india = { countryCode: 'IN', name: 'India', latitude: 21, longitude: 78, openJobs: 230, entryLevelJobs: 7 };
const pune = { city: 'Pune', latitude: 18.5, longitude: 73.8, openJobs: 10, entryLevelJobs: 0 };
const open = (query = '') => { navigation.query = query; return render(<ExplorePage />); };

beforeEach(() => {
  vi.resetAllMocks();
  showOnMap.mockReturnValue({ show: vi.fn(), remove: vi.fn() });
  api.fetchWorldMap.mockResolvedValue({ countries: [india] });
  api.fetchCountryMap.mockResolvedValue({ country: india, cities: [pune], jobsWithoutCity: 110 });
});

describe('map data and wording', () => {
  it('sizes circles by jobs and finds the bounds', () => {
    expect(circleRadius(100, 100)).toBe(30);
    expect(circleRadius(25, 100)).toBe(18.5);
    expect(boundsOf([])).toBeNull();
    const points = [{ ...india, id: 'IN' }, { id: 'US', name: 'US', latitude: 37, longitude: -93, openJobs: 1 }];
    expect(boundsOf(points)).toEqual([[-93, 21], [78, 37]]);
    expect(toPointFeatures(points, 'IN').features[0]).toMatchObject({ geometry: { coordinates: [78, 21] }, properties: { isSelected: true } });
  });

  it('never invents an amount', () => {
    expect(describeRound({ roundType: 'series-d-or-later', amount: 2500000, currency: 'USD' })).toBe('Series D or later, USD 2,500,000');
    expect(describeRound({ roundType: 'seed', amount: null, currency: null })).toBe('Seed, amount not stated');
    expect(jobsLink({ country: 'IN', city: 'New Delhi' })).toBe('/jobs?country=IN&loc=New+Delhi');
  });
});

describe('ExplorePage', () => {
  it('lists countries, credits GeoNames and opens a country', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: /India/ }));
    expect(navigation.push).toHaveBeenCalledWith('/explore?country=IN', { scroll: false });
    expect(screen.getByText('GeoNames').getAttribute('href')).toBe('https://www.geonames.org/');
    await waitFor(() => expect(showOnMap).toHaveBeenCalled());
  });

  it('does not load the map in the list view', async () => {
    open('show=list');
    await screen.findByRole('button', { name: /India/ });
    expect(showOnMap).not.toHaveBeenCalled();
  });

  it('shows companies of a city and what is known about one', async () => {
    api.fetchCityMap.mockResolvedValue({ country: india, city: 'Pune', companyCount: 1, companies: [{ companyKey: 'acme', companyName: 'Acme', openJobs: 7, entryLevelJobs: 0 }] });
    api.fetchCompanyProfile.mockResolvedValue({
      companyKey: 'acme', companyName: 'Acme', openJobs: 7, entryLevelJobs: 0, countries: [], cities: [], latestJobs: [], yc: null, fundingRounds: [],
      hiringTrend: { direction: 'unknown', newJobsLast4Weeks: 0, newJobsPrevious4Weeks: 0 },
      hiringEmails: [{ email: 'jobs@acme.com', quote: null, sourceType: 'company-site', sourceUrl: 'https://acme.com/careers' }],
    });
    open('country=IN&city=Pune&show=list');
    expect(await screen.findByText(/110 more jobs/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Acme/ }));
    expect(await screen.findByText(/not enough weeks of data/)).toBeTruthy();
    expect(screen.getByText(/where it is published/).getAttribute('href')).toBe('https://acme.com/careers');
  });

  it('says so when there is nothing, or when loading fails', async () => {
    api.fetchFundedStartups.mockResolvedValue({ startups: [], totalStartups: 0, totalPages: 0, currentPage: 1 });
    open('view=funded').unmount();
    open('view=funded');
    expect(await screen.findByText('No funding rounds here yet')).toBeTruthy();
    api.fetchYcCompanies.mockRejectedValue(new Error('Busy'));
    open('view=yc');
    expect(await screen.findByText('Busy')).toBeTruthy();
  });

  it('shows the sample behind every salary', async () => {
    const group = { roleCategory: 'Data', countryCode: 'US', countryName: 'United States', currency: 'USD', typicalMinimum: 150000, typicalMaximum: 200000, median: 189500, sampleSize: 37, companyCount: 7 };
    api.fetchSalaries.mockResolvedValue({ salaries: [group] });
    open('view=salaries');
    expect(await screen.findByText(describePayRange(group))).toBeTruthy();
    expect(screen.getByText('From 37 postings at 7 companies')).toBeTruthy();
  });
});
