// FILE: tests/components/seeker/opportunities.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describeClosing, describeDeadline, describePlace, describeWhoCanApply } from '@/components/seeker/opportunities/programme-text';
import { findGroup, postingsPath, programmesPath } from '@/components/seeker/opportunities/opportunity-groups';
import { PostingSection, ProgrammeSection } from '@/components/seeker/opportunities/OpportunitySections';
import type { Programme } from '@/types/opportunities';

const NOW = new Date('2027-01-02T00:00:00Z');
const programme: Programme = {
  _id: 'p1', title: 'Summer Student Programme', organization: 'CERN', kind: 'research-programme', opportunityType: 'research',
  officialUrl: 'https://example.org/apply', summary: 'Two months.', eligibility: null, countryCodes: [], isRemote: false,
  applyScope: 'unknown', applyCountryCodes: [], opensAt: null, deadlineAt: null, deadlineNote: 'Open all year.', lastCheckedAt: '2026-12-30T00:00:00Z',
};
const answer = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('programme text', () => {
  it('never turns what is not stated into an answer', () => {
    expect(describeDeadline({ ...programme, deadlineNote: null }, NOW).text).toBe('Deadline: not stated');
    expect(describePlace(programme)).toBe('Not stated');
    expect(describeWhoCanApply(programme)).toBe('Not stated');
  });

  it('counts the days and marks the last two weeks', () => {
    expect(describeClosing('2027-01-21T22:59:00Z', NOW)).toEqual({ text: 'Closes 21 Jan 2027 · 20 days left', isClosingSoon: false });
    expect(describeClosing('2027-01-02T20:00:00Z', NOW)).toMatchObject({ text: expect.stringContaining('last day'), isClosingSoon: true });
  });

  it('says when applications have not started', () => {
    expect(describeDeadline({ ...programme, opensAt: '2027-03-15T10:00:00Z', deadlineAt: '2027-03-30T10:00:00Z' }, NOW).text).toBe('Opens 15 Mar 2027, closes 30 Mar 2027');
  });
});

describe('what each tab asks for', () => {
  it('builds both paths', () => {
    expect(programmesPath(findGroup('research'), 'IN')).toBe('/public/opportunities?opportunityType=research&applyFrom=IN');
    expect(postingsPath(findGroup('internship'), 'IN', 10)).toBe('/seeker/jobs?whoCanApply=IN&opportunityType=internship&limit=10');
    expect(findGroup('nonsense').value).toBe('all');
  });
});

describe('sections', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });

  it('shows the official link and when it was checked', async () => {
    fetchMock.mockReturnValue(answer({ data: { opportunities: [programme] } }));
    render(<ProgrammeSection group={findGroup('all')} applyFrom="" />);
    expect((await screen.findByText('Official page')).closest('a')?.getAttribute('href')).toBe('https://example.org/apply');
    expect(screen.getByText('Checked 30 Dec 2026')).toBeTruthy();
    expect(screen.getByText('Open all year.')).toBeTruthy();
  });

  it('can try again after a failure', async () => {
    fetchMock.mockReturnValueOnce(answer({ error: 'Busy' }, 500)).mockReturnValueOnce(answer({ data: { opportunities: [] } }));
    render(<ProgrammeSection group={findGroup('all')} applyFrom="IN" />);
    fireEvent.click(within(await screen.findByRole('alert')).getByText('Try again'));
    expect(await screen.findByText('No open programmes here')).toBeTruthy();
    expect(screen.getByText(/Clear the country/)).toBeTruthy();
  });

  it('has no company postings for fellowships', () => {
    const { container } = render(<PostingSection group={findGroup('fellowship')} applyFrom="" />);
    expect(container.innerHTML).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
