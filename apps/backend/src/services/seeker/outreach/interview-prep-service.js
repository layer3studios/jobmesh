// FILE: src/services/seeker/outreach/interview-prep-service.js
// Interview preparation for one job. A basic set comes from rules at once; the AI set
// is made once per job and resume, then served from the cache.

import { loadJobSummary } from '../../shared/job-summary-helpers.js';
import { requestAiTask, AI_TASK_KINDS } from '../ai/ai-task-service.js';
import { toJobPromptData, toResumePromptData } from '../ai/ai-text-helpers.js';
import { loadResumeProfile } from '../match/job-match-service.js';
import { compareSkills } from '../match/skill-match-helpers.js';

const MAXIMUM_SKILLS = 5;

/** Questions that follow directly from the job's skills and the student's own work. */
export function buildBasicPrep(job, profile) {
  const { found, missing } = compareSkills(job, profile);
  const projects = (profile.projects ?? []).filter((project) => project.name).slice(0, 2);
  const [latestJob] = (profile.experience ?? []).filter((entry) => entry.company);
  const question = (type, text, howToAnswer) => ({ type, question: text, howToAnswer });
  return {
    questions: [
      question('behavioural', 'Tell me about yourself.', 'One minute: what you study or do now, one thing you built, and why this role.'),
      ...projects.map((project) => question('project', `Walk me through ${project.name}.`, 'The problem, your part, one hard decision, and what you would change now.')),
      ...(latestJob ? [question('project', `What did you work on at ${latestJob.company}?`, 'One task from start to finish, and what you did yourself.')] : []),
      ...found.slice(0, MAXIMUM_SKILLS).map((skill) => question('technical', `How have you used ${skill}?`, 'Name the project, what you used it for, and one problem you solved.')),
      ...missing.slice(0, 2).map((skill) => question('technical', `Have you worked with ${skill}?`, 'Be honest. Say what you know that is close to it, and how you would learn it.')),
      question('company', `Why do you want to work${job.company ? ` at ${job.company}` : ' here'}?`, 'One specific thing about their product or team, and how the role fits it.'),
    ],
    topics: [...missing, ...found].slice(0, 6).map((skill) => ({ name: skill, isOnResume: found.includes(skill) })),
  };
}

export async function requestInterviewPrep(userId, jobId, dependencies) {
  const [profile, job] = await Promise.all([loadResumeProfile(userId), loadJobSummary(jobId)]);
  const ai = await requestAiTask({
    userId, kind: AI_TASK_KINDS.INTERVIEW_PREP, jobId: job.id,
    input: { job: toJobPromptData(job), resume: toResumePromptData(profile) },
  }, dependencies);
  return {
    job: { id: job.id, title: job.title, company: job.company }, basic: buildBasicPrep(job, profile), ai,
  };
}
