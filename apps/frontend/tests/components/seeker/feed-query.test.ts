// What the board asks the job feed for, in the feed's own parameter names.
import { describe, expect, it } from 'vitest';
import { buildFeedQuery } from '@/components/seeker/dashboard/feed-query';
import { DEFAULT_FILTERS, type FilterState } from '@/components/seeker/dashboard/filter-schema';

const query = (patch: Partial<FilterState>, search = '') =>
  Object.fromEntries(buildFeedQuery({ ...DEFAULT_FILTERS, ...patch }, search));

describe('buildFeedQuery', () => {
  it('asks for nothing when nothing is chosen', () => {
    expect(query({})).toEqual({});
  });

  it('sends every new filter under its own name', () => {
    expect(query({
      countries: ['IN', 'US'], locations: ['Pune'], workplace: ['remote', 'unknown'], whoCanApply: ['IN'], visa: ['yes'],
      entryLevel: ['yes', 'unknown'], opportunityType: ['internship'],
    })).toEqual({
      country: 'IN,US', city: 'Pune', workMode: 'remote,unknown', whoCanApply: 'IN', visaSponsorship: 'yes',
      entryLevel: 'yes,unknown', opportunityType: 'internship',
    });
  });

  it('sends pay amounts only together with a currency', () => {
    expect(query({ payMin: '50000' })).toEqual({});
    expect(query({ payCurrency: 'USD', payMin: '50000' })).toEqual({ payCurrency: 'USD', payMin: '50000' });
  });

  it('lets the shorter posting window win', () => {
    expect(query({ newOnly: true })).toEqual({ newThisWeek: 'true' });
    expect(query({ newOnly: true, date: '30d' })).toEqual({ newThisWeek: 'true' });
    expect(query({ newOnly: true, date: '3d' })).toEqual({ date: '3d' });
  });

  it('ignores a one-letter search', () => {
    expect(query({}, 'r')).toEqual({});
    expect(query({}, 'react')).toEqual({ search: 'react' });
  });
});
