'use client';
// FILE: src/components/seeker/alerts/AlertForm.tsx
// What to look for and when to write. Used for a new alert and to change one.
import { COUNTRY_OPTIONS } from '../../../lib/countries';
import type { AlertCriteria, AlertSettings } from '../../../types/job-alerts';
import { Checkbox, Input, Select } from '../../ui';
import { OPPORTUNITY_TYPE_OPTIONS, WORKPLACE_OPTIONS } from '../dashboard/filter-options';
import { HOUR_OPTIONS, WEEKDAY_OPTIONS } from './alert-text';

interface Props {
  settings: AlertSettings;
  onChange: (settings: AlertSettings) => void;
}

const anyOption = (label: string) => ({ value: '', label });
const WORK_MODE_CHOICES = [anyOption('Any work mode'), ...WORKPLACE_OPTIONS.filter((option) => option.value !== 'unknown')];
const TYPE_CHOICES = [anyOption('Any type'), ...OPPORTUNITY_TYPE_OPTIONS];
const FREQUENCY_CHOICES = [{ value: 'daily', label: 'Every day' }, { value: 'weekly', label: 'Once a week' }];

export default function AlertForm({ settings, onChange }: Props) {
  const { criteria } = settings;
  const changeCriteria = (patch: Partial<AlertCriteria>) => onChange({ ...settings, criteria: { ...criteria, ...patch } });

  return (
    <div className="ct-form">
      <Input
        label="Keywords" value={criteria.keywords ?? ''} maxLength={120} placeholder="backend, platform engineer"
        hint="A comma means “or”." onChange={(event) => changeCriteria({ keywords: event.target.value || null })}
      />
      <div className="ct-form__pair">
        <Select
          label="Country" value={criteria.countryCode ?? ''} options={[anyOption('Any country'), ...COUNTRY_OPTIONS]}
          onChange={(event) => changeCriteria({ countryCode: event.target.value || null })}
        />
        <Input
          label="City" value={criteria.city ?? ''} maxLength={60} placeholder="Any city"
          onChange={(event) => changeCriteria({ city: event.target.value || null })}
        />
        <Select
          label="Work mode" value={criteria.workMode ?? ''} options={WORK_MODE_CHOICES}
          onChange={(event) => changeCriteria({ workMode: (event.target.value || null) as AlertCriteria['workMode'] })}
        />
        <Select
          label="Type" value={criteria.opportunityType ?? ''} options={TYPE_CHOICES}
          onChange={(event) => changeCriteria({ opportunityType: (event.target.value || null) as AlertCriteria['opportunityType'] })}
        />
      </div>
      <Select
        label="Only jobs I can apply to from" value={criteria.canApplyFrom ?? ''} options={[anyOption('Do not check'), ...COUNTRY_OPTIONS]}
        onChange={(event) => changeCriteria({ canApplyFrom: event.target.value || null })}
      />
      <Checkbox compact label="Entry-level only" checked={criteria.isEntryLevelOnly} onChange={(isEntryLevelOnly) => changeCriteria({ isEntryLevelOnly })} />
      <Checkbox compact label="Visa sponsored only" checked={criteria.isVisaSponsoredOnly} onChange={(isVisaSponsoredOnly) => changeCriteria({ isVisaSponsoredOnly })} />
      <p className="ct-note">An alert only sends what a job states. Jobs that do not say are left out.</p>
      <div className="ct-form__pair">
        <Select
          label="How often" value={settings.frequency} options={FREQUENCY_CHOICES}
          onChange={(event) => onChange({ ...settings, frequency: event.target.value as AlertSettings['frequency'] })}
        />
        {settings.frequency === 'weekly' && (
          <Select
            label="Day" value={String(settings.weekday)} options={WEEKDAY_OPTIONS}
            onChange={(event) => onChange({ ...settings, weekday: Number(event.target.value) })}
          />
        )}
        <Select
          label="Time" hint={settings.timezoneId} value={String(settings.sendHour)} options={HOUR_OPTIONS}
          onChange={(event) => onChange({ ...settings, sendHour: Number(event.target.value) })}
        />
      </div>
    </div>
  );
}
