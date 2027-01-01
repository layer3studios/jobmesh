// FILE: tests/components/seeker/tracker/application-drawer.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as careerApi from '@/api/career-api';
import * as trackerApi from '@/api/tracker-api';
import { groupByCompany, type PipelineJob } from '@/components/seeker/PipelineView/group-by-company';
import { STAGE_ORDER } from '@/components/seeker/pipeline-stages';
import ApplicationDrawer from '@/components/seeker/tracker/ApplicationDrawer';
import { describeEvent, describeFollowUp, fromDateField, toDateField, toDateTimeField } from '@/components/seeker/tracker/tracker-text';
import { ToastProvider } from '@/components/ui';
import type { TrackedApplication } from '@/types/tracker';

vi.mock('@/api/tracker-api');
vi.mock('@/api/career-api');
const api = vi.mocked(trackerApi);
const application: TrackedApplication = {
  jobId: 'j1', jobTitle: 'React Developer', company: 'Acme', location: 'Pune', applicationUrl: null, stage: 'applied',
  appliedAt: '2026-12-24T10:00:00Z', stageUpdatedAt: '2026-12-24T10:00:00Z', notes: 'Old note', interviewAt: null, offerDeadlineAt: null,
  followUp: { dueAt: '2026-12-29T10:00:00Z', isDue: true, lastSentAt: null },
  history: [{ at: '2026-12-24T10:00:00Z', type: 'stage_changed', from: 'applied', to: 'assessment' }],
};
const onChanged = vi.fn();
const openDrawer = () => render(<ToastProvider><ApplicationDrawer jobId="j1" title="React Developer" onClose={vi.fn()} onChanged={onChanged} /></ToastProvider>);

beforeEach(() => { vi.resetAllMocks(); api.fetchTrackedApplication.mockResolvedValue(application); });

describe('tracker text', () => {
  it('round-trips dates through the form fields', () => {
    const iso = fromDateField('2027-01-08T12:30');
    expect(toDateTimeField(iso)).toBe('2027-01-08T12:30');
    expect(toDateField(fromDateField('2027-01-08', '23:59'))).toBe('2027-01-08');
    expect(fromDateField('')).toBeNull();
  });

  it('describes history and follow-ups', () => {
    expect(describeEvent(application.history![0])).toBe('Applied → Assessment');
    expect(describeEvent({ at: '', type: 'date_set', field: 'interviewAt', value: null })).toBe('Interview date removed');
    expect(describeFollowUp(application.followUp)).toMatch(/due since 29 Dec 2026/);
    expect(describeFollowUp({ dueAt: null, isDue: false, lastSentAt: null })).toMatch(/No follow-up planned/);
  });
});

describe('the two new stages', () => {
  const job = (jobId: string, company: string, stage: string): PipelineJob => ({
    jobId, company, stage, jobTitle: 'Dev', location: null, department: null, applicationURL: null,
    stageUpdatedAt: '2026-12-24T10:00:00Z', appliedAt: '2026-12-24T10:00:00Z', isListingActive: true,
  });
  it('are offered, count as active and as closed', () => {
    expect(STAGE_ORDER).toEqual(expect.arrayContaining(['assessment', 'withdrawn']));
    const groups = groupByCompany([job('1', 'Gone', 'withdrawn'), job('2', 'Plain', 'applied'), job('3', 'Busy', 'assessment')]);
    expect(groups.map((group) => group.company)).toEqual(['Busy', 'Plain', 'Gone']);
    expect(groups[0]).toMatchObject({ hasActive: true, bestStage: 'assessment' });
  });
});

describe('ApplicationDrawer', () => {
  it('saves a new stage and tells the list', async () => {
    const changed = { ...application, stage: 'withdrawn' as const };
    api.updateTrackedApplication.mockResolvedValue(changed);
    openDrawer();
    fireEvent.change(await screen.findByLabelText('Stage'), { target: { value: 'withdrawn' } });
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(changed));
    expect(api.updateTrackedApplication).toHaveBeenCalledWith('j1', { stage: 'withdrawn' });
  });

  it('saves notes only when they changed', async () => {
    api.updateTrackedApplication.mockResolvedValue({ ...application, notes: 'New' });
    openDrawer();
    const button = (await screen.findByText('Save notes')).closest('button')!;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'New' } });
    fireEvent.click(button);
    await waitFor(() => expect(api.updateTrackedApplication).toHaveBeenCalledWith('j1', { notes: 'New' }));
  });

  it('writes a follow-up draft and records that it was sent', async () => {
    vi.mocked(careerApi).fetchRecruiterSearch.mockResolvedValue({ url: 'https://www.linkedin.com/search' });
    api.requestFollowUpDraft.mockResolvedValue({ to: null, recipientSource: null, draft: { subject: 'Following up', body: 'Hello' } });
    api.markFollowedUp.mockResolvedValue({ ...application, followUp: { dueAt: null, isDue: false, lastSentAt: '2027-01-02T00:00:00Z' } });
    openDrawer();
    fireEvent.click(await screen.findByText('Write a follow-up'));
    expect((await screen.findByLabelText('Subject') as HTMLInputElement).value).toBe('Following up');
    fireEvent.click(screen.getByText('I followed up'));
    expect(await screen.findByText(/You followed up on/)).toBeTruthy();
  });

  it('shows interview questions from rules while AI is off', async () => {
    vi.mocked(careerApi).requestInterviewPrep.mockResolvedValue({
      basic: { questions: [{ type: 'project', question: 'Walk me through Campus Shop.', howToAnswer: 'Your part.' }], topics: [{ name: 'React', isOnResume: true }] },
      ai: { status: 'unavailable', taskId: null, result: null, errorCode: null },
    });
    openDrawer();
    fireEvent.click(await screen.findByText('Show questions to prepare'));
    expect(await screen.findByText('Walk me through Campus Shop.')).toBeTruthy();
    expect(screen.getByText(/AI is off right now/)).toBeTruthy();
  });

  it('can load again after a failure', async () => {
    api.fetchTrackedApplication.mockRejectedValueOnce(new Error('Busy'));
    openDrawer();
    fireEvent.click(await screen.findByText('Try again'));
    expect(await screen.findByLabelText('Stage')).toBeTruthy();
  });
});
