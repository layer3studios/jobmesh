// FILE: src/services/seeker/outreach/interview-prep-prompt.js
// AI task "interview_prep": likely questions for one job and one resume.

import { cleanAiList, cleanAiText, FACTS_ONLY_RULE, UNTRUSTED_DATA_RULE } from '../ai/ai-text-helpers.js';

const QUESTION_TYPES = ['technical', 'project', 'behavioural', 'company'];
const MAXIMUM_QUESTIONS = 12;

const SYSTEM_PROMPT = `You prepare a student for one entry-level job interview.
${UNTRUSTED_DATA_RULE}
${FACTS_ONLY_RULE}
Return ONLY JSON: {"questions":[{"type":"technical","question":"","howToAnswer":""}],"topics":[{"name":"","whatToRevise":[""]}]}.
- questions: 8 to ${MAXIMUM_QUESTIONS}. type is one of ${QUESTION_TYPES.join(', ')}. Ask about this job's skills and about named projects or jobs in "resume".
- howToAnswer: at most 250 characters of advice on what to cover. Do not write an answer in the student's name.
- topics: at most 6 things to revise, each with 2 to 4 short points.
- These are likely questions. Never claim the company asks them.`;

export const interviewPrepHandler = Object.freeze({
  systemPrompt: SYSTEM_PROMPT,
  buildPromptData: ({ job, resume }) => ({ job, resume }),
  readResult(answer) {
    const questions = (Array.isArray(answer.questions) ? answer.questions : [])
      .map((entry) => ({
        type: QUESTION_TYPES.includes(entry?.type) ? entry.type : 'technical',
        question: cleanAiText(entry?.question, 300),
        howToAnswer: cleanAiText(entry?.howToAnswer, 300),
      }))
      .filter((entry) => entry.question).slice(0, MAXIMUM_QUESTIONS);
    const topics = (Array.isArray(answer.topics) ? answer.topics : [])
      .map((topic) => ({
        name: cleanAiText(topic?.name, 80),
        whatToRevise: cleanAiList(topic?.whatToRevise, { maximumItems: 4, maximumLength: 160 }),
      }))
      .filter((topic) => topic.name).slice(0, 6);
    if (questions.length < 3) throw new Error('Too few questions');
    return { questions, topics };
  },
});
