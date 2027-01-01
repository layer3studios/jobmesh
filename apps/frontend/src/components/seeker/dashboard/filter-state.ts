// FILE: src/components/seeker/dashboard/filter-state.ts
// The one place that knows how a job filter is named in the URL and what its
// default is. A component names a filter, never a param: `parseFilters` reads the
// whole state out of the URL and `writeFilters` puts a patch back, dropping
// defaults and resetting paging. No React in here.
import {
  DATE_OPTIONS, ENTRY_LEVEL_OPTIONS, OPPORTUNITY_TYPE_OPTIONS, PAY_CURRENCY_OPTIONS,
  VISA_OPTIONS, WORKPLACE_OPTIONS, type Option,
} from './filter-options';

export type DateValue = 'all' | 'today' | '3d' | '7d' | '30d';

export interface FilterState {
  /** Company slug — set by the directory links and the company chip. */
  company: string;
  role: string;
  experience: string[];
  workplace: string[];
  date: DateValue;
  /** Two-letter codes of where the job is. */
  countries: string[];
  /** Cities. The param kept its old name, so shared links still work. */
  locations: string[];
  /** Country codes, 'worldwide' or 'unknown'. */
  whoCanApply: string[];
  visa: string[];
  entryLevel: string[];
  opportunityType: string[];
  techStack: string[];
  payCurrency: string;
  /** Yearly amounts in payCurrency. Strings because they back text inputs. */
  payMin: string;
  payMax: string;
  search: string;
  hideApplied: boolean;
  newOnly: boolean;
  sortByMatch: boolean;
}

export const DEFAULT_FILTERS: FilterState = {
  company: '', role: 'all', experience: [], workplace: [], date: 'all',
  countries: [], locations: [], whoCanApply: [], visa: [], entryLevel: [],
  opportunityType: [], techStack: [], payCurrency: 'all', payMin: '', payMax: '',
  search: '', hideApplied: false, newOnly: false, sortByMatch: false,
};

/** Filter key → URL param. Short names because they are shared links. */
export const PARAM: Record<keyof FilterState, string> = {
  company: 'company', role: 'role', experience: 'exp', workplace: 'wp', date: 'date',
  countries: 'country', locations: 'loc', whoCanApply: 'apply', visa: 'visa', entryLevel: 'entry',
  opportunityType: 'type', techStack: 'tech', payCurrency: 'cur', payMin: 'payMin', payMax: 'payMax',
  search: 'q', hideApplied: 'hideApplied', newOnly: 'newOnly', sortByMatch: 'sort',
};

/** Older links carry pay in lakh rupees a year. They are still read, never written. */
const OLD_SALARY_PARAM = { min: 'salMin', max: 'salMax' } as const;
const RUPEES_PER_LAKH = 100_000;

/** Every param that can change the result list. */
export const FILTER_PARAMS: string[] = [...Object.values(PARAM), ...Object.values(OLD_SALARY_PARAM)].sort();

/** Anything with URLSearchParams' read surface (incl. Next's readonly one). */
export interface ReadableParams {
  get(name: string): string | null;
}

const readList = (text: string | null): string[] =>
  text ? [...new Set(text.split(',').map((part) => part.trim()).filter(Boolean))] : [];

/** Keep only values the UI offers, so a hand-edited URL cannot wedge the list. */
const keepKnown = (values: string[], options: Option[]): string[] =>
  values.filter((value) => options.some((option) => option.value === value));

const isCountryCode = (value: string): boolean => /^[A-Z]{2}$/.test(value);

const readAmount = (text: string | null): string => {
  if (!text) return '';
  const amount = Math.floor(Number(text));
  return Number.isFinite(amount) && amount > 0 ? String(amount) : '';
};

function readPay(params: ReadableParams): Pick<FilterState, 'payCurrency' | 'payMin' | 'payMax'> {
  const [payCurrency] = keepKnown(readList(params.get(PARAM.payCurrency)), PAY_CURRENCY_OPTIONS);
  if (payCurrency) {
    return { payCurrency, payMin: readAmount(params.get(PARAM.payMin)), payMax: readAmount(params.get(PARAM.payMax)) };
  }
  const readLakhs = (name: string): string => readAmount(String(Number(params.get(name) ?? 0) * RUPEES_PER_LAKH));
  const payMin = readLakhs(OLD_SALARY_PARAM.min);
  const payMax = readLakhs(OLD_SALARY_PARAM.max);
  return payMin || payMax ? { payCurrency: 'INR', payMin, payMax } : { payCurrency: 'all', payMin: '', payMax: '' };
}

export function parseFilters(params: ReadableParams): FilterState {
  const date = (params.get(PARAM.date) || 'all') as DateValue;
  const entryLevel = params.get(PARAM.entryLevel);
  return {
    company: params.get(PARAM.company) || '',
    role: params.get(PARAM.role) || 'all',
    experience: readList(params.get(PARAM.experience)).filter((band) => band !== 'all'),
    workplace: keepKnown(readList(params.get(PARAM.workplace)), WORKPLACE_OPTIONS),
    date: DATE_OPTIONS.some((option) => option.value === date) ? date : 'all',
    countries: readList(params.get(PARAM.countries)).filter(isCountryCode),
    locations: readList(params.get(PARAM.locations)),
    whoCanApply: readList(params.get(PARAM.whoCanApply))
      .filter((value) => isCountryCode(value) || value === 'worldwide' || value === 'unknown'),
    visa: keepKnown(readList(params.get(PARAM.visa)), VISA_OPTIONS),
    // '1' is how links were written while this was a plain on/off switch.
    entryLevel: entryLevel === '1' ? ['yes'] : keepKnown(readList(entryLevel), ENTRY_LEVEL_OPTIONS),
    opportunityType: keepKnown(readList(params.get(PARAM.opportunityType)), OPPORTUNITY_TYPE_OPTIONS),
    techStack: readList(params.get(PARAM.techStack)),
    ...readPay(params),
    search: params.get(PARAM.search) || '',
    hideApplied: params.get(PARAM.hideApplied) === '1',
    newOnly: params.get(PARAM.newOnly) === '1',
    sortByMatch: params.get(PARAM.sortByMatch) === 'match',
  };
}

/**
 * Apply a patch to `params` in place. A value equal to its default is deleted
 * rather than written, so "All roles" clears `?role` instead of parking
 * `?role=all` in a link someone shares. Any filter change resets paging.
 */
export function writeFilters(params: URLSearchParams, patch: Partial<FilterState>): void {
  for (const [key, value] of Object.entries(patch) as [keyof FilterState, FilterState[keyof FilterState]][]) {
    const param = PARAM[key];
    if (Array.isArray(value)) {
      if (value.length) params.set(param, value.join(','));
      else params.delete(param);
    } else if (typeof value === 'boolean') {
      // `sort` is a named mode rather than a flag; the rest are '1'.
      if (value) params.set(param, key === 'sortByMatch' ? 'match' : '1');
      else params.delete(param);
    } else if (value === DEFAULT_FILTERS[key] || value === '') params.delete(param);
    else params.set(param, String(value));
  }
  if ('payCurrency' in patch) {
    params.delete(OLD_SALARY_PARAM.min);
    params.delete(OLD_SALARY_PARAM.max);
  }
  params.delete('page');
}
