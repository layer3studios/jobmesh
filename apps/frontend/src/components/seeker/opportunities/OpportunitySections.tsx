'use client';
// FILE: src/components/seeker/opportunities/OpportunitySections.tsx
// The two lists of the page. Each loads, fails and empties on its own.
import { GraduationCap } from 'lucide-react';
import { requestData, requestJson } from '../../../api/seeker-request';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { IJob } from '../../../types';
import type { Programme } from '../../../types/opportunities';
import { EmptyState } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { EdSection } from '../today/shared';
import PostingRow from './PostingRow';
import ProgrammeRow from './ProgrammeRow';
import { findGroup, jobsPageLink, postingsPath, programmesPath } from './opportunity-groups';

const POSTINGS_SHOWN = 10;

interface Props {
  group: ReturnType<typeof findGroup>;
  applyFrom: string;
}

const emptyBody = (applyFrom: string, otherwise: string): string =>
  (applyFrom ? 'None of them states that people in your country can apply. Clear the country to see all of them.' : otherwise);

export function ProgrammeSection({ group, applyFrom }: Props) {
  const path = programmesPath(group, applyFrom);
  const { value, error, isLoading, reload } = useLoad(path, (signal) => requestData<{ opportunities: Programme[] }>(path, { signal }));
  return (
    <EdSection id="programmes" number="01" kicker="Programmes" title="From the official pages, soonest deadline first">
      {isLoading ? <ListSkeleton rowHeight={120} label="Loading programmes" />
        : error || !value ? <LoadError title="The programmes did not load" message={error?.message ?? ''} onRetry={reload} />
          : value.opportunities.length === 0 ? (
            <div style={{ paddingTop: 18 }}>
              <EmptyState icon={<GraduationCap size={28} />} title="No open programmes here" body={emptyBody(applyFrom, 'Programmes return here when their next round opens.')} />
            </div>
          ) : <ul className="ct-list">{value.opportunities.map((programme) => <ProgrammeRow key={programme._id} programme={programme} />)}</ul>}
    </EdSection>
  );
}

export function PostingSection({ group, applyFrom }: Props) {
  const path = group.postingTypes.length ? postingsPath(group, applyFrom, POSTINGS_SHOWN) : null;
  const { value, error, isLoading, reload } = useLoad(path, (signal) => requestJson<{ jobs: IJob[]; totalJobs: number }>(path ?? '', { signal }));
  if (path === null) return null;
  const link = value && value.totalJobs > POSTINGS_SHOWN ? { label: `See all ${value.totalJobs}`, to: jobsPageLink(group, applyFrom) } : undefined;
  return (
    <EdSection id="postings" number="02" kicker="Company boards" title="Newest from companies" link={link}>
      {isLoading ? <ListSkeleton label="Loading postings" />
        : error || !value ? <LoadError title="The postings did not load" message={error?.message ?? ''} onRetry={reload} />
          : value.jobs.length === 0 ? <p className="ed__empty">{emptyBody(applyFrom, 'No company on the board has one open right now.')}</p>
            : <ul className="ct-list">{value.jobs.map((job) => <PostingRow key={job._id} job={job} />)}</ul>}
    </EdSection>
  );
}
