'use client';
// FILE: src/components/seeker/DashboardFilterSheetParts.tsx
import type { CSSProperties, ReactNode } from 'react';
import type { FilterGroup } from './dashboard/filter-groups';
import type { FilterState } from './dashboard/filter-state';

const chipStyle = (isOn: boolean, isDisabled = false): CSSProperties => ({
  padding: '7px 12px', borderRadius: 999,
  fontFamily: 'inherit', fontSize: '0.82rem', fontWeight: 500,
  background: isOn ? 'var(--ink)' : 'transparent',
  color: isOn ? 'var(--paper)' : 'var(--ink-2)',
  border: '1px solid', borderColor: isOn ? 'var(--ink)' : 'var(--border-strong)',
  cursor: isDisabled ? 'not-allowed' : 'pointer', opacity: isDisabled ? 0.45 : 1,
});

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p style={{
        fontSize: '0.74rem', fontWeight: 500, color: 'var(--ink-muted)',
        marginBottom: 8, letterSpacing: '0.01em',
      }}>{label}</p>
      {children}
    </div>
  );
}

export function MultiChips({ values, options, onToggle, disabledWhenUnselected = false }: {
  values: string[];
  options: { value: string; label: string }[];
  onToggle: (v: string) => void;
  /** When true, unselected chips are disabled (e.g. selection cap reached). */
  disabledWhenUnselected?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {options.map(o => {
        const active = values.includes(o.value);
        const disabled = !active && disabledWhenUnselected;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => !disabled && onToggle(o.value)}
            disabled={disabled}
            aria-pressed={active}
            style={chipStyle(active, disabled)}
          >{o.label}</button>
        );
      })}
    </div>
  );
}

export function Chips({ value, options, onChange }: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {options.map(o => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            style={chipStyle(active)}
          >{o.label}</button>
        );
      })}
    </div>
  );
}

/** One group of filter-groups.ts in the sheet's style. */
export function ChoiceGroup({ group, setFilters, children }: {
  group: FilterGroup;
  setFilters: (patch: Partial<FilterState>) => void;
  children?: ReactNode;
}) {
  return (
    <Group label={group.label}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {group.choices.map(({ value, label, isOn, isDisabled, patch }) => (
          <button
            key={value} type="button" aria-pressed={isOn} disabled={isDisabled}
            onClick={() => setFilters(patch)} style={chipStyle(isOn, isDisabled)}
          >{label}</button>
        ))}
      </div>
      {children}
      {group.hint && <p style={{ margin: '6px 0 0', fontSize: '0.74rem', color: 'var(--ink-muted)' }}>{group.hint}</p>}
    </Group>
  );
}
