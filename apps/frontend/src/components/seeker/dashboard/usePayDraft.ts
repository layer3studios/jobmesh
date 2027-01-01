'use client';
// FILE: src/components/seeker/dashboard/usePayDraft.ts
// The pay filter's text fields. Each keystroke stays local and reaches the URL
// on a short debounce, so typing "60000" is one search and not five.
import { useEffect, useState } from 'react';
import type { FilterState } from './filter-state';

const COMMIT_DELAY_MILLISECONDS = 400;
const MAXIMUM_DIGITS = 9;

const onlyDigits = (text: string): string => text.replace(/\D/g, '').slice(0, MAXIMUM_DIGITS);

export interface PayDraft {
  payCurrency: string;
  payMin: string;
  payMax: string;
  /** Amounts mean nothing without a currency, so the fields wait for one. */
  isAmountDisabled: boolean;
  setPayCurrency: (payCurrency: string) => void;
  setPayMin: (text: string) => void;
  setPayMax: (text: string) => void;
}

export function usePayDraft(filters: FilterState, setFilters: (patch: Partial<FilterState>) => void): PayDraft {
  const [payMin, setPayMin] = useState(filters.payMin);
  const [payMax, setPayMax] = useState(filters.payMax);

  useEffect(() => { setPayMin(filters.payMin); setPayMax(filters.payMax); }, [filters.payMin, filters.payMax]);

  useEffect(() => {
    if (payMin === filters.payMin && payMax === filters.payMax) return;
    const timer = setTimeout(
      () => setFilters({ payCurrency: filters.payCurrency, payMin, payMax }),
      COMMIT_DELAY_MILLISECONDS,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payMin, payMax]);

  return {
    payCurrency: filters.payCurrency,
    payMin, payMax,
    isAmountDisabled: filters.payCurrency === 'all',
    setPayCurrency: (payCurrency) => setFilters(
      payCurrency === 'all' ? { payCurrency, payMin: '', payMax: '' } : { payCurrency, payMin, payMax },
    ),
    setPayMin: (text) => setPayMin(onlyDigits(text)),
    setPayMax: (text) => setPayMax(onlyDigits(text)),
  };
}
