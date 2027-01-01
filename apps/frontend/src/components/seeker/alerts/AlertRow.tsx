'use client';
// FILE: src/components/seeker/alerts/AlertRow.tsx
import { useState } from 'react';
import { Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { JobAlert } from '../../../types/job-alerts';
import { Button } from '../../ui';
import { describeCriteria, describeSchedule, describeState } from './alert-text';

interface Props {
  alert: JobAlert;
  onEdit: () => void;
  onDelete: () => void;
  onSetEnabled: (isEnabled: boolean) => Promise<void>;
}

export default function AlertRow({ alert, onEdit, onDelete, onSetEnabled }: Props) {
  const [isChanging, setIsChanging] = useState(false);

  const handleToggle = async () => {
    setIsChanging(true);
    await onSetEnabled(!alert.isEnabled);
    setIsChanging(false);
  };

  return (
    <li className="ct-row" data-quiet={!alert.isEnabled}>
      <div className="ct-row__main">
        <h3 className="ct-row__title">{alert.name}</h3>
        <div className="ct-tags">{describeCriteria(alert.criteria).map((part) => <span key={part} className="ct-tag">{part}</span>)}</div>
        <p className="ct-meta"><span>{describeSchedule(alert)}</span><span>{describeState(alert)}</span></p>
      </div>
      <div className="ct-row__actions">
        <Button
          variant="secondary" size="sm" loading={isChanging} onClick={handleToggle} aria-label={`${alert.isEnabled ? 'Pause' : 'Resume'} ${alert.name}`}
          iconLeft={alert.isEnabled ? <Pause size={13} /> : <Play size={13} />}
        >
          {alert.isEnabled ? 'Pause' : 'Resume'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Change ${alert.name}`} iconLeft={<Pencil size={13} />}>Change</Button>
        <Button variant="ghost" size="sm" onClick={onDelete} aria-label={`Delete ${alert.name}`} iconLeft={<Trash2 size={13} />}>Delete</Button>
      </div>
    </li>
  );
}
