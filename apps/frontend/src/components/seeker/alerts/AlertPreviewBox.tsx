'use client';
// FILE: src/components/seeker/alerts/AlertPreviewBox.tsx
// "This search found 12 jobs in the last 14 days", with the newest few.
import type { AlertCriteria } from '../../../types/job-alerts';
import { useAlertPreview } from './useAlertPreview';

const COUNT_LIMIT = 500;

function headline(matchCount: number): string {
  if (matchCount === 0) return 'Nothing matched in the last 14 days. You will hear from us when something does.';
  const count = matchCount >= COUNT_LIMIT ? `More than ${COUNT_LIMIT}` : String(matchCount);
  return `${count} ${matchCount === 1 ? 'job' : 'jobs'} matched in the last 14 days.`;
}

export default function AlertPreviewBox({ criteria }: { criteria: AlertCriteria }) {
  const { preview, error, isWaiting } = useAlertPreview(criteria);
  const text = error ? `The preview did not load. ${error.message}`
    : isWaiting ? 'Checking the last 14 days…'
      : preview ? headline(preview.matchCount)
        : 'Choose at least one thing to look for.';

  return (
    <div className="ct-box" aria-live="polite">
      <p className="ct-note" style={{ color: 'var(--ink)' }}>{text}</p>
      {!isWaiting && !error && preview?.jobs.slice(0, 3).map((job) => (
        <p key={job.id} className="ct-note">{job.title} · {job.company}</p>
      ))}
    </div>
  );
}
