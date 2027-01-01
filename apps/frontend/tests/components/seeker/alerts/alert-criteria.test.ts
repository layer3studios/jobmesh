// FILE: tests/components/seeker/alerts/alert-criteria.test.ts
import { describe, expect, it } from 'vitest';
import { describeCriteria, describeSchedule, describeState, EMPTY_CRITERIA, hasCriteria } from '@/components/seeker/alerts/alert-text';
import { criteriaFromFilters } from '@/components/seeker/alerts/criteria-from-filters';
import { DEFAULT_FILTERS } from '@/components/seeker/dashboard/filter-state';
import type { JobAlert } from '@/types/job-alerts';

describe('criteriaFromFilters', () => {
  it('moves every filter an alert can hold', () => {
    const { criteria, leftOut } = criteriaFromFilters({
      ...DEFAULT_FILTERS, search: ' backend ', countries: ['IN'], locations: ['Pune'], workplace: ['remote'],
      opportunityType: ['internship'], entryLevel: ['yes'], visa: ['yes'], whoCanApply: ['IN'],
    });
    expect(criteria).toEqual({
      keywords: 'backend', countryCode: 'IN', city: 'Pune', workMode: 'remote', opportunityType: 'internship',
      isEntryLevelOnly: true, isVisaSponsoredOnly: true, canApplyFrom: 'IN',
    });
    expect(leftOut).toEqual([]);
  });

  it('turns tech chips into keywords joined by "or"', () => {
    expect(criteriaFromFilters({ ...DEFAULT_FILTERS, techStack: ['react', 'go'] }).criteria.keywords).toBe('react, go');
  });

  it('names what it leaves out and never widens "no" or "not stated" into yes', () => {
    const { criteria, leftOut } = criteriaFromFilters({
      ...DEFAULT_FILTERS, role: 'backend', countries: ['IN', 'US'], visa: ['no'], entryLevel: ['yes', 'unknown'],
      whoCanApply: ['worldwide'], workplace: ['unknown'], payCurrency: 'USD',
    });
    expect(criteria).toEqual(EMPTY_CRITERIA);
    expect(leftOut).toEqual(['Role', 'Work mode: choose one', 'Country: choose one', 'Who can apply', 'Level', 'Visa', 'Pay']);
  });
});

describe('alert text', () => {
  const alert: JobAlert = {
    id: '1', name: 'Backend', criteria: { ...EMPTY_CRITERIA, keywords: 'backend', countryCode: 'IN' }, frequency: 'weekly',
    weekday: 2, sendHour: 9, timezoneId: 'UTC', isEnabled: true, disabledReason: null, nextRunAt: '2027-01-05T09:00:00Z', lastRunAt: null,
  };

  it('describes the search and the schedule', () => {
    expect(describeCriteria(alert.criteria)).toEqual(['“backend”', 'India']);
    expect(describeSchedule(alert)).toBe('Every Tuesday at 09:00');
    expect(describeSchedule({ ...alert, frequency: 'daily' })).toBe('Every day at 09:00');
  });

  it('says why an alert is not running', () => {
    expect(describeState(alert)).toMatch(/^Next check/);
    expect(describeState({ ...alert, isEnabled: false, nextRunAt: null })).toBe('Paused');
    expect(describeState({ ...alert, isEnabled: false, disabledReason: 'email_undeliverable' })).toMatch(/did not arrive/);
  });

  it('knows an empty search', () => {
    expect(hasCriteria(EMPTY_CRITERIA)).toBe(false);
    expect(hasCriteria({ ...EMPTY_CRITERIA, keywords: '  ' })).toBe(false);
    expect(hasCriteria({ ...EMPTY_CRITERIA, isEntryLevelOnly: true })).toBe(true);
  });
});
