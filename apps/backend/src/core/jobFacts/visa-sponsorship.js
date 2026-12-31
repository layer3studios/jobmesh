// FILE: src/core/jobFacts/visa-sponsorship.js
// Does the employer sponsor a visa: yes, no, or unknown.

import { toQuote } from './posting-text.js';

const SPONSOR = /\bsponsor(?:s|ed|ing|ship)?\b/i;
const VISA_CONTEXT = /\b(?:visas?|immigration|work permits?|work authori[sz]ation|employment authori[sz]ation|authori[sz]ed to work|right to work|h-?1b|employment[- ]based|skilled worker|sponsorship (?:now|for (?:this|employment|work)|to work)|(?:require|need|requiring|offer|provide|without) (?:\w+ ){0,3}sponsorship)\b/i;
const VISA_SUPPORT = /\b(?:visa (?:and relocation )?(?:support|assistance)|relocation (?:and|&) visa (?:support|assistance|sponsorship)?)\b/i;

const REFUSAL = new RegExp([
  "\\b(?:not|no|unable|cannot|can't|won't|don't|doesn't|isn't|aren't|neither|never|unfortunately)\\b[^.;]{0,90}\\bsponsor",
  '\\bsponsor\\w*\\b[^.;]{0,60}\\b(?:not|unavailable|isn\'t|cannot|no longer)\\b',
  '\\bwithout\\b[^.;]{0,60}\\bsponsor',
  "\\b(?:no|not|unable|cannot|don't)\\b[^.;]{0,60}\\bvisa (?:support|assistance)",
].join('|'), 'i');
const OFFER = new RegExp([
  '\\b(?:we|company|employer|team)\\b[^.;]{0,30}\\b(?:sponsor|offer|provide|support)\\w*\\b[^.;]{0,40}\\b(?:visas?|sponsorship)\\b',
  '\\bsponsorship\\b[^.;]{0,25}\\b(?:is |are )?(?:available|offered|provided|possible|considered)\\b',
  '\\b(?:visa )?sponsorship (?:available|offered|provided)\\b', '\\bvisas? sponsored\\b',
  '\\b(?:offer|provide|including|with|benefits?)\\b[^.;]{0,40}\\bvisa (?:support|assistance|sponsorship)\\b',
].join('|'), 'i');
/** A form question, or an offer that depends on something, settles nothing. Nor does a bare "Visa sponsorship" heading. */
const UNDECIDED = /\?|\b(?:may|might|case[- ]by[- ]case|depending|certain (?:roles|positions)|some (?:roles|positions)|if eligible)\b/i;

export function readVisaSponsorship(sentences) {
  const answers = new Map();
  for (const sentence of sentences) {
    const isAboutVisas = (SPONSOR.test(sentence) && VISA_CONTEXT.test(sentence)) || VISA_SUPPORT.test(sentence);
    if (!isAboutVisas || UNDECIDED.test(sentence)) continue;
    const refusal = REFUSAL.exec(sentence);
    const offer = refusal ? null : OFFER.exec(sentence);
    const answer = refusal ? 'no' : offer && 'yes';
    if (answer && !answers.has(answer)) answers.set(answer, toQuote(sentence, (refusal ?? offer).index));
  }
  // A posting that says both ("we sponsor, but not for this role") is left unknown.
  if (answers.size !== 1) return { visaSponsorship: 'unknown', visaSponsorshipQuote: null };
  const [[visaSponsorship, visaSponsorshipQuote]] = answers;
  return { visaSponsorship, visaSponsorshipQuote };
}
