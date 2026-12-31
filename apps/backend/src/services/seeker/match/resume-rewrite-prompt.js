// FILE: src/services/seeker/match/resume-rewrite-prompt.js
// AI task "resume_rewrites": the same facts, better worded.

import { cleanAiText, UNTRUSTED_DATA_RULE } from '../ai/ai-text-helpers.js';
import { findInventedFacts } from './resume-fact-check-helpers.js';

const MAXIMUM_REWRITE_LENGTH = 300;

const SYSTEM_PROMPT = `You reword lines of a student's resume.
${UNTRUSTED_DATA_RULE}
Return ONLY JSON: {"rewrites":[{"lineId":"","text":""}]}.
- Reword each line in "resume" using only the facts in its own "text" and "allowedFacts".
- NEVER add a number, result, skill, tool, team, customer, role or quality that is not there. A plain true line is better than an impressive false one.
- Start with a verb that says what was done, such as Built, Wrote, Tested or Designed. No "I" or "we".
- One sentence, at most 200 characters. Keep the language of the original line.
- Leave a line out when you cannot improve it without adding facts.`;

export const resumeRewriteHandler = Object.freeze({
  systemPrompt: SYSTEM_PROMPT,
  buildPromptData: ({ lines }) => ({ resume: lines }),
  readResult(answer, { lines }) {
    const lineById = new Map(lines.map((line) => [line.lineId, line]));
    const rewrites = [];
    let rejectedCount = 0;
    for (const candidate of Array.isArray(answer.rewrites) ? answer.rewrites : []) {
      const line = lineById.get(candidate?.lineId);
      const text = cleanAiText(candidate?.text, MAXIMUM_REWRITE_LENGTH);
      if (!line || !text || text === line.text) continue;
      lineById.delete(line.lineId); // one rewrite per line
      if (findInventedFacts(text, `${line.text}\n${line.allowedFacts}`).length > 0) rejectedCount += 1;
      else rewrites.push({ lineId: line.lineId, originalText: line.text, suggestedText: text });
    }
    if (rewrites.length === 0 && rejectedCount === 0) throw new Error('No usable rewrites');
    return { rewrites, rejectedCount };
  },
});
