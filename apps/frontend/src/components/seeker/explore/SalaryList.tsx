'use client';
// FILE: src/components/seeker/explore/SalaryList.tsx
// What postings say they pay, by role and country. Every figure shows its sample.
import { Banknote } from 'lucide-react';
import { fetchSalaries } from '../../../api/explore-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import { Checkbox, EmptyState, Select } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { ROLE_OPTIONS } from '../dashboard/constants';
import { EdSection } from '../today/shared';
import { describePayRange, describeSample } from './explore-text';
import type { ExploreParams } from './useExploreParams';

const ROLE_CHOICES = ROLE_OPTIONS.map((option) => (option.value === 'all' ? { ...option, value: '' } : option));

export default function SalaryList({ params: { country, read, change } }: { params: ExploreParams }) {
  const role = ROLE_CHOICES.some((option) => option.value === read('role')) ? read('role') : '';
  const isEntryLevel = read('entry') === 'yes';
  const { value, error, isLoading, reload } = useLoad(
    [country, role, isEntryLevel].join(), (signal) => fetchSalaries({ country, role, entryLevel: isEntryLevel ? 'yes' : undefined }, signal),
  );
  return (
    <EdSection id="salaries" number="01" kicker="Salaries" title="Yearly pay, as postings state it">
      <div className="ex-checks">
        <div className="ct-filters__field"><Select aria-label="Role" value={role} options={ROLE_CHOICES} onChange={(event) => change({ role: event.target.value })} /></div>
        <Checkbox label="Entry-level only" checked={isEntryLevel} onChange={() => change({ entry: isEntryLevel ? '' : 'yes' })} />
      </div>
      {isLoading ? <ListSkeleton label="Loading salaries" />
        : error || !value ? <LoadError title="The salaries did not load" message={error?.message ?? ''} onRetry={reload} />
          : value.salaries.length === 0 ? <div style={{ paddingTop: 18 }}><EmptyState icon={<Banknote size={28} />} title="Not enough postings state their pay" body="A figure appears once at least five postings give one. Try another role or country." /></div>
            : (
              <ul className="ct-list">
                {value.salaries.map((group) => (
                  <li key={`${group.roleCategory}-${group.countryCode}-${group.currency}`} className="ct-row">
                    <div className="ct-row__main">
                      <h3 className="ct-row__title">{group.roleCategory}, {group.countryName}</h3>
                      <p className="ct-row__text"><b style={{ color: 'var(--ink)' }}>{describePayRange(group)}</b></p>
                      <p className="ct-meta"><span>Middle: <b>{group.currency} {group.median.toLocaleString('en-US')}</b></span><span>{describeSample(group)}</span></p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
      <p className="ct-note" style={{ marginTop: 14 }}>Only postings that state their pay. Monthly and hourly pay is turned into a full year, so an internship shows a rate, not what the intern earns.</p>
    </EdSection>
  );
}
