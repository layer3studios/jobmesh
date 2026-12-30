// FILE: src/services/seeker/match/resume-fact-check-helpers.js
// Decides whether a rewritten line says more than the original did. A prompt that says
// "do not invent" is a request; this is the check. It is strict on purpose: losing a
// good rewrite costs little, a false claim on a resume can cost a job.

import { inferTechStack } from '../../../core/jobTags/techStack.js';
import { normalizeSkill } from '../profile-match-helpers.js';

const NUMBER_WORDS = 'two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?|millions?|billions?|lakhs?|crores?|half|double|triple';
const NUMBERS = new RegExp(`\\d+(?:[.,]\\d+)*|\\b(?:${NUMBER_WORDS})\\b`, 'gi');

/** Claims of a result, a role or an honour. Each stem must already be in the original. */
const CLAIM_STEMS = [
  'award', 'led', 'lead', 'manag', 'mentor', 'supervis', 'spearhead', 'head', 'own', 'architect', 'found',
  'increas', 'reduc', 'improv', 'boost', 'doubl', 'tripl', 'sav', 'grew', 'grow', 'cut', 'accelerat', 'optimi',
  'enhanc', 'streamlin', 'faster', 'scal', 'production', 'enterprise', 'million', 'client', 'customer', 'stakeholder',
  'revenue', 'award-winning', 'successful', 'significant', 'expert',
];
/** Words that say the same thing, so changing one for another is not a new claim. */
const SAME_CLAIM = [['led', 'lead', 'head', 'spearhead', 'manag', 'supervis'], ['improv', 'enhanc', 'optimi'], ['increas', 'grew', 'grow', 'boost'], ['reduc', 'cut']];

const toWords = (text) => text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
const hasStem = (words, stem) => words.some((word) => (
  ['led', 'lead', 'head', 'own', 'cut', 'found', 'sav', 'scal'].includes(stem)
    ? new RegExp(`^${stem}(?:e|ed|es|s|ing|er|ers|able|ability)?$`).test(word) : word.startsWith(stem)));

const listNumbers = (text) => (text.match(NUMBERS) ?? []).map((number) => number.toLowerCase().replace(/,/g, ''));
const listSkills = (text) => inferTechStack({ JobTitle: '', DescriptionPlain: text }).map(normalizeSkill);

/** Capitalised words that do not start a sentence: names of companies, products, places. */
const listNames = (text) => [...text.matchAll(/(?<=[a-z0-9,;:)]\s)([A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#])/g)].map((match) => match[1]);

/**
 * What the rewrite claims that the source does not. An empty list means it is safe.
 * `source` is the original line plus the entry it belongs to (title, company, tools).
 */
export function findInventedFacts(rewrite, source) {
  const invented = [];
  const sourceNumbers = new Set(listNumbers(source));
  invented.push(...listNumbers(rewrite).filter((number) => !sourceNumbers.has(number)));

  const sourceSkills = new Set(listSkills(source));
  invented.push(...listSkills(rewrite).filter((skill) => !sourceSkills.has(skill)));

  const sourceLower = source.toLowerCase();
  invented.push(...listNames(rewrite).filter((name) => !sourceLower.includes(name.toLowerCase())));

  const sourceWords = toWords(source);
  const rewriteWords = toWords(rewrite);
  for (const stem of CLAIM_STEMS) {
    if (!hasStem(rewriteWords, stem)) continue;
    const equals = SAME_CLAIM.find((group) => group.includes(stem)) ?? [stem];
    if (!equals.some((equalStem) => hasStem(sourceWords, equalStem))) invented.push(stem);
  }
  return [...new Set(invented)];
}
