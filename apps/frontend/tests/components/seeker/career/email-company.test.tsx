// FILE: tests/components/seeker/career/email-company.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as careerApi from '@/api/career-api';
import * as trackerApi from '@/api/tracker-api';
import EmailCompanySection from '@/components/seeker/career/EmailCompanySection';
import { gmailUrl, isEmailAddress, mailtoUrl } from '@/components/seeker/career/email-links';
import { ToastProvider } from '@/components/ui';
import type { IJob } from '@/types';
import type { ColdEmail } from '@/types/career';

const seeker = vi.hoisted(() => ({ appliedJobIds: new Set<string>(), toggleApplied: vi.fn() }));
vi.mock('@/api/career-api');
vi.mock('@/api/tracker-api');
vi.mock('@/context/seeker/SeekerContext', () => ({ useSeeker: () => seeker }));
const api = vi.mocked(careerApi);
const job = { _id: 'j1', JobTitle: 'Engineer', Company: 'Acme' } as IJob;
const email: ColdEmail = {
  to: null, recipientSource: null, publishedContact: null, draft: { subject: 'Engineer role', body: 'Hello,' },
  ai: { status: 'unavailable', taskId: null, result: null, errorCode: null }, remainingToday: 9,
};
const openDraft = () => { render(<ToastProvider><EmailCompanySection job={job} /></ToastProvider>); fireEvent.click(screen.getByText('Write a draft')); };

beforeEach(() => {
  vi.resetAllMocks();
  seeker.appliedJobIds = new Set();
  api.requestColdEmail.mockResolvedValue(email);
  api.fetchRecruiterSearch.mockResolvedValue({ url: 'https://www.linkedin.com/search' });
});

describe('email links', () => {
  it('encode every value', () => {
    const fields = { to: ' hr@acme.example ', subject: 'A & B', body: 'Hi there,\nme+you' };
    expect(new URL(gmailUrl(fields)).searchParams.get('body')).toBe(fields.body);
    expect(new URL(gmailUrl(fields)).searchParams.get('to')).toBe('hr@acme.example');
    expect(mailtoUrl(fields)).toBe('mailto:hr@acme.example?subject=A%20%26%20B&body=Hi%20there%2C%0Ame%2Byou');
  });

  it('a mail address cannot add headers to the link', () => {
    expect(mailtoUrl({ to: 'a@b.c?bcc=x@y.z', subject: '', body: '' })).toMatch(/^mailto:a@b\.c%3Fbcc/);
    expect(isEmailAddress('not an address')).toBe(false);
  });
});

describe('EmailCompanySection', () => {
  it('offers the recruiter search when no address is published, and guesses none', async () => {
    openDraft();
    expect((await screen.findByText(/Find a recruiter at Acme/)).getAttribute('href')).toBe('https://www.linkedin.com/search');
    expect((screen.getByLabelText('To') as HTMLInputElement).value).toBe('');
  });

  it('shows where a published address came from', async () => {
    api.requestColdEmail.mockResolvedValue({
      ...email, to: 'jobs@acme.example', recipientSource: 'published',
      publishedContact: { quote: 'Send your CV', sourceType: 'company-site', sourceUrl: 'https://acme.example/careers', lastSeenAt: '2026-12-30T00:00:00Z' },
    });
    openDraft();
    expect((await screen.findByText('its own page')).getAttribute('href')).toBe('https://acme.example/careers');
  });

  it('puts edits into the Gmail link', async () => {
    openDraft();
    fireEvent.change(await screen.findByLabelText('Subject'), { target: { value: 'New subject' } });
    const href = screen.getByText('Open in Gmail').closest('a')?.href ?? '';
    expect(new URL(href).searchParams.get('su')).toBe('New subject');
  });

  it('a finished AI version waits for a click and keeps the address', async () => {
    api.requestColdEmail.mockResolvedValue({ ...email, ai: { status: 'done', taskId: 't', errorCode: null, result: { subject: 'AI subject', body: 'AI body' } } });
    openDraft();
    fireEvent.change(await screen.findByLabelText('To'), { target: { value: 'hr@acme.example' } });
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('Engineer role');
    fireEvent.click(screen.getByText('Use it'));
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('AI subject');
    expect((screen.getByLabelText('To') as HTMLInputElement).value).toBe('hr@acme.example');
  });

  it('marks a new job as applied, and an applied one as followed up', async () => {
    openDraft();
    fireEvent.click(await screen.findByText('Mark as sent'));
    await waitFor(() => expect(seeker.toggleApplied).toHaveBeenCalledWith('j1'));
    expect(trackerApi.markFollowedUp).not.toHaveBeenCalled();
  });

  it('never un-applies a job that was already applied to', async () => {
    seeker.appliedJobIds = new Set(['j1']);
    openDraft();
    fireEvent.click(await screen.findByText('Mark as sent'));
    await waitFor(() => expect(trackerApi.markFollowedUp).toHaveBeenCalledWith('j1'));
    expect(seeker.toggleApplied).not.toHaveBeenCalled();
  });
});
