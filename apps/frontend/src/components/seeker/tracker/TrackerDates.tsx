'use client';
// FILE: src/components/seeker/tracker/TrackerDates.tsx
// Interview, offer and follow-up dates. Each is saved when its field is left.
import { useState } from 'react';
import type { TrackedApplication, TrackerUpdate } from '../../../types/tracker';
import { Input } from '../../ui';
import { fromDateField, toDateField, toDateTimeField } from './tracker-text';

interface DateFieldProps {
  label: string;
  type: 'date' | 'datetime-local';
  savedValue: string;
  onSave: (value: string) => void;
}

function DateField({ label, type, savedValue, onSave }: DateFieldProps) {
  const [value, setValue] = useState(savedValue);
  return (
    <Input
      label={label} type={type} value={value} onChange={(event) => setValue(event.target.value)}
      onBlur={() => { if (value !== savedValue) onSave(value); }}
    />
  );
}

export default function TrackerDates({ application, onSave }: { application: TrackedApplication; onSave: (changes: TrackerUpdate) => void }) {
  const { interviewAt, offerDeadlineAt, followUp } = application;
  // Keyed by the saved value, so a date changed elsewhere (a new stage) shows at once.
  return (
    <div className="ct-form__pair">
      <DateField
        key={`interview-${interviewAt}`} label="Interview" type="datetime-local" savedValue={toDateTimeField(interviewAt)}
        onSave={(value) => onSave({ interviewAt: fromDateField(value) })}
      />
      <DateField
        key={`offer-${offerDeadlineAt}`} label="Answer the offer by" type="date" savedValue={toDateField(offerDeadlineAt)}
        onSave={(value) => onSave({ offerDeadlineAt: fromDateField(value, '23:59') })}
      />
      <DateField
        key={`follow-up-${followUp.dueAt}`} label="Follow up on" type="date" savedValue={toDateField(followUp.dueAt)}
        onSave={(value) => onSave({ followUpDueAt: fromDateField(value, '08:00') })}
      />
    </div>
  );
}
