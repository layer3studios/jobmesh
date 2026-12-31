// FILE: src/services/seeker/match/job-match-service.js
// Resume against one job. The match itself is rules only, so it is instant, free and
// the same every time. AI is used for one thing: suggestions, and only when asked.

import { HttpError } from '../../../middleware/error-handler-middleware.js';
import { getProfileForUser } from '../../../models/seeker/seeker-profile-helpers.js';
import { toOid, usersCol } from '../../../models/seeker/seeker-user-shared-helpers.js';
import { loadJobSummary } from '../../shared/job-summary-helpers.js';
import { requestAiTask, AI_TASK_KINDS } from '../ai/ai-task-service.js';
import { toJobPromptData, toResumePromptData } from '../ai/ai-text-helpers.js';
import { CHECK_STATUSES, readApplicantFacts, runBlockerChecks } from './blocker-helpers.js';
import { compareSkills } from './skill-match-helpers.js';
import { readWorkCountries } from './work-country-service.js';

/** The student's parsed resume, or a clear error that asks for one. */
export async function loadResumeProfile(userId) {
  const profile = await getProfileForUser(userId);
  if (!profile) throw new HttpError(400, 'Upload your resume first.', 'NO_PROFILE');
  return profile;
}

async function loadExtraSkills(userId) {
  const user = await (await usersCol()).findOne({ _id: toOid(userId) }, { projection: { skills: 1 } });
  return (user?.skills ?? []).filter((skill) => typeof skill === 'string');
}

/** The match for an already loaded job and resume. */
export async function compareResumeWithJob(userId, job, profile) {
  const workCountries = await readWorkCountries(userId, profile);
  const checks = runBlockerChecks(job, readApplicantFacts(profile, workCountries.countryCodes));
  return {
    job: { id: job.id, title: job.title, company: job.company, location: job.location },
    blockers: checks.filter((check) => check.status === CHECK_STATUSES.BLOCKED),
    checks,
    skills: compareSkills(job, profile, await loadExtraSkills(userId)),
    workCountries,
  };
}

export async function matchResumeToJob(userId, jobId) {
  const [profile, job] = await Promise.all([loadResumeProfile(userId), loadJobSummary(jobId)]);
  return compareResumeWithJob(userId, job, profile);
}

/** The match plus an AI task with suggestions for this job. */
export async function requestMatchSuggestions(userId, jobId, dependencies) {
  const [profile, job] = await Promise.all([loadResumeProfile(userId), loadJobSummary(jobId)]);
  const match = await compareResumeWithJob(userId, job, profile);
  const ai = await requestAiTask({
    userId, kind: AI_TASK_KINDS.MATCH_SUGGESTIONS, jobId: job.id,
    input: {
      job: toJobPromptData(job), resume: toResumePromptData(profile),
      skillsFound: match.skills.found, skillsMissing: match.skills.missing,
    },
  }, dependencies);
  return { match, ai };
}
