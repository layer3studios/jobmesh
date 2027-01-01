'use client';
// FILE: src/components/seeker/dashboard/FilterFields.tsx
// The filter fields that are more than chips: any city by name, the country the
// seeker applies from, and yearly pay. Shared by the desktop panel and the sheet.
import { useId, useState } from 'react';
import { COUNTRY_OPTIONS } from '../../../lib/countries';
import { Select } from '../../ui';
import { MAX_LOCATIONS } from './constants';
import { PAY_CURRENCY_OPTIONS } from './filter-options';
import type { FilterState } from './filter-state';
import type { JobFacets } from './useJobFacets';
import { usePayDraft } from './usePayDraft';

interface FieldProps {
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
}

const compactSelect = { padding: '7px 32px 7px 10px', fontSize: 13, borderRadius: 8 } as const;

/** Chips hold the biggest cities. Any other city can be typed. */
export function CityField({ filters, setFilters, facets }: FieldProps & { facets: JobFacets }) {
  const [cityName, setCityName] = useState('');
  const listId = useId();
  const isFull = filters.locations.length >= MAX_LOCATIONS;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const city = cityName.replace(/,/g, ' ').trim();
    if (!city) return;
    setFilters({ locations: [...new Set([...filters.locations, city])] });
    setCityName('');
  };

  return (
    <form onSubmit={handleSubmit} className="jb-more__row">
      <input
        className="jb-more__input" type="text" value={cityName} list={listId} disabled={isFull}
        placeholder="Another city" aria-label="Add another city" maxLength={60}
        onChange={(event) => setCityName(event.target.value)}
      />
      <datalist id={listId}>{facets.cities.map(({ city }) => <option key={city} value={city} />)}</datalist>
      <button type="submit" className="jb-more__pill" disabled={isFull || !cityName.trim()}>Add</button>
    </form>
  );
}

/** "I am applying from…" Adds that country; the answer also includes jobs open to everyone. */
export function ApplyFromField({ filters, setFilters }: FieldProps) {
  return (
    <div style={{ marginTop: 8 }}>
      <Select
        aria-label="Country you apply from" value="" placeholder="I apply from…" options={COUNTRY_OPTIONS} style={compactSelect}
        onChange={(event) => setFilters({ whoCanApply: [...new Set([...filters.whoCanApply, event.target.value])] })}
      />
    </div>
  );
}

export function PayFields({ filters, setFilters }: FieldProps) {
  const pay = usePayDraft(filters, setFilters);
  return (
    <>
      <div className="jb-more__row jb-more__row--wrap">
        <div style={{ width: 130 }}>
          <Select
            aria-label="Pay currency" value={pay.payCurrency} options={PAY_CURRENCY_OPTIONS} style={compactSelect}
            onChange={(event) => pay.setPayCurrency(event.target.value)}
          />
        </div>
        <input
          className="jb-more__input jb-more__input--amount" type="text" inputMode="numeric" placeholder="Min a year" aria-label="Lowest yearly pay"
          value={pay.payMin} disabled={pay.isAmountDisabled} onChange={(event) => pay.setPayMin(event.target.value)}
        />
        <input
          className="jb-more__input jb-more__input--amount" type="text" inputMode="numeric" placeholder="Max a year" aria-label="Highest yearly pay"
          value={pay.payMax} disabled={pay.isAmountDisabled} onChange={(event) => pay.setPayMax(event.target.value)}
        />
      </div>
      <p className="jb-more__hint">
        {pay.isAmountDisabled ? 'Choose a currency first. Only jobs that state their pay can match.' : 'Only jobs that state their pay in this currency are shown.'}
      </p>
    </>
  );
}
