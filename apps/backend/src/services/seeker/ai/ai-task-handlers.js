// FILE: src/services/seeker/ai/ai-task-handlers.js
// One handler per kind of AI task: its prompt, what is sent, and how the answer is
// checked. readResult throws when an answer is unusable, which makes the worker retry.

import { matchSuggestionHandler } from '../match/match-suggestion-prompt.js';
import { resumeRewriteHandler } from '../match/resume-rewrite-prompt.js';
import { coldEmailHandler } from '../outreach/cold-email-prompt.js';
import { interviewPrepHandler } from '../outreach/interview-prep-prompt.js';
import { AI_TASK_KINDS } from './ai-task-service.js';

export const AI_TASK_HANDLERS = Object.freeze({
  [AI_TASK_KINDS.MATCH_SUGGESTIONS]: matchSuggestionHandler,
  [AI_TASK_KINDS.RESUME_REWRITES]: resumeRewriteHandler,
  [AI_TASK_KINDS.COLD_EMAIL]: coldEmailHandler,
  [AI_TASK_KINDS.INTERVIEW_PREP]: interviewPrepHandler,
});
