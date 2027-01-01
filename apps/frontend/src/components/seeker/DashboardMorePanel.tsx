'use client';
// FILE: src/components/seeker/DashboardMorePanel.tsx
// Everything behind the desktop "More" chip. The choices, their counts and what
// each one writes come from dashboard/filter-groups.ts; this file only draws them.
import type { ReactNode } from 'react';
import {
  answerGroups, cityGroup, dateGroup, showGroup, techGroup, whoCanApplyGroup, type FilterGroup,
} from './dashboard/filter-groups';
import { clearedMoreFilters, type FilterState } from './dashboard/filter-schema';
import { ApplyFromField, CityField, PayFields } from './dashboard/FilterFields';
import type { JobFacets } from './dashboard/useJobFacets';

interface Props {
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
  facets: JobFacets;
  /** How many of the filters in here are set. */
  moreCount: number;
  onClose: () => void;
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="jb-more__section" role="group" aria-label={label}>
      <p className="jb-more__label">{label}</p>
      {children}
    </div>
  );
}

function GroupSection({ group, setFilters, children }: { group: FilterGroup; setFilters: Props['setFilters']; children?: ReactNode }) {
  return (
    <Section label={group.label}>
      <div className="jb-more__wrap">
        {group.choices.map(({ value, label, isOn, isDisabled, patch }) => (
          <button
            key={value} type="button" className="jb-more__pill" aria-pressed={isOn} disabled={isDisabled}
            onClick={() => setFilters(patch)}
            style={isDisabled ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
          >
            {label}
          </button>
        ))}
      </div>
      {children}
      {group.hint && <p className="jb-more__hint">{group.hint}</p>}
    </Section>
  );
}

export default function DashboardMorePanel({ filters, setFilters, facets, moreCount, onClose }: Props) {
  return (
    <div className="jb-more" role="dialog" aria-label="More filters">
      <GroupSection group={dateGroup(filters)} setFilters={setFilters} />
      <GroupSection group={cityGroup(filters, facets)} setFilters={setFilters}>
        <CityField filters={filters} setFilters={setFilters} facets={facets} />
      </GroupSection>
      <GroupSection group={whoCanApplyGroup(filters)} setFilters={setFilters}>
        <ApplyFromField filters={filters} setFilters={setFilters} />
      </GroupSection>
      {answerGroups(filters, facets).map((group) => <GroupSection key={group.key} group={group} setFilters={setFilters} />)}
      <Section label="Pay">
        <PayFields filters={filters} setFilters={setFilters} />
      </Section>
      {facets.techStack.length > 0 && <GroupSection group={techGroup(filters, facets)} setFilters={setFilters} />}
      <GroupSection group={showGroup(filters)} setFilters={setFilters} />

      <div className="jb-more__foot">
        <button
          type="button" className="jb-active__clear press" disabled={moreCount === 0}
          onClick={() => setFilters(clearedMoreFilters())} style={{ opacity: moreCount ? 1 : 0.5 }}
        >
          Reset these
        </button>
        <button type="button" className="jb-more__pill press" aria-pressed="true" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
