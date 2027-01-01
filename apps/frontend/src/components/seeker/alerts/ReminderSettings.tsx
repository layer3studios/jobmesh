'use client';
// FILE: src/components/seeker/alerts/ReminderSettings.tsx
// The two reminder emails. Each switch saves at once.
import { useState } from 'react';
import { fetchReminderSettings, saveReminderSettings } from '../../../api/alerts-api';
import { errorMessage } from '../../../api/seeker-request';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { ReminderSettings as Settings } from '../../../types/job-alerts';
import { Switch, useToast } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { currentTimezone } from './alert-text';

const REMINDERS = [
  { key: 'hasClosingSoonReminders', label: 'A job I saved closes soon' },
  { key: 'hasFollowUpReminders', label: 'It is time to follow up on an application' },
] as const;

export default function ReminderSettings() {
  const { showToast } = useToast();
  const { value: settings, error, isLoading, reload, setValue } = useLoad<Settings>('reminders', fetchReminderSettings);
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = async (patch: Partial<Settings>) => {
    setIsSaving(true);
    try {
      setValue(await saveReminderSettings({ ...patch, timezoneId: settings?.timezoneId ?? currentTimezone() }));
      showToast('success', 'Reminders updated');
    } catch (failure) {
      showToast('error', errorMessage(failure));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <ListSkeleton rowCount={2} rowHeight={40} label="Loading your reminders" />;
  if (error || !settings) return <LoadError title="Your reminders did not load" message={errorMessage(error)} onRetry={reload} />;
  return (
    <div className="ct-form" style={{ paddingTop: 18 }}>
      {REMINDERS.map(({ key, label }) => (
        <Switch key={key} label={label} checked={settings[key]} disabled={isSaving} onChange={(isOn) => void handleChange({ [key]: isOn })} />
      ))}
      <p className="ct-note">We email you, and nobody else. Every email has a link to stop it.</p>
    </div>
  );
}
