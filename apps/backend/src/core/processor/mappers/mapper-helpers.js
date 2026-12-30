// FILE: src/core/processor/mappers/mapper-helpers.js
// Small readers several source mappers share.

/** Any source's word for the work mode → remote / hybrid / on-site, or null when it says nothing. */
export function normalizeWorkMode(value) {
  const word = String(value ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (!word) return null;
  if (word.includes('hybrid') || word.includes('flexible')) return 'hybrid';
  if (word.includes('remote') || word === 'telecommute' || word === 'workfromhome') return 'remote';
  if (['onsite', 'inoffice', 'office', 'inperson'].includes(word)) return 'on-site';
  return null;
}

/** Any source's word for the pay period → year / month / week / day / hour, or null. */
export function normalizePayPeriod(value) {
  const text = String(value ?? '').toLowerCase();
  if (/year|annu|annum/.test(text)) return 'year';
  if (/month/.test(text)) return 'month';
  if (/week/.test(text)) return 'week';
  if (/\bday\b|daily|per-day/.test(text)) return 'day';
  if (/hour/.test(text)) return 'hour';
  return null;
}

export const NO_SALARY = Object.freeze({ SalaryMin: null, SalaryMax: null, SalaryCurrency: null, SalaryInterval: null });

/**
 * One salary from the ranges a posting lists. Ranges for different places are often in
 * different currencies; mixing those would be meaningless, so only the first currency
 * and period are read.
 */
export function toSalary(ranges) {
  const [first] = ranges.filter((range) => range.currency && (range.min || range.max));
  if (!first) return NO_SALARY;
  const comparable = ranges.filter((range) => range.currency === first.currency && range.period === first.period);
  const amounts = comparable.flatMap(({ min, max }) => [min, max]).filter((amount) => Number(amount) > 0).map(Number);
  return {
    SalaryMin: Math.min(...amounts), SalaryMax: Math.max(...amounts),
    SalaryCurrency: first.currency, SalaryInterval: first.period,
  };
}
