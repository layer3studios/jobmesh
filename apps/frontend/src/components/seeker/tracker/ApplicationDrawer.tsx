'use client';
// FILE: src/components/seeker/tracker/ApplicationDrawer.tsx
// One application: stage, notes, dates, follow-up, interview prep and history.
// Every change is saved at once and the answer of the server is what is shown.
import { useState, type ReactNode } from 'react';
import { errorMessage } from '../../../api/seeker-request';
import { fetchTrackedApplication, markFollowedUp, updateTrackedApplication } from '../../../api/tracker-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { TrackedApplication, TrackerUpdate } from '../../../types/tracker';
import { Drawer, Select, useToast } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { STAGES, STAGE_ORDER, type StageName } from '../pipeline-stages';
import FollowUpSection from './FollowUpSection';
import InterviewPrepSection from './InterviewPrepSection';
import TrackerDates from './TrackerDates';
import TrackerNotes from './TrackerNotes';
import { describeEvent, formatDate } from './tracker-text';

interface Props {
  jobId: string;
  title: string;
  onClose: () => void;
  /** Tells the list behind what changed. */
  onChanged: (application: TrackedApplication) => void;
}

const STAGE_CHOICES = STAGE_ORDER.map((stage) => ({ value: stage, label: STAGES[stage].label }));

function Part({ label, children }: { label: string; children: ReactNode }) {
  return <section><p className="jb-section__label">{label}</p>{children}</section>;
}

export default function ApplicationDrawer({ jobId, title, onClose, onChanged }: Props) {
  const { showToast } = useToast();
  const { value: application, error, isLoading, reload, setValue } = useLoad(jobId, (signal) => fetchTrackedApplication(jobId, signal));
  const [isSaving, setIsSaving] = useState(false);

  const save = async (send: () => Promise<TrackedApplication>, message: string) => {
    setIsSaving(true);
    try {
      const changed = await send();
      setValue(changed);
      onChanged(changed);
      showToast('success', message);
    } catch (failure) {
      showToast('error', errorMessage(failure));
    } finally {
      setIsSaving(false);
    }
  };
  const update = (changes: TrackerUpdate, message: string) => void save(() => updateTrackedApplication(jobId, changes), message);

  return (
    <Drawer isOpen onClose={onClose} title={title} width="lg">
      {isLoading ? <ListSkeleton rowCount={5} label="Loading this application" />
        : error || !application ? <LoadError title="This application did not load" message={error?.message ?? ''} onRetry={reload} /> : (
          <div className="ct-form" style={{ gap: 28 }}>
            <div className="ct-form">
              <p className="ct-note">
                {application.company}{application.location && ` · ${application.location}`}
                {application.appliedAt && ` · applied ${formatDate(application.appliedAt)}`}
              </p>
              <Select
                label="Stage" value={application.stage} options={STAGE_CHOICES} disabled={isSaving}
                onChange={(event) => update({ stage: event.target.value as StageName }, 'Stage updated')}
              />
            </div>
            <Part label="Notes">
              <TrackerNotes savedNotes={application.notes} isSaving={isSaving} onSave={(notes) => update({ notes }, 'Notes saved')} />
            </Part>
            <Part label="Dates"><TrackerDates application={application} onSave={(changes) => update(changes, 'Date saved')} /></Part>
            <Part label="Follow up">
              <FollowUpSection application={application} isSaving={isSaving} onFollowedUp={() => void save(() => markFollowedUp(jobId), 'Follow-up saved')} />
            </Part>
            <Part label="Interview prep"><InterviewPrepSection jobId={jobId} /></Part>
            {Boolean(application.history?.length) && (
              <Part label="History">
                <ul className="ct-list">
                  {application.history?.map((event, index) => (
                    <li key={`${event.at}-${index}`} className="ct-meta" style={{ padding: '6px 0' }}><span>{formatDate(event.at)}</span><b>{describeEvent(event)}</b></li>
                  ))}
                </ul>
              </Part>
            )}
          </div>
        )}
    </Drawer>
  );
}
