// FILE: src/core/jobFacts/work-mode.js
// Remote, hybrid, on-site, or unknown. A city alone does not say on-site.

import { normalizeWorkMode } from '../processor/mappers/mapper-helpers.js';
import { getLocationTexts } from './location-facts.js';
import { findSentence } from './posting-text.js';

const HYBRID_TEXT = /\b(?:hybrid (?:role|position|work|working|model|schedule|environment|setup|arrangement|policy)|(?:role|position|job) is hybrid|\w+ days? (?:a|per|\/|each) ?week (?:in|from|at) (?:the|our) \w* ?office|\w+ days? (?:in|from|at) (?:the|our) \w* ?office (?:a|per|each) week)\b/i;
const REMOTE_TEXT = /\b(?:(?:fully|100%|completely|entirely) remote|remote[- ]first|(?:role|position|job|opportunity) is (?:a )?(?:fully )?remote|this is a (?:fully )?remote (?:role|position|job|opportunity)|remote (?:role|position|job|opportunity))\b/i;
const ONSITE_TEXT = /\b(?:(?:role|position|job) is (?:fully )?(?:on-?site|in[- ]office|in[- ]person)|(?:fully|100%) (?:on-?site|in[- ]office)|(?:on-?site|in[- ]office) (?:role|position|job)|(?:5|five) days (?:a|per) week in (?:the|our) office)\b/i;
const NEGATIVE = /\b(?:not|no|isn't|cannot|can't|never|unable)\b[^.]{0,40}\b(?:remote|hybrid)\b|\bremote\b[^.]{0,30}\bnot\b/i;

const known = (workMode, workModeQuote) => ({ workMode, workModeQuote });

/** A structured value we can trust. Older Greenhouse rows said on-site whenever a city was given. */
function readSourceField(job) {
  const workMode = normalizeWorkMode(job.WorkplaceType);
  if (!workMode || (workMode === 'on-site' && job.ATSPlatform === 'greenhouse')) return null;
  return known(workMode, `Workplace: ${job.WorkplaceType}`);
}

function readShortText(text) {
  if (/\bhybrid\b/i.test(text)) return known('hybrid', text);
  if (/\b(?:remote|work from home|wfh)\b/i.test(text) && !/\bremote (?:sensing|monitoring|support|access|control)/i.test(text)) return known('remote', text);
  return null;
}

export function readWorkMode(job, sentences) {
  const direct = readSourceField(job)
    ?? [...getLocationTexts(job), job.JobTitle ?? ''].map(readShortText).find(Boolean);
  if (direct) return direct;

  const isNegative = (sentence) => NEGATIVE.test(sentence);
  const found = [['hybrid', HYBRID_TEXT], ['on-site', ONSITE_TEXT], ['remote', REMOTE_TEXT]]
    .map(([workMode, pattern]) => [workMode, findSentence(sentences, pattern, isNegative)])
    .filter(([, sentence]) => sentence);
  // "Hybrid" next to "on-site" is one policy described twice; remote next to either is a contradiction.
  if (found.length === 0 || (found.length > 1 && found.at(-1)[0] === 'remote')) return known('unknown', null);
  return known(found[0][0], found[0][1].quote);
}
