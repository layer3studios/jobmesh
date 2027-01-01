// FILE: src/components/seeker/opportunities/ProgrammeRow.tsx
import { ArrowUpRight } from 'lucide-react';
import type { Programme } from '../../../types/opportunities';
import { Badge, Button } from '../../ui';
import { describeDeadline, describePlace, describeWhoCanApply, formatDay, kindLabel } from './programme-text';

export default function ProgrammeRow({ programme }: { programme: Programme }) {
  const deadline = describeDeadline(programme);
  return (
    <li className="ct-row">
      <div className="ct-row__main">
        <p className="ct-meta"><span>{kindLabel(programme.kind)}</span><span>{programme.organization}</span></p>
        <h3 className="ct-row__title">{programme.title}</h3>
        <p className="ct-meta" style={{ color: 'var(--ink)' }}>
          {deadline.isClosingSoon ? <Badge variant="warning">{deadline.text}</Badge> : <span>{deadline.text}</span>}
        </p>
        {programme.deadlineAt && programme.deadlineNote && <p className="ct-row__text">{programme.deadlineNote}</p>}
        <p className="ct-row__text">{programme.summary}</p>
        {programme.eligibility && <p className="ct-row__text"><b>Who it is for.</b> {programme.eligibility}</p>}
        <p className="ct-meta">
          <span>Can apply: <b>{describeWhoCanApply(programme)}</b></span>
          <span>Where: <b>{describePlace(programme)}</b></span>
        </p>
      </div>
      <div className="ct-row__actions ct-row__actions--stack">
        <Button as="a" href={programme.officialUrl} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm" iconRight={<ArrowUpRight size={13} />}>
          Official page
        </Button>
        <span className="ct-meta">Checked {formatDay(programme.lastCheckedAt)}</span>
      </div>
    </li>
  );
}
