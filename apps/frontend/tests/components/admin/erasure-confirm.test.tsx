// FILE: tests/components/admin/erasure-confirm.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as adminDpdpApi from '@/api/admin-dpdp-api';
import DpdpRightsQueue from '@/components/admin/DpdpRightsQueue';
import { ToastProvider } from '@/components/ui';

vi.mock('@/api/admin-dpdp-api');
const api = vi.mocked(adminDpdpApi);
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const request = (cancellableUntil: string) => ({
  id: 'r1', requestType: 'erasure' as const, contactEmail: 'a@example.com', description: '', status: 'submitted',
  submittedAt: inDays(-1), dueBy: inDays(89), fulfilledAt: null, cancellableUntil,
});
const open = () => render(<ToastProvider><DpdpRightsQueue /></ToastProvider>);
beforeEach(() => { vi.resetAllMocks(); });

describe('erasure confirmation', () => {
  it('asks to skip the waiting period in so many words', async () => {
    api.listOpenRightsRequests.mockResolvedValue([request(inDays(6))]);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Process' }));
    expect(api.fulfilRightsRequest).not.toHaveBeenCalled();
    const confirm = screen.getByRole('button', { name: 'Delete for good' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Delete now, without waiting'));
    fireEvent.click(confirm);
    await waitFor(() => expect(api.fulfilRightsRequest).toHaveBeenCalledWith('r1', { isWaitingPeriodSkipped: true }));
  });

  it('never claims the wait was skipped when it is over', async () => {
    api.listOpenRightsRequests.mockResolvedValue([request(inDays(-1))]);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Process' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }));
    await waitFor(() => expect(api.fulfilRightsRequest).toHaveBeenCalledWith('r1', { isWaitingPeriodSkipped: false }));
  });

  it('confirms the bulk run and says who was left out', async () => {
    api.listOpenRightsRequests.mockResolvedValue([request(inDays(6))]);
    api.fulfilAllErasureRequests.mockResolvedValue({ total: 0, successCount: 0, waitingCount: 1, succeeded: [], failed: [] });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Process all pending' }));
    expect(api.fulfilAllErasureRequests).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }));
    expect(await screen.findByText(/1 can still cancel/)).toBeTruthy();
  });
});
