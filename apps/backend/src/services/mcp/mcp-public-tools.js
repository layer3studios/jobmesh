// FILE: src/services/mcp/mcp-public-tools.js
// The read-only MCP tools that need no account. Inputs are strict: an unknown field or
// a value out of range is refused before anything reaches the database.

import * as z from 'zod/v4';
import { isCountryCode } from '../shared/country-code-helpers.js';
import { listCompanies, readJob, searchJobs } from './mcp-job-service.js';

const READ_ONLY = Object.freeze({ readOnlyHint: true, destructiveHint: false, idempotentHint: true });

export const jobIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, 'Use the id of a job from search_jobs')
  .describe('The id of a job from search_jobs');
const pageSchema = z.number().int().min(1).max(50).default(1).describe('Page number, starting at 1');
const nullableText = z.string().nullable();

const jobItemSchema = z.object({
  id: z.string(), title: z.string(), company: z.string(), location: nullableText, workMode: nullableText,
  type: nullableText, postedOn: nullableText, url: z.string(),
});

export const PUBLIC_TOOLS = Object.freeze([
  {
    name: 'search_jobs',
    title: 'Search jobs',
    description: 'Search open jobs and internships on JobMesh. Use it when the user looks for work. '
      + 'Give keywords such as a role or a skill, and filters only when the user named them.',
    annotations: READ_ONLY,
    inputSchema: z.strictObject({
      keywords: z.string().trim().min(1).max(120).optional().describe('Role, skill or company, such as "react developer"'),
      countryCode: z.string().trim().toUpperCase().refine(isCountryCode, 'Use a two-letter country code, such as IN')
        .optional().describe('Two-letter country code, such as IN or DE'),
      city: z.string().trim().min(2).max(80).optional(),
      workMode: z.enum(['remote', 'hybrid', 'on-site']).optional(),
      isEntryLevelOnly: z.boolean().optional().describe('Only jobs for people with little or no experience'),
      page: pageSchema,
      limit: z.number().int().min(1).max(10).default(5).describe('Jobs per page'),
    }),
    outputSchema: z.object({ jobs: z.array(jobItemSchema), page: z.number(), hasMore: z.boolean() }),
    run: searchJobs,
  },
  {
    name: 'get_job',
    title: 'Get a job',
    description: 'Read one JobMesh job: skills, experience, visa, closing date and description. '
      + 'Use it before giving advice about a specific job. When isOpen is false the job is closed: say so.',
    annotations: READ_ONLY,
    inputSchema: z.strictObject({ jobId: jobIdSchema }),
    outputSchema: z.object({
      id: z.string(), title: z.string(), isOpen: z.boolean(), company: nullableText, location: nullableText,
      countryCodes: z.array(z.string()), isRemote: z.boolean(), isEntryLevel: z.boolean(),
      offersVisa: z.boolean().nullable(), type: nullableText, closesOn: nullableText, skills: z.array(z.string()),
      minimumExperienceYears: z.number().nullable(), education: nullableText, description: z.string(),
      isDescriptionShortened: z.boolean(), url: z.string(),
    }),
    run: ({ jobId }) => readJob(jobId),
  },
  {
    name: 'list_companies',
    title: 'List companies',
    description: 'List companies with open jobs on JobMesh, most jobs first. '
      + 'Use it when the user asks who is hiring, or whether a company is on JobMesh.',
    annotations: READ_ONLY,
    inputSchema: z.strictObject({
      nameContains: z.string().trim().min(1).max(80).optional().describe('Part of a company name'),
      page: pageSchema,
      limit: z.number().int().min(1).max(25).default(10).describe('Companies per page'),
    }),
    outputSchema: z.object({
      companies: z.array(z.object({
        name: z.string(), openJobs: z.number(), cities: z.array(z.string()), url: z.string(),
      })),
      page: z.number(), hasMore: z.boolean(),
    }),
    run: listCompanies,
  },
]);
