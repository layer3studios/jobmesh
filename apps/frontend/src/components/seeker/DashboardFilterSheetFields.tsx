'use client';
// FILE: src/components/seeker/DashboardFilterSheetFields.tsx
// The scrollable body of the mobile filter sheet: every filter, one under the
// other. Choices come from dashboard/filter-groups.ts, the same list the desktop
// bar draws, so the two can never offer different things.
import { Chips, ChoiceGroup, Group, MultiChips } from './DashboardFilterSheetParts';
import {
  answerGroups, cityGroup, countryGroup, dateGroup, techGroup, toggleValue, whoCanApplyGroup, workModeGroup,
} from './dashboard/filter-groups';
import { ApplyFromField, CityField, PayFields } from './dashboard/FilterFields';
import type { FilterState, Option } from './dashboard/filter-schema';
import type { JobFacets } from './dashboard/useJobFacets';

export interface DashboardFilterSheetFieldsProps {
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
  roleOptions: Option[];
  experienceOptions: Option[];
  facets: JobFacets;
}

export default function DashboardFilterSheetFields({
  filters, setFilters, roleOptions, experienceOptions, facets,
}: DashboardFilterSheetFieldsProps) {
  return (
    <div className="thin-scroll" style={{ overflowY: 'auto', flex: 1, padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Group label="Role">
        <Chips value={filters.role} options={roleOptions} onChange={(role) => setFilters({ role })} />
      </Group>
      <Group label="Experience">
        <MultiChips
          values={filters.experience}
          options={experienceOptions.filter((option) => option.value !== 'all')}
          onToggle={(band) => setFilters({ experience: toggleValue(filters.experience, band) })}
        />
      </Group>
      <ChoiceGroup group={workModeGroup(filters, facets)} setFilters={setFilters} />
      {facets.countries.length > 0 && <ChoiceGroup group={countryGroup(filters, facets)} setFilters={setFilters} />}
      <ChoiceGroup group={cityGroup(filters, facets)} setFilters={setFilters}>
        <CityField filters={filters} setFilters={setFilters} facets={facets} />
      </ChoiceGroup>
      <ChoiceGroup group={whoCanApplyGroup(filters)} setFilters={setFilters}>
        <ApplyFromField filters={filters} setFilters={setFilters} />
      </ChoiceGroup>
      {answerGroups(filters, facets).map((group) => <ChoiceGroup key={group.key} group={group} setFilters={setFilters} />)}
      <Group label="Pay">
        <PayFields filters={filters} setFilters={setFilters} />
      </Group>
      <ChoiceGroup group={dateGroup(filters)} setFilters={setFilters} />
      {facets.techStack.length > 0 && <ChoiceGroup group={techGroup(filters, facets)} setFilters={setFilters} />}
    </div>
  );
}
