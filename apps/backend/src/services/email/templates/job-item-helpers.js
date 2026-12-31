// FILE: src/services/email/templates/job-item-helpers.js
// How one job reads inside an email, and the footer every digest shares.

import { FRONTEND_URL } from '../../../env.js';
import { EMAIL_POSTAL_ADDRESS } from '../../../env-email.js';
import { getCountryName } from '../../shared/country-code-helpers.js';
import { ANYWHERE, readJobFacts } from '../../shared/job-facts-adapter.js';
import { buildUnsubscribeUrl, UNSUBSCRIBE_SCOPES } from '../unsubscribe-token-helpers.js';

const MAXIMUM_TITLE_LENGTH = 120;
const WEBSITE_URL = FRONTEND_URL.replace(/\/$/, '');

/** One line of clean text. Line breaks in a scraped title could forge plain-text lines. */
export function toSingleLine(value, maximumLength = MAXIMUM_TITLE_LENGTH) {
  const line = String(value ?? '').replace(/\s+/g, ' ').trim();
  return line.length > maximumLength ? `${line.slice(0, maximumLength - 1).trimEnd()}…` : line;
}

export const buildJobUrl = (jobId) => `${WEBSITE_URL}/jobs/${jobId}`;
export const buildWebsiteUrl = (path) => `${WEBSITE_URL}${path}`;

/** A salary worth printing, only for yearly figures the employer published. */
function formatSalary(job) {
  if (!Number.isFinite(job.SalaryMin) || !job.SalaryCurrency) return null;
  if (job.SalaryInterval && !/^(year|yearly|annual|annually|per annum)$/i.test(job.SalaryInterval)) return null;
  const format = (amount) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(amount);
  const range = Number.isFinite(job.SalaryMax) && job.SalaryMax > job.SalaryMin
    ? `${format(job.SalaryMin)} to ${format(job.SalaryMax)}` : format(job.SalaryMin);
  return `${toSingleLine(job.SalaryCurrency, 5)} ${range} a year`;
}

const WORK_MODE_NAMES = { remote: 'Remote', hybrid: 'Hybrid', 'on-site': 'On-site' };
const TYPE_NAMES = { internship: 'Internship', apprenticeship: 'Apprenticeship', research: 'Research' };
const MAXIMUM_COUNTRIES_NAMED = 3;

/** "15 January 2027". A closing date is a calendar day, kept in UTC. */
export const formatClosingDay = (closesAt) => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(closesAt);

function describeWhoCanApply(whoCanApply) {
  if (whoCanApply === ANYWHERE) return 'Open to people in any country';
  if (!whoCanApply || whoCanApply.length > MAXIMUM_COUNTRIES_NAMED) return null;
  return `Only for people in ${whoCanApply.map(getCountryName).join(', ')}`;
}

/** What the posting itself says, on one line. What it does not say is left out. */
export function describeStatedFacts(job) {
  const facts = readJobFacts(job);
  return [
    TYPE_NAMES[facts.opportunityType], WORK_MODE_NAMES[facts.workMode],
    facts.isEntryLevel === true ? 'Entry level' : null,
    facts.offersVisa === true ? 'Sponsors visas' : null,
    facts.offersVisa === false ? 'No visa sponsorship' : null,
    describeWhoCanApply(facts.whoCanApply),
    facts.closesAt ? `Closes ${formatClosingDay(facts.closesAt)}` : null,
  ].filter(Boolean).join(' · ') || null;
}

/** A job document as a digest item. extraLine is appended when given. */
export function toJobItem(job, extraLine = null) {
  const place = job.Location && job.Location !== 'N/A' ? toSingleLine(job.Location, 80) : null;
  return {
    title: toSingleLine(job.JobTitle) || 'Job',
    url: buildJobUrl(job._id),
    detailLines: [
      [toSingleLine(job.Company, 80), place].filter(Boolean).join(' · '), formatSalary(job), extraLine,
    ].filter(Boolean),
  };
}

/** Footer for a digest: why it arrived, how to stop it, and the postal address. */
export function buildDigestFooter({ userId, reasonText, narrowLink }) {
  return {
    footerLines: [reasonText, EMAIL_POSTAL_ADDRESS].filter(Boolean),
    footerLinks: [
      narrowLink,
      { label: 'Stop all JobMesh alerts and reminders', url: buildUnsubscribeUrl({ userId, scope: UNSUBSCRIBE_SCOPES.ALL }) },
    ],
  };
}
