// FILE: src/services/seeker/match/match-suggestion-prompt.js
// AI task "match_suggestions": what to change in the resume before applying here.

import { cleanAiText, FACTS_ONLY_RULE, UNTRUSTED_DATA_RULE } from '../ai/ai-text-helpers.js';

const MAXIMUM_SUGGESTIONS = 5;

const SYSTEM_PROMPT = `You help a student prepare one job application.
${UNTRUSTED_DATA_RULE}
${FACTS_ONLY_RULE}
Return ONLY JSON: {"suggestions":[{"action":"","reason":""}]}.
- At most ${MAXIMUM_SUGGESTIONS} suggestions, most useful first.
- action: one concrete change to the resume or the application, at most 200 characters. Name the resume entry it is about.
- reason: why it helps for this job, at most 200 characters.
- For a skill in "skillsMissing", suggest adding it only as "if you have used it", or how to learn it. Never say the student has it.
- Do not give a score, a percentage or a chance of success. Do not mention ATS.`;

const PROMISES_A_SCORE = /\bATS\b|\b\d{1,3}\s?(?:%|percent)|\bscore\b/i;

export const matchSuggestionHandler = Object.freeze({
  systemPrompt: SYSTEM_PROMPT,
  buildPromptData: (input) => input,
  readResult(answer) {
    const suggestions = (Array.isArray(answer.suggestions) ? answer.suggestions : [])
      .map((suggestion) => ({
        action: cleanAiText(suggestion?.action, 240), reason: cleanAiText(suggestion?.reason, 240),
      }))
      .filter(({ action, reason }) => action && !PROMISES_A_SCORE.test(`${action} ${reason}`))
      .slice(0, MAXIMUM_SUGGESTIONS);
    if (suggestions.length === 0) throw new Error('No usable suggestions');
    return { suggestions };
  },
});
