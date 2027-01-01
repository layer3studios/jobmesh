// FILE: src/components/seeker/opportunities/PostingRow.tsx
// An internship, apprenticeship or research job from a company board.
import Link from 'next/link';
import type { IJob } from '../../../types';
import { Badge } from '../../ui';
import { NOT_STATED, OPPORTUNITY_TYPE_OPTIONS, labelOf } from '../dashboard/filter-options';
import { whoCanApplyFact } from '../JobDetailPanel/job-fact-text';
import { describeClosing } from './programme-text';

export default function PostingRow({ job }: { job: IJob }) {
  const closing = job.closesAt ? describeClosing(job.closesAt) : null;
  return (
    <li className="ct-row">
      <div className="ct-row__main">
        <h3 className="ct-row__title"><Link href={`/jobs/${job._id}`}>{job.JobTitle}</Link></h3>
        <p className="ct-row__text">{job.Company} · {job.Location || NOT_STATED}</p>
        <p className="ct-meta">
          {job.opportunityType && <span>{labelOf(OPPORTUNITY_TYPE_OPTIONS, job.opportunityType)}</span>}
          {closing?.isClosingSoon ? <Badge variant="warning">{closing.text}</Badge> : <span>{closing?.text ?? `Deadline: ${NOT_STATED.toLowerCase()}`}</span>}
          <span>Can apply: <b>{whoCanApplyFact(job).text ?? NOT_STATED}</b></span>
        </p>
      </div>
    </li>
  );
}
