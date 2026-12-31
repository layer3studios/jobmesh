// FILE: src/core/jobFacts/index.js
// Everything JobMesh states about a posting beyond its own fields. Rules, not AI. Each
// answer comes with the words that prove it, and is "unknown" when nothing does.

import { toCompanyKey } from '../company-key-helpers.js';
import { toSentences } from './posting-text.js';
import { readLocationFacts } from './location-facts.js';
import { readWorkMode } from './work-mode.js';
import { readWhoCanApply } from './who-can-apply.js';
import { readVisaSponsorship } from './visa-sponsorship.js';
import { readEntryLevel } from './entry-level.js';
import { readOpportunityType } from './opportunity-type.js';
import { readPay } from './pay.js';
import { readClosingDate } from './closing-date.js';

/** Sorting order for "entry-level first". */
export const ENTRY_LEVEL_RANKS = Object.freeze({ yes: 0, unknown: 1, no: 2 });

/** Raise this when a rule changes, so the migration knows which jobs to read again. */
export const FACTS_VERSION = 2;

/** The date the feed sorts on: the posted date, or the day we found the job. Never in the future. */
export function getListedDate({ PostedDate, createdAt }, now = new Date()) {
  const listedAt = new Date(PostedDate ?? createdAt ?? now);
  return Number.isNaN(listedAt.getTime()) || listedAt > now ? now : listedAt;
}

/** The facts of one job, as flat fields ready to store on it. */
export function readJobFacts(job) {
  const sentences = toSentences([job.Description, job.AdditionalInfo].filter(Boolean).join('\n'));
  const location = readLocationFacts(job);
  const work = readWorkMode(job, sentences);
  const entry = readEntryLevel(job, sentences);
  return {
    companyKey: toCompanyKey(job.Company) || null, // the same company on every source
    ...location,
    ...work,
    ...readWhoCanApply(job, sentences, work.workMode),
    ...readVisaSponsorship(sentences),
    ...entry,
    entryLevelRank: ENTRY_LEVEL_RANKS[entry.entryLevel],
    opportunityType: readOpportunityType(job),
    ...readPay(job, sentences, location.countryCode),
    ...readClosingDate(job, sentences),
    listedAt: getListedDate(job),
    factsVersion: FACTS_VERSION,
  };
}
