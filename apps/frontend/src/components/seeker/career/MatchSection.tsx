'use client';
// FILE: src/components/seeker/career/MatchSection.tsx
// "How you match" on a job: what rules you out first, then skills, then fixes.
// Rules only; there is no score, because the server gives none.
import { useState } from 'react';
import Link from 'next/link';
import { WandSparkles } from 'lucide-react';
import { fetchJobMatch } from '../../../api/career-api';
import { hasErrorCode } from '../../../api/seeker-request';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { IJob } from '../../../types';
import type { JobMatch } from '../../../types/career';
import { Alert, Button } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import FixesModal from './FixesModal';
import MatchChecks from './MatchChecks';
import MatchSkills from './MatchSkills';
import WorkCountriesModal from './WorkCountriesModal';
import { describeWorkCountries } from './match-text';

export default function MatchSection({ job }: { job: IJob }) {
  const { value: match, error, isLoading, reload } = useLoad<JobMatch>(job._id, (signal) => fetchJobMatch(job._id, signal));
  const [openDialog, setOpenDialog] = useState<'fixes' | 'countries' | null>(null);

  if (isLoading && !match) return <ListSkeleton rowCount={3} rowHeight={36} label="Comparing this job with your resume" />;
  if (hasErrorCode(error, 'NO_PROFILE')) {
    return <p className="ct-note"><Link href="/resume">Add your resume</Link> to see what rules you out and which skills you have for this job.</p>;
  }
  if (error || !match) return <LoadError title="The match did not load" message={error?.message ?? ''} onRetry={reload} />;

  const otherChecks = match.checks.filter((check) => check.status !== 'blocked');
  return (
    <div className="ct-form">
      {match.blockers.length > 0 && (
        <div>
          <Alert type="error">{match.blockers.length === 1 ? 'One thing rules you out' : `${match.blockers.length} things rule you out`}</Alert>
          <MatchChecks checks={match.blockers} />
        </div>
      )}
      <MatchChecks checks={otherChecks} />
      <p className="ct-note">
        {describeWorkCountries(match.workCountries)}{' '}
        <button type="button" className="ct-button-link" onClick={() => setOpenDialog('countries')}>Change countries</button>
      </p>
      <MatchSkills skills={match.skills} />
      <div>
        <Button variant="secondary" size="sm" iconLeft={<WandSparkles size={13} />} onClick={() => setOpenDialog('fixes')}>Suggest fixes to my resume</Button>
      </div>
      {openDialog === 'fixes' && <FixesModal job={job} missingSkills={match.skills.missing} onClose={() => setOpenDialog(null)} />}
      {openDialog === 'countries' && (
        <WorkCountriesModal
          initialCodes={match.workCountries.countryCodes} onClose={() => setOpenDialog(null)}
          onSaved={() => { setOpenDialog(null); reload(); }}
        />
      )}
    </div>
  );
}
