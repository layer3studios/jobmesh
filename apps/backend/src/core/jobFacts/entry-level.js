// FILE: src/core/jobFacts/entry-level.js
// Is the job open to someone with 0-2 years of experience: yes, no, or unknown.
//
// The strongest statement wins: the title, then the years the posting asks for, then
// the level the source gives, then phrases such as "recent graduates welcome". A job
// that needs two or more years is a no, because a new graduate cannot get it.

import { extractExperienceMentions } from '../jobTags/experience.js';
import { findSentence, toQuote } from './posting-text.js';

const ENTRY_TITLE = /\b(?:intern|interns|internship|trainee|traineeship|apprentice|apprenticeship|freshers?|new grad(?:uate)?|graduate|entry[- ]level|working student|co-?op|campus)\b/i;
const JUNIOR_TITLE = /\b(?:junior|jr\.?)(?![\p{L}])/iu;
/** "Member of Technical Staff" is a plain engineer's title, so that "staff" does not count. */
const SENIOR_TITLE = /\b(?:senior|sr\.?|(?<!technical )staff|principal|lead|director|head|vp|vice president|chief|distinguished|sde[- ]?(?:2|3|ii|iii))(?![\p{L}])/iu;

const YEARS_NOT_REQUIRED = /\b(?:nice to have|preferred|preferably|a plus|bonus|ideally|desirable|advantage(?:ous)?|optional)\b/i;
/** The company's own history, or an age limit. */
const YEARS_ABOUT_OTHERS = /\b(?:we have|we've|our (?:company|team|founders|firm)|with over|combined|founded|history|years? (?:of age|old|ago)|(?:past|last|next|first) \d+ years|industry leader|contract|fixed[- ]term|visa|bond)\b/i;
const EXPERIENCE = /\b(?:experience|experienced|expertise|background|track record|working (?:with|in|as|on)|hands[- ]on)\b/i;

const ENTRY_TEXT = /\b(?:no (?:prior |previous |work |professional )*experience (?:is )?(?:required|needed|necessary)|(?:recent|fresh|new) (?:college |university )?grad(?:uate)?s?\b|freshers? (?:welcome|can apply|are|with|or)|entry[- ]level (?:role|position|job|opportunity|engineer|developer|candidate)|start(?:ing)? your career|early[- ]career (?:role|position|candidates?|engineers?|program)|final[- ]year students?|20\d\d (?:batch|graduates?|pass[- ]?outs?))\b/i;

const ENTRY_SENIORITY = /^(?:entry[_ -]?level|student|student_college|internship|intern|graduate|no_experience)$/i;
const SENIOR_SENIORITY = /^(?:mid[_ -]?senior[_ -]?level|senior|senior_manager|manager|director|executive|lead|experienced|senior_level)$/i;

const answer = (entryLevel, entryLevelQuote) => ({ entryLevel, entryLevelQuote });

/** The highest minimum the posting asks for: "3+ years Java, 1 year React" needs three. */
function findRequiredYears(sentences) {
  let required = null;
  for (const sentence of sentences) {
    if (!EXPERIENCE.test(sentence) || YEARS_NOT_REQUIRED.test(sentence) || YEARS_ABOUT_OTHERS.test(sentence)) continue;
    const mentions = extractExperienceMentions(sentence);
    // "0-2 years" is reported once as a range and again as a single "2 years".
    const ranges = mentions.filter((mention) => mention.kind === 'range');
    const singles = mentions.filter((mention) => mention.kind === 'single'
      && !ranges.some((range) => mention.index >= range.index && mention.index < range.index + range.raw.length));
    for (const mention of [...ranges, ...singles]) {
      if (mention.min > 25) continue;
      if (!required || mention.min > required.years) required = { years: mention.min, quote: toQuote(sentence, mention.index) };
    }
  }
  return required;
}

export function readEntryLevel(job, sentences) {
  const title = String(job.JobTitle ?? '').trim();
  if (ENTRY_TITLE.test(title)) return answer('yes', toQuote(title));
  if (SENIOR_TITLE.test(title)) return answer('no', toQuote(title));

  const required = findRequiredYears(sentences);
  if (required) return answer(required.years >= 2 ? 'no' : 'yes', required.quote);
  if (JUNIOR_TITLE.test(title)) return answer('yes', toQuote(title));

  const seniority = String(job.sourceSeniority ?? '').trim();
  if (ENTRY_SENIORITY.test(seniority)) return answer('yes', `Experience level: ${seniority}`);
  if (SENIOR_SENIORITY.test(seniority)) return answer('no', `Experience level: ${seniority}`);

  const phrase = findSentence(sentences, ENTRY_TEXT, (sentence) => /\b(?:not|mentor|manage|coach|guide|hire|train)\w*\b/i.test(sentence));
  return phrase ? answer('yes', phrase.quote) : answer('unknown', null);
}
