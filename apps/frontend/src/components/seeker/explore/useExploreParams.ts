'use client';
// FILE: src/components/seeker/explore/useExploreParams.ts
// The four views of /explore, and the address that holds view, place and page.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { COUNTRY_OPTIONS } from '../../../lib/countries';

export type ExploreView = 'map' | 'funded' | 'yc' | 'salaries';
type ParamName = 'view' | 'country' | 'city' | 'show' | 'page' | 'role' | 'hiring' | 'board' | 'entry';

export const EXPLORE_VIEWS: { value: ExploreView; label: string }[] = [
  { value: 'map', label: 'Jobs by place' },
  { value: 'funded', label: 'Funded startups' },
  { value: 'yc', label: 'YC startups' },
  { value: 'salaries', label: 'Salaries' },
];

export function useExploreParams() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const read = (name: ParamName): string => searchParams.get(name) ?? '';

  /** `push` for a step the back button should undo, such as opening a country. */
  const change = (changes: Partial<Record<ParamName, string>>, mode: 'push' | 'replace' = 'replace') => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [name, value] of Object.entries(changes)) if (value) next.set(name, value); else next.delete(name);
    router[mode](next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };

  const country = COUNTRY_OPTIONS.some((option) => option.value === read('country')) ? read('country') : '';
  return {
    view: EXPLORE_VIEWS.find((option) => option.value === read('view'))?.value ?? 'map',
    country, page: Math.max(1, Number.parseInt(read('page'), 10) || 1), read, change,
  };
}

export type ExploreParams = ReturnType<typeof useExploreParams>;
