'use client';
// FILE: src/components/seeker/tracker/DueFollowUps.tsx
// The applications that have waited long enough for a follow-up.
import type { TrackedApplication } from '../../../types/tracker';
import { Button } from '../../ui';
import { formatDate } from './tracker-text';

interface Props {
  applications: TrackedApplication[];
  onOpen: (application: TrackedApplication) => void;
}

export default function DueFollowUps({ applications, onOpen }: Props) {
  return (
    <ul className="ct-list">
      {applications.map((application) => (
        <li key={application.jobId} className="ct-row">
          <div className="ct-row__main">
            <h3 className="ct-row__title">{application.jobTitle}</h3>
            <p className="ct-row__text">{application.company}{application.followUp.dueAt && ` · due since ${formatDate(application.followUp.dueAt)}`}</p>
          </div>
          <div className="ct-row__actions">
            <Button variant="secondary" size="sm" onClick={() => onOpen(application)} aria-label={`Follow up on ${application.jobTitle}`}>Follow up</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
