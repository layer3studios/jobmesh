// FILE: src/core/jobFacts/pay.js
// Pay, only when the posting states it, with a yearly figure so jobs can be compared.
//
// "$" is several currencies. It is read as the dollar of the job's own country, and
// not read at all when the country is unknown.

import { toQuote } from './posting-text.js';

const DOLLARS = { US: 'USD', CA: 'CAD', AU: 'AUD', SG: 'SGD', NZ: 'NZD', HK: 'HKD' };
const SYMBOLS = { 'US$': 'USD', 'CA$': 'CAD', C$: 'CAD', 'A$': 'AUD', AU$: 'AUD', S$: 'SGD', '£': 'GBP', '€': 'EUR', '₹': 'INR', 'RS': 'INR', 'RS.': 'INR' };
const CODES = 'USD|CAD|AUD|SGD|NZD|GBP|EUR|INR|AED|CHF';
const PERIODS_PER_YEAR = { year: 1, month: 12, week: 52, day: 260, hour: 2_080 };
/** Yearly amounts outside these are a funding round, a budget or a misread. */
const YEARLY_LIMITS = { INR: [60_000, 50_000_000], default: [8_000, 1_500_000] };
/** Above this, a dollar, pound or euro figure with no period can only be yearly. */
const CLEARLY_YEARLY = 20_000;

const MONEY = `(?:(${CODES}|US\\$|CA\\$|C\\$|AU?\\$|S\\$|Rs\\.?|[$£€₹])\\s?)`;
const AMOUNT = '(\\d{1,3}(?:[,.]\\d{2,3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d+)?)\\s?(k|lpa|lakhs?|lacs?|l)?(?![\\d%])';
const RANGE = new RegExp(`${MONEY}${AMOUNT}(?:\\s?(?:${CODES}))?\\s?(?:-|–|—|to|and)\\s?${MONEY}?${AMOUNT}\\s?(${CODES})?`, 'i');
const SINGLE = new RegExp(`${MONEY}${AMOUNT}\\s?(${CODES})?(?=[^.;]{0,25}(?:per|an?|/)\\s?(?:year|annum|month|hour|week|day|yr|hr))`, 'i');
const PAY_CONTEXT = /\b(?:salary|salaries|compensation|pay|paid|wage|stipend|base|ctc|ote|remuneration|package|earn|hourly|per (?:hour|month|year|annum))\b|\/\s?(?:yr|hr|year|hour|month)\b/i;
const NOT_PAY = /\b(?:funding|raised|revenue|valuation|billion|million|arr\b|series [a-e]\b|budget|customers|referral|bonus of|allowance|reimburse\w*|up to .{0,20}for (?:learning|education))\b/i;

function toNumber(digits, unit) {
  // "1.200" and "1,20,000" group thousands; "12.5" is a decimal.
  const isGrouped = /[,.]\d{3}(?!\d)/.test(digits) || /,\d{2},/.test(digits);
  const number = Number(isGrouped ? digits.replace(/[,.](?=\d{2,3}(?:\D|$))/g, '') : digits.replace(/,/g, ''));
  if (/^k$/i.test(unit ?? '')) return number * 1_000;
  return /^l/i.test(unit ?? '') ? number * 100_000 : number;
}

function readPeriod(text, unit) {
  if (/^l/i.test(unit ?? '')) return 'year'; // "12 LPA" is lakhs per year
  if (/\b(?:per|an?|\/)\s?(?:hour|hr)\b|\/\s?(?:hour|hr)\b|\bhourly\b/i.test(text)) return 'hour';
  if (/\b(?:per|a)\s?month\b|\/\s?month\b|\bmonthly\b|\bp\.?m\.?\b/i.test(text)) return 'month';
  if (/\b(?:per|a) (?:year|annum)\b|\/\s?(?:yr|year)\b|\bannual(?:ly|ized|ised)?\b|\byearly\b|\bp\.?a\.?\b/i.test(text)) return 'year';
  if (/\b(?:per|a) week\b|\bweekly\b/i.test(text)) return 'week';
  if (/\b(?:per|a) day\b|\bdaily rate\b/i.test(text)) return 'day';
  return null;
}

function toPayFacts({ minimum, maximum, currency, period, quote }) {
  const factor = PERIODS_PER_YEAR[period];
  if (!currency || !factor || !(maximum > 0)) return null;
  const payYearlyMinimum = Math.round((minimum > 0 ? minimum : maximum) * factor);
  const payYearlyMaximum = Math.round(maximum * factor);
  const [lowest, highest] = YEARLY_LIMITS[currency] ?? YEARLY_LIMITS.default;
  if (payYearlyMinimum < lowest || payYearlyMaximum > highest || payYearlyMinimum > payYearlyMaximum) return null;
  return { payCurrency: currency, payPeriod: period, payMinimum: minimum > 0 ? minimum : maximum, payMaximum: maximum, payYearlyMinimum, payYearlyMaximum, payQuote: quote };
}

function readSentencePay(sentence, countryCode) {
  if (!PAY_CONTEXT.test(sentence) || NOT_PAY.test(sentence)) return null;
  const range = RANGE.exec(sentence);
  const match = range ?? SINGLE.exec(sentence);
  if (!match) return null;
  const [symbol, firstDigits, firstUnit] = match.slice(1);
  const [secondDigits, secondUnit] = range ? [match[5], match[6]] : [firstDigits, firstUnit];
  const codeAfter = (range ? match[7] : match[4])?.toUpperCase();
  const sign = symbol.toUpperCase();
  const currency = codeAfter ?? (sign === '$' ? DOLLARS[countryCode] : SYMBOLS[sign] ?? sign);
  const unit = firstUnit ?? secondUnit;
  const maximum = toNumber(secondDigits, secondUnit ?? firstUnit);
  const period = readPeriod(sentence, unit)
    ?? (range && maximum >= CLEARLY_YEARLY && !['INR', 'AED'].includes(currency) ? 'year' : null);
  return toPayFacts({ minimum: toNumber(firstDigits, unit), maximum, currency, period, quote: toQuote(sentence, match.index) });
}

export const NO_PAY = Object.freeze({
  payCurrency: null, payPeriod: null, payMinimum: null, payMaximum: null, payYearlyMinimum: null, payYearlyMaximum: null, payQuote: null,
});

/** The source's own pay fields first, then the first sentence that states pay. */
export function readPay(job, sentences, countryCode) {
  const { SalaryMin, SalaryMax, SalaryCurrency, SalaryInterval } = job;
  const period = /^year/i.test(SalaryInterval ?? '') || /annual/i.test(SalaryInterval ?? '') ? 'year' : String(SalaryInterval ?? '').toLowerCase().replace(/ly$/, '');
  const stated = toPayFacts({
    minimum: Number(SalaryMin), maximum: Number(SalaryMax || SalaryMin), currency: SalaryCurrency?.toUpperCase?.(), period,
    quote: `Pay: ${SalaryCurrency} ${SalaryMin ?? SalaryMax}-${SalaryMax ?? SalaryMin} per ${period}`,
  });
  if (stated) return stated;
  for (const sentence of sentences) {
    const pay = readSentencePay(sentence, countryCode);
    if (pay) return pay;
  }
  return NO_PAY;
}
