'use client';
// FILE: src/components/seeker/DashboardFilterBar.tsx
// The desktop filter bar. Hick's law: four chips you decide with every day
// (role, experience, work mode, country) stay out; everything else sits behind
// one "More" chip that carries a count of what is set inside it.
//
// This file names filters, never URL params: every change goes through
// `setFilters`, which owns the param spelling, drops defaults and resets
// paging (see dashboard/filter-state.ts).
import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { countryOptions } from './dashboard/filter-groups';
import { WORKPLACE_OPTIONS, type FilterState, type Option } from './dashboard/filter-schema';
import type { JobFacets } from './dashboard/useJobFacets';
import DashboardMorePanel from './DashboardMorePanel';
import { MultiSelectDropdown } from './DashboardMultiSelect';
import { FilterDropdown } from './FilterDropdown';
import { FilterPanel } from './FilterPanel';

interface Props {
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
  /** How many of the filters inside "More" are set. */
  moreCount: number;
  roleOptions: Option[];
  experienceOptions: Option[];
  desktopSelectStyle: CSSProperties;
  facets: JobFacets;
}

export default function DashboardFilterBar({
  filters, setFilters, moreCount, roleOptions, experienceOptions, desktopSelectStyle, facets,
}: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const closeMore = useCallback(() => setMoreOpen(false), []);

  return (
    <div className="jb-filters">
      <FilterDropdown
        label="All roles"
        options={roleOptions}
        value={filters.role}
        onChange={v => setFilters({ role: v })}
        baseStyle={desktopSelectStyle}
      />
      <MultiSelectDropdown
        label="Experience"
        options={experienceOptions.filter(o => o.value !== 'all')}
        selected={filters.experience}
        onChange={v => setFilters({ experience: v })}
        baseStyle={desktopSelectStyle}
      />
      <MultiSelectDropdown
        label="Work mode"
        options={WORKPLACE_OPTIONS}
        selected={filters.workplace}
        onChange={v => setFilters({ workplace: v })}
        baseStyle={desktopSelectStyle}
      />

      {facets.countries.length > 0 && (
        <MultiSelectDropdown
          label="Country"
          options={countryOptions(facets)}
          selected={filters.countries}
          onChange={v => setFilters({ countries: v })}
          baseStyle={desktopSelectStyle}
        />
      )}

      <button
        ref={moreRef}
        type="button"
        className="jb-chip"
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        onClick={() => setMoreOpen(o => !o)}
        style={{
          ...desktopSelectStyle, backgroundImage: 'none', paddingRight: 10,
          display: 'inline-flex', alignItems: 'center', gap: 7,
          fontWeight: moreCount ? 600 : 500,
          borderColor: moreCount || moreOpen ? 'var(--border-strong)' : 'var(--border)',
          color: moreCount || moreOpen ? 'var(--text-primary)' : 'var(--ink-muted)',
        }}
      >
        <SlidersHorizontal size={13} aria-hidden />
        More
        {moreCount > 0 && <span className="jb-chip__count">{moreCount}</span>}
      </button>

      <FilterPanel open={moreOpen} onClose={closeMore} anchorRef={moreRef} minWidth={320} maxHeight="min(72vh, 640px)">
        <DashboardMorePanel filters={filters} setFilters={setFilters} facets={facets} moreCount={moreCount} onClose={closeMore} />
      </FilterPanel>
    </div>
  );
}
