// FILE: tests/components/seeker/alerts/alerts-page.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AlertsPage from '@/components/seeker/alerts/AlertsPage';
import { EMPTY_CRITERIA } from '@/components/seeker/alerts/alert-text';
import { ToastProvider } from '@/components/ui';
import * as alertsApi from '@/api/alerts-api';

vi.mock('@/api/alerts-api');
vi.mock('@/context/seeker/SeekerContext', () => ({ useSeeker: () => ({ currentUser: { id: 'u' } }) }));

const api = vi.mocked(alertsApi);
const alert = {
  id: 'a1', name: 'Backend in India', criteria: { ...EMPTY_CRITERIA, keywords: 'backend' }, frequency: 'daily' as const, weekday: 1,
  sendHour: 8, timezoneId: 'UTC', isEnabled: true, disabledReason: null, nextRunAt: '2027-01-05T08:00:00Z', lastRunAt: null,
};
const renderPage = () => render(<ToastProvider><AlertsPage /></ToastProvider>);

beforeEach(() => {
  vi.resetAllMocks();
  api.fetchAlerts.mockResolvedValue([alert]);
  api.fetchReminderSettings.mockResolvedValue({ hasClosingSoonReminders: false, hasFollowUpReminders: false, timezoneId: null });
  api.previewAlert.mockResolvedValue({ matchCount: 2, jobs: [] });
});

describe('AlertsPage', () => {
  it('shows the empty state to a new user', async () => {
    api.fetchAlerts.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('No alerts yet')).toBeTruthy();
  });

  it('shows a failure and loads again on request', async () => {
    api.fetchAlerts.mockRejectedValueOnce(new Error('Could not reach JobMesh.'));
    renderPage();
    const failure = await screen.findByRole('alert');
    fireEvent.click(within(failure).getByText('Try again'));
    expect(await screen.findByText('Backend in India')).toBeTruthy();
  });

  it('pauses an alert', async () => {
    api.updateAlert.mockResolvedValue({ ...alert, isEnabled: false, nextRunAt: null });
    renderPage();
    fireEvent.click(await screen.findByLabelText('Pause Backend in India'));
    expect(await screen.findByLabelText('Resume Backend in India')).toBeTruthy();
    expect(api.updateAlert).toHaveBeenCalledWith('a1', { isEnabled: false });
  });

  it('asks before it deletes', async () => {
    api.deleteAlert.mockResolvedValue({ isDeleted: true });
    renderPage();
    fireEvent.click(await screen.findByLabelText('Delete Backend in India'));
    expect(api.deleteAlert).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Delete'));
    expect(await screen.findByText('No alerts yet')).toBeTruthy();
  });

  it('keeps the dialog open when saving fails', async () => {
    api.updateAlert.mockRejectedValue(new Error('Choose at least one thing to search for'));
    renderPage();
    fireEvent.click(await screen.findByLabelText('Change Backend in India'));
    fireEvent.click(screen.getByText('Save alert'));
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByText(/Choose at least one/)).toBeTruthy());
  });

  it('turns a reminder on with the time zone of the browser', async () => {
    api.saveReminderSettings.mockResolvedValue({ hasClosingSoonReminders: true, hasFollowUpReminders: false, timezoneId: 'UTC' });
    renderPage();
    fireEvent.click(await screen.findByRole('switch', { name: 'A job I saved closes soon' }));
    await waitFor(() => expect(api.saveReminderSettings).toHaveBeenCalledWith({
      hasClosingSoonReminders: true, timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }));
  });
});
