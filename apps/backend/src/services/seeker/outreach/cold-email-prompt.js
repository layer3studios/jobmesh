// FILE: src/services/seeker/outreach/cold-email-prompt.js
// AI task "cold_email": a better worded version of the template draft.

import { cleanAiText, FACTS_ONLY_RULE, UNTRUSTED_DATA_RULE } from '../ai/ai-text-helpers.js';
import { findInventedFacts } from '../match/resume-fact-check-helpers.js';
import { buildComposeLinks } from './compose-link-helpers.js';

const SYSTEM_PROMPT = `You write one short email from a student to a hiring team.
${UNTRUSTED_DATA_RULE}
${FACTS_ONLY_RULE}
Return ONLY JSON: {"subject":"","body":""}.
- body: 60 to 120 words, plain text, short paragraphs separated by a blank line.
- Start with "Hello,". Say which role it is, then one or two facts from "resume" that fit it, then one simple question.
- Do not write links, email addresses, phone numbers, placeholders in brackets, flattery or buzzwords.
- Do not end with a name. The signature is added later.
- subject: at most 70 characters.`;

const PLACEHOLDER = /\[[^\]]{2,40}\]|\{\{|<[^>]{2,40}>/;

export const coldEmailHandler = Object.freeze({
  systemPrompt: SYSTEM_PROMPT,
  buildPromptData: ({ job, resume, companyName }) => ({ job, resume, companyName }),
  readResult(answer, { job, resume, companyName, studentName, jobUrl, recipientEmail }) {
    const subject = cleanAiText(answer.subject, 100);
    const text = cleanAiText(answer.body, 1500, { shouldKeepLines: true });
    if (!subject || text.length < 80 || PLACEHOLDER.test(`${subject} ${text}`)) throw new Error('No usable draft');
    // The job may be named, but only the resume may back a claim about the student.
    const source = [
      JSON.stringify(resume), companyName, studentName, job?.title, job?.company, job?.location, 'Hello Thank',
    ].filter(Boolean).join('\n');
    if (findInventedFacts(`${subject}\n${text}`, source).length > 0) throw new Error('The draft adds facts');
    const body = [text, jobUrl ? `Job link: ${jobUrl}` : null, `Thank you,\n${studentName}`].filter(Boolean).join('\n\n');
    return { to: recipientEmail, subject, body, ...buildComposeLinks({ to: recipientEmail, subject, body }) };
  },
});
