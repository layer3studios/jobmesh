// FILE: tests/components/seeker/account/account-pages.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as accountApi from '@/api/seeker-account-api';
import * as dpdpApi from '@/api/dpdp-api';
import ConnectedAppsPage from '@/components/seeker/account/ConnectedAppsPage';
import SavedAnswersPage from '@/components/seeker/account/SavedAnswersPage';
import { toAnswerKey } from '@/components/seeker/account/answer-key';
import AccountDeletion from '@/components/seeker/consent/AccountDeletion';
import { ToastProvider } from '@/components/ui';
import type { RightsRequest } from '@/types/dpdp';

vi.mock('@/api/seeker-account-api');
vi.mock('@/api/dpdp-api');
const session = vi.hoisted(() => ({ currentUser: null as { name: string } | null }));
vi.mock('@/context/seeker/SeekerContext', () => ({ useSeeker: () => session }));
const account = vi.mocked(accountApi);
const dpdp = vi.mocked(dpdpApi);
const show = (page: React.ReactElement) => render(<ToastProvider>{page}</ToastProvider>);
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const deletion = (changes: Partial<RightsRequest> = {}): RightsRequest => ({
  id: 'r1', requestType: 'erasure', contactEmail: 'a@example.com', description: '', status: 'submitted', submittedAt: inDays(0), dueBy: inDays(90),
  fulfilledAt: null, cancellableUntil: inDays(7), cancelledAt: null, createdAt: inDays(0), ...changes,
});

beforeEach(() => { vi.resetAllMocks(); session.currentUser = { name: 'Asha' }; });

describe('saved answers', () => {
  it('makes a key the server accepts and never reuses one', () => {
    expect(toAnswerKey('Où habitez-vous ?', [])).toMatch(/^[a-z0-9]+(?:_[a-z0-9]+)*$/);
    expect(toAnswerKey('Why us?', ['why_us', 'why_us_2'])).toBe('why_us_3');
    expect(toAnswerKey('आप कहाँ रहते हैं?', [])).toBe('question');
  });

  it('answers a common question', async () => {
    account.fetchSavedAnswers.mockResolvedValue({ answers: [], suggestedQuestions: [{ answerKey: 'notice_period', question: 'When can you start?' }] });
    show(<SavedAnswersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Answer: When can you start?' }));
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: ' Immediately ' } });
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(account.saveAnswer).toHaveBeenCalledWith({ answerKey: 'notice_period', question: 'When can you start?', answer: 'Immediately' }));
  });
});

describe('connected apps', () => {
  it('shows the guide to a guest, without asking for their apps', () => {
    session.currentUser = null;
    show(<ConnectedAppsPage />);
    expect(screen.getByText('In Claude')).toBeTruthy();
    expect(screen.getByText(/Sign in to see and disconnect/)).toBeTruthy();
    expect(account.fetchConnectedApps).not.toHaveBeenCalled();
  });

  it('disconnects an app after a question', async () => {
    account.fetchConnectedApps.mockResolvedValue([{ id: 'c1', name: 'Claude', host: 'claude.ai', scopes: ['jobmesh.read'], connectedAt: inDays(-1), lastRenewedAt: null }]);
    account.disconnectApp.mockResolvedValue({ isDisconnected: true });
    show(<ConnectedAppsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Claude' }));
    expect(account.disconnectApp).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Disconnect' }).at(-1)!);
    expect(await screen.findByText(/No app is connected/)).toBeTruthy();
  });
});

describe('account deletion', () => {
  it('needs a tick, then asks the server', async () => {
    dpdp.listRightsRequests.mockResolvedValue([]);
    dpdp.submitRightsRequest.mockResolvedValue(deletion());
    show(<AccountDeletion />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    const confirm = screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/I understand/));
    fireEvent.click(confirm);
    await waitFor(() => expect(dpdp.submitRightsRequest).toHaveBeenCalledWith({ requestType: 'erasure', description: '' }));
  });

  it('offers Cancel during the seven days and not after', async () => {
    dpdp.listRightsRequests.mockResolvedValue([deletion()]);
    dpdp.cancelRightsRequest.mockResolvedValue(deletion({ status: 'cancelled' }));
    const first = show(<AccountDeletion />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel the deletion' }));
    await waitFor(() => expect(dpdp.cancelRightsRequest).toHaveBeenCalledWith('r1'));
    first.unmount();
    dpdp.listRightsRequests.mockResolvedValue([deletion({ cancellableUntil: inDays(-1) })]);
    show(<AccountDeletion />);
    expect(await screen.findByText(/can no longer be cancelled/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
