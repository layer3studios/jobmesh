'use client';
// FILE: src/hooks/seeker/useJobAlerts.ts
// The user's alerts and everything that can be done to them.
import { useCallback } from 'react';
import { createAlert, deleteAlert, fetchAlerts, updateAlert } from '../../api/alerts-api';
import type { AlertSettings, JobAlert } from '../../types/job-alerts';
import { useLoad } from '../shared/useLoad';

export function useJobAlerts(isSignedIn: boolean) {
  const { value: alerts, error, isLoading, reload, setValue } = useLoad<JobAlert[]>(isSignedIn ? 'alerts' : null, fetchAlerts);

  const replace = useCallback((changed: JobAlert) => {
    setValue((current) => (current ?? []).map((alert) => (alert.id === changed.id ? changed : alert)));
  }, [setValue]);

  const saveAlert = useCallback(async (settings: AlertSettings, alertId?: string) => {
    if (alertId) { replace(await updateAlert(alertId, settings)); return; }
    const created = await createAlert(settings);
    setValue((current) => [created, ...(current ?? [])]);
  }, [replace, setValue]);

  const setEnabled = useCallback(async (alertId: string, isEnabled: boolean) => {
    replace(await updateAlert(alertId, { isEnabled }));
  }, [replace]);

  const removeAlert = useCallback(async (alertId: string) => {
    await deleteAlert(alertId);
    setValue((current) => (current ?? []).filter((alert) => alert.id !== alertId));
  }, [setValue]);

  return { alerts, error, isLoading, reload, saveAlert, setEnabled, removeAlert };
}
