// FILE: src/services/seeker/match/resume-fix-service.js
// Finds weak lines in a resume by rule, and asks AI to reword them. Every rewrite is
// checked against the original line before the student sees it.

import { requestAiTask, AI_TASK_KINDS } from '../ai/ai-task-service.js';
import { loadResumeProfile } from './job-match-service.js';

const MAXIMUM_LINES = 12;
const MINIMUM_LINE_LENGTH = 20;
const MAXIMUM_GOOD_LENGTH = 220;
const MAXIMUM_LINE_LENGTH = 500;

const RULES = Object.freeze([
  { code: 'WEAK_OPENING', pattern: /^(?:responsible for|worked on|helped|assisted|involved in|participated|tasked with|duties)/i, advice: 'Start with what you did: built, wrote, tested, fixed.' },
  { code: 'FIRST_PERSON', pattern: /\b(?:I|my|me|we|our)\b/, advice: 'Leave out "I", "my" and "we".' },
  { code: 'NO_NUMBER', isMissing: true, pattern: /\d/, advice: 'If you know a number, add it: users, records, time saved, team size.' },
]);

function findIssues(line) {
  const issues = RULES.filter(({ pattern, isMissing }) => pattern.test(line) !== Boolean(isMissing))
    .map(({ code, advice }) => ({ code, advice }));
  if (line.length > MAXIMUM_GOOD_LENGTH) {
    issues.push({ code: 'TOO_LONG', advice: 'Shorten this to two lines at most.' });
  }
  return issues;
}

/** Every line worth rewording, with the facts a rewrite may use. */
export function listResumeLines(profile) {
  const fromExperience = (profile.experience ?? []).flatMap((entry, entryIndex) => (
    (entry.responsibilities ?? []).map((text, lineIndex) => ({
      lineId: `experience-${entryIndex}-${lineIndex}`, section: 'experience', text,
      entryName: [entry.title, entry.company].filter(Boolean).join(', ') || null,
      allowedFacts: [entry.title, entry.company, ...(entry.technologies ?? [])].filter(Boolean).join(', '),
    }))));
  const fromProjects = (profile.projects ?? []).filter((project) => project.description)
    .map((project, projectIndex) => ({
      lineId: `project-${projectIndex}`, section: 'projects', text: project.description, entryName: project.name,
      allowedFacts: [project.name, ...(project.technologies ?? [])].filter(Boolean).join(', '),
    }));
  return [...fromExperience, ...fromProjects]
    .filter(({ text }) => text.length >= MINIMUM_LINE_LENGTH)
    .map((line) => ({ ...line, text: line.text.slice(0, MAXIMUM_LINE_LENGTH), issues: findIssues(line.text) }));
}

/** Weakest lines first, as rules see them, plus an AI task that rewords them. */
export async function requestResumeFixes(userId, dependencies) {
  const profile = await loadResumeProfile(userId);
  const lines = listResumeLines(profile).filter((line) => line.issues.length > 0)
    .sort((left, right) => right.issues.length - left.issues.length)
    .slice(0, MAXIMUM_LINES);
  const publicLines = lines.map(({ allowedFacts, ...line }) => line);
  if (lines.length === 0) {
    return { lines: publicLines, ai: { status: 'not_needed', taskId: null, result: null, errorCode: null } };
  }
  const ai = await requestAiTask({
    userId, kind: AI_TASK_KINDS.RESUME_REWRITES,
    input: { lines: lines.map(({ lineId, text, allowedFacts }) => ({ lineId, text, allowedFacts })) },
  }, dependencies);
  return { lines: publicLines, ai };
}
