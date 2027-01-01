// FILE: tests/components/seeker/career/match-section.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as careerApi from '@/api/career-api';
import { SeekerApiError } from '@/api/seeker-api';
import MatchSection from '@/components/seeker/career/MatchSection';
import { ToastProvider } from '@/components/ui';
import type { IJob } from '@/types';
import type { AiTask, JobMatch } from '@/types/career';

vi.mock('@/api/career-api');
const api = vi.mocked(careerApi);
const job = { _id: 'j1', JobTitle: 'Engineer', Company: 'Acme' } as IJob;
const emptySkills = { found: [], missing: [], foundCount: 0, totalCount: 0 };
const match: JobMatch = {
  blockers: [{ type: 'country', status: 'blocked', message: 'Only people in Netherlands can apply.', quote: 'Netherlands only' }],
  checks: [
    { type: 'country', status: 'blocked', message: 'Only people in Netherlands can apply.', quote: 'Netherlands only' },
    { type: 'visa', status: 'unknown', message: 'Not checked.', quote: null },
  ],
  skills: { found: ['React'], missing: ['AWS'], foundCount: 1, totalCount: 2, label: '1 of 2 skills', source: 'job_text', niceToHave: emptySkills },
  workCountries: { countryCodes: ['IN'], source: 'resume_location' },
};
const task = <Result,>(status: AiTask<Result>['status'], result: Result | null = null): AiTask<Result> => ({ status, taskId: 't1', result, errorCode: null });
const line = { lineId: 'l1', text: 'Responsible for billing', entryName: 'Zeta', issues: [{ code: 'WEAK_OPENING', advice: 'Start with what you did.' }] };
const renderSection = () => render(<ToastProvider><MatchSection job={job} /></ToastProvider>);

beforeEach(() => { vi.resetAllMocks(); api.fetchJobMatch.mockResolvedValue(match); });

describe('MatchSection', () => {
  it('puts blockers before everything else, with the words of the posting', async () => {
    const { container } = renderSection();
    await screen.findByText('One thing rules you out');
    const text = container.textContent ?? '';
    expect(text.indexOf('Only people in Netherlands')).toBeLessThan(text.indexOf('1 of 2 skills'));
    expect(text.match(/Only people in Netherlands/g)).toHaveLength(1);
    expect(screen.getByText('Netherlands only')).toBeTruthy();
  });

  it('shows an unknown check as not stated', async () => {
    renderSection();
    expect((await screen.findByText('Not checked.')).closest('li')?.textContent).toContain('Not stated');
  });

  it('asks for a resume when there is none', async () => {
    api.fetchJobMatch.mockRejectedValue(new SeekerApiError(400, 'NO_PROFILE', 'No profile'));
    renderSection();
    expect((await screen.findByText('Add your resume')).getAttribute('href')).toBe('/resume');
  });

  it('keeps the advice from rules when AI is off', async () => {
    api.requestSuggestions.mockResolvedValue({ match, ai: task('unavailable') });
    api.requestResumeFixes.mockResolvedValue({ lines: [line], ai: task('unavailable') });
    renderSection();
    fireEvent.click(await screen.findByText('Suggest fixes to my resume'));
    expect(await screen.findByText('Start with what you did.')).toBeTruthy();
    expect(screen.getAllByText(/AI is off right now/)).toHaveLength(2);
  });

  it('waits for the AI and then shows its wording', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.requestSuggestions.mockResolvedValue({ match, ai: task('done', { suggestions: [{ action: 'Name React first.', reason: 'The job asks for it.' }] }) });
    api.requestResumeFixes.mockResolvedValue({ lines: [line], ai: task('queued') });
    api.fetchAiTask.mockResolvedValue(task('done', { rewrites: [{ lineId: 'l1', originalText: line.text, suggestedText: 'Built billing' }], rejectedCount: 1 }));
    renderSection();
    fireEvent.click(await screen.findByText('Suggest fixes to my resume'));
    expect(await screen.findByText(/Working on better wording/)).toBeTruthy();
    expect(screen.getByText('Name React first.')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(3000);
    expect(await screen.findByText('Built billing')).toBeTruthy();
    expect(screen.getByText(/We threw away 1/)).toBeTruthy();
    vi.useRealTimers();
  });

  it('saves the countries and compares again', async () => {
    api.saveWorkCountries.mockResolvedValue({ countryCodes: [], source: 'saved' });
    renderSection();
    fireEvent.click(await screen.findByText('Change countries'));
    fireEvent.click(screen.getByLabelText('Remove India'));
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(api.fetchJobMatch).toHaveBeenCalledTimes(2));
    expect(api.saveWorkCountries).toHaveBeenCalledWith([]);
  });
});
