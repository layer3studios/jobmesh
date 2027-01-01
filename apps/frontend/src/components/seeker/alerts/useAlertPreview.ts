'use client';
// FILE: src/components/seeker/alerts/useAlertPreview.ts
// What a search would have found in the last 14 days, asked again a moment after
// the last change.
import { useEffect, useState } from 'react';
import { previewAlert } from '../../../api/alerts-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { AlertCriteria, AlertPreview } from '../../../types/job-alerts';
import { hasCriteria } from './alert-text';

const PREVIEW_DELAY_MILLISECONDS = 500;

export function useAlertPreview(criteria: AlertCriteria) {
  const criteriaKey = hasCriteria(criteria) ? JSON.stringify(criteria) : null;
  const [settledKey, setSettledKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSettledKey(criteriaKey), PREVIEW_DELAY_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [criteriaKey]);

  const { value, error, isLoading } = useLoad<AlertPreview>(settledKey, (signal) => previewAlert(JSON.parse(settledKey ?? '{}'), signal));
  const isWaiting = criteriaKey !== null && (isLoading || criteriaKey !== settledKey);
  return { preview: criteriaKey === null ? null : value, error, isWaiting };
}
