// FILE: src/services/mcp/mcp-account-tools.js
// The MCP tools about the signed-in user's own data. Each names the scope it needs and
// gets the user id from the access token, never from its input.
//
// Notes, contact details and resume text are left out of every answer: the assistant
// does not need them, and what it receives leaves JobMesh.

import * as z from 'zod/v4';
import { addComeBackToOnce } from '../../models/seeker/comeback-jobs-model.js';
import { VALID_STAGES } from '../../models/seeker/seeker-user-shared-helpers.js';
import { buildJobUrl, toSingleLine } from '../email/templates/job-item-helpers.js';
import { matchResumeToJob } from '../seeker/match/job-match-service.js';
import { listTrackedApplications } from '../seeker/tracker/application-tracker-service.js';
import { loadJobSummary } from '../shared/job-summary-helpers.js';
import { jobIdSchema } from './mcp-public-tools.js';
import { MCP_SCOPES } from './mcp-settings.js';

const nullableText = z.string().nullable();

async function matchMyResume({ jobId }, userId) {
  const { job, blockers, checks, skills } = await matchResumeToJob(userId, jobId);
  const toCheck = ({ type, status, message }) => ({ type, status, message });
  return {
    job: { id: job.id, title: toSingleLine(job.title), company: job.company, url: buildJobUrl(job.id) },
    skillsLabel: skills.label, skillsFound: skills.found, skillsMissing: skills.missing,
    blockers: blockers.map(toCheck), thingsToCheck: checks.filter((check) => check.status === 'check').map(toCheck),
  };
}

async function saveJob({ jobId }, userId) {
  const job = await loadJobSummary(jobId);
  const isNew = await addComeBackToOnce(userId, job.id);
  return { isSaved: true, wasAlreadySaved: !isNew, title: toSingleLine(job.title), url: buildJobUrl(job.id) };
}

async function listMyApplications({ stage, page, limit }, userId) {
  const { applications } = await listTrackedApplications(userId, { stage: stage ?? null });
  const start = (page - 1) * limit;
  return {
    applications: applications.slice(start, start + limit).map((application) => ({
      jobId: String(application.jobId), title: application.jobTitle, company: application.company, stage: application.stage,
      appliedOn: application.appliedAt?.toISOString().slice(0, 10) ?? null,
      isFollowUpDue: application.followUp.isDue, url: buildJobUrl(application.jobId),
    })),
    totalCount: applications.length, page, hasMore: applications.length > start + limit,
  };
}

const checkSchema = z.array(z.object({ type: z.string(), status: z.string(), message: z.string() }));

export const ACCOUNT_TOOLS = Object.freeze([
  {
    name: 'match_my_resume',
    title: 'Match my resume to a job',
    description: 'Compare the resume the user saved on JobMesh with one job: skills found, skills missing, and '
      + 'anything that rules them out. Report the counts as they are; do not turn them into a score.',
    scope: MCP_SCOPES.READ,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: z.strictObject({ jobId: jobIdSchema }),
    outputSchema: z.object({
      job: z.object({ id: z.string(), title: z.string(), company: nullableText, url: z.string() }),
      skillsLabel: nullableText, skillsFound: z.array(z.string()), skillsMissing: z.array(z.string()),
      blockers: checkSchema, thingsToCheck: checkSchema,
    }),
    run: matchMyResume,
  },
  {
    name: 'save_job',
    title: 'Save a job',
    description: 'Save one job to the user\'s JobMesh list, to come back to later. It does not apply to the job. '
      + 'Use it only when the user asks to save the job.',
    scope: MCP_SCOPES.SAVE,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    inputSchema: z.strictObject({ jobId: jobIdSchema }),
    outputSchema: z.object({ isSaved: z.boolean(), wasAlreadySaved: z.boolean(), title: z.string(), url: z.string() }),
    run: saveJob,
  },
  {
    name: 'list_my_applications',
    title: 'List my applications',
    description: 'List the jobs the user marked as applied on JobMesh, newest first, with their stage and whether a '
      + 'follow-up is due.',
    scope: MCP_SCOPES.READ,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: z.strictObject({
      stage: z.enum(VALID_STAGES).optional(),
      page: z.number().int().min(1).max(50).default(1),
      limit: z.number().int().min(1).max(25).default(10),
    }),
    outputSchema: z.object({
      applications: z.array(z.object({
        jobId: z.string(), title: nullableText, company: nullableText, stage: z.string(), appliedOn: nullableText,
        isFollowUpDue: z.boolean(), url: z.string(),
      })),
      totalCount: z.number(), page: z.number(), hasMore: z.boolean(),
    }),
    run: listMyApplications,
  },
]);

/** Tool name to the scope it needs. Public tools are not in here. */
export const SCOPE_BY_TOOL = Object.freeze(Object.fromEntries(ACCOUNT_TOOLS.map(({ name, scope }) => [name, scope])));
