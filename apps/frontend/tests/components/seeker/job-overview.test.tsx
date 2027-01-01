// The facts table of a job: every answer carries its quote, and a silent posting
// says "Not stated" — never a yes.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Overview from '@/components/seeker/JobDetailPanel/Overview';
import { compactJobBadges } from '@/components/seeker/dashboard/job-badges';
import type { IJob } from '@/types';

const SILENT_JOB = {
  _id: '1', JobID: '1', JobTitle: 'Engineer', Company: 'Acme', Location: 'Pune', ApplicationURL: 'https://acme.example', PostedDate: null,
  workMode: 'unknown', applyScope: 'unknown', applyCountryCodes: [], visaSponsorship: 'unknown', entryLevel: 'unknown',
  opportunityType: 'job', closesAt: null, payCurrency: null,
} as IJob;

const row = (label: string) => screen.getByText(label).closest('.jb-kv__row')!.querySelector('dd')!;
const show = (job: Partial<IJob>) => render(<Overview job={{ ...SILENT_JOB, ...job }} />);

describe('job overview', () => {
  it('says "Not stated" for everything the posting leaves out', () => {
    show({});
    for (const label of ['Work mode', 'Can apply', 'Visa', 'Level', 'Pay']) expect(row(label).textContent).toBe('Not stated');
    expect(screen.queryByText('Closes')).toBeNull();
  });

  it('shows each answer with the words of the posting', () => {
    show({
      workMode: 'remote', workModeQuote: 'Fully remote', visaSponsorship: 'yes', visaSponsorshipQuote: 'We sponsor visas',
      entryLevel: 'no', entryLevelQuote: '5+ years', applyScope: 'countries', applyCountryCodes: ['IN', 'NP'], applyQuote: 'India or Nepal',
      closesAt: '2027-02-01T23:59:59.000Z', closesAtQuote: 'Apply by 1 February',
    });
    expect(row('Work mode').textContent).toBe('RemoteFully remote');
    expect(row('Visa').textContent).toBe('SponsoredWe sponsor visas');
    expect(row('Level').textContent).toBe('Needs experience5+ years');
    expect(row('Can apply').textContent).toBe('People in India and NepalIndia or Nepal');
    expect(row('Closes').textContent).toBe('1 Feb 2027Apply by 1 February');
  });

  it('writes pay in the currency and period of the posting', () => {
    show({ payCurrency: 'GBP', payMinimum: 116000, payMaximum: 174000, payPeriod: 'year', payQuote: '£116,000 to £174,000' });
    expect(row('Pay').textContent).toBe('£116,000 – £174,000 a year£116,000 to £174,000');
  });
});

describe('list badges', () => {
  it('marks only what the posting states, and never an unknown', () => {
    expect(compactJobBadges(SILENT_JOB)).toEqual([]);
    expect(compactJobBadges({ ...SILENT_JOB, visaSponsorship: 'yes', visaSponsorshipQuote: 'We sponsor visas', entryLevel: 'yes' })
      .map(({ label, title }) => [label, title])).toEqual([['Visa sponsored', 'From the posting: “We sponsor visas”'], ['Entry-level', undefined]]);
  });
});
