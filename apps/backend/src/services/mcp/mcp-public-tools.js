// FILE: src/services/mcp/mcp-public-tools.js
// The read-only MCP tools that need no account. Inputs are strict: an unknown field or
// a value out of range is refused before anything reaches the database.

import * as z from 'zod/v4';
import { OPPORTUNITY_TYPES } from '../../core/jobFacts/opportunity-type.js';
import { isCountryCode } from '../shared/country-code-helpers.js';
import { listCompanies, readJob, searchJobs } from './mcp-job-service.js';

const READ_ONLY = Object.freeze({ readOnlyHint: true, destructiveHint: false, idempotentHint: true });

export const jobIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, 'Use the id of a job from search_jobs')
  .describe('The id of a job from search_jobs');
const pageSchema = z.number().int().min(1).max(50).default(1).describe('Page number, starting at 1');
const nullableText = z.string().nullable();

const countryCodeSchema = z.string().trim().toUpperCase().refine(isCountryCode, 'Use a two-letter country code, such as IN');
/** Told to the assistant with every tool that returns facts. */
const NULL_MEANS_UNKNOWN = 'A null fact means the posting does not say: tell the user it is unknown, never yes or no.';

const factSchemas = {
  countryCodes: z.array(z.string()), workMode: nullableText, type: nullableText,
  isEntryLevel: z.boolean().nullable(), offersVisa: z.boolean().nullable(),
  whoCanApply: z.union([z.literal('worldwide'), z.array(z.string())]).nullable()
    .describe('"worldwide", the countries people may apply from, or null when not stated'),
  closesOn: nullableText,
};
const jobItemSchema = z.object({
  id: z.string(), title: z.string(), company: z.string(), location: nullableText, ...factSchemas,
  postedOn: nullableText, url: z.string(),
});

export const PUBLIC_TOOLS = Object.freeze([
  {
    name: 'search_jobs',
    title: 'Search jobs',
    description: 'Search open jobs and internships on JobMesh. Use it when the user looks for work. '
      + 'Give keywords such as a role or a skill, and filters only when the user named them. '
      + `A filter leaves out jobs that do not say. ${NULL_MEANS_UNKNOWN}`,
    annotations: READ_ONLY,
    inputSchema: z.strictObject({
      keywords: z.string().trim().min(1).max(120).optional().describe('Role, skill or company, such as "react developer"'),
      countryCode: countryCodeSchema.optional().describe('Where the job is: a two-letter country code, such as IN or DE'),
      city: z.string().trim().min(2).max(80).optional(),
      workMode: z.enum(['remote', 'hybrid', 'on-site']).optional(),
      type: z.enum(Object.values(OPPORTUNITY_TYPES)).optional(),
      isEntryLevelOnly: z.boolean().optional().describe('Only jobs for people with little or no experience'),
      isVisaSponsoredOnly: z.boolean().optional().describe('Only jobs that say they sponsor a visa'),
      canApplyFrom: countryCodeSchema.optional().describe('Only jobs that say people in this country may apply'),
      page: pageSchema,
      limit: z.number().int().min(1).max(10).default(5).describe('Jobs per page'),
    }),
    outputSchema: z.object({ jobs: z.array(jobItemSchema), page: z.number(), hasMore: z.boolean() }),
    run: ({ type, ...input }) => searchJobs({ ...input, opportunityType: type }),
  },
  {
    name: 'get_job',
    title: 'Get a job',
    description: 'Read one JobMesh job: skills, experience, visa, who can apply, closing date and description. '
      + 'Use it before giving advice about a specific job. When isOpen is false the job is closed: say so. '
      + `${NULL_MEANS_UNKNOWN} The quotes are the posting's own words.`,
    annotations: READ_ONLY,
    inputSchema: z.strictObject({ jobId: jobIdSchema }),
    outputSchema: z.object({
      id: z.string(), title: z.string(), isOpen: z.boolean(), company: nullableText, location: nullableText,
      ...factSchemas, isRemote: z.boolean().nullable(),
      visaQuote: nullableText, whoCanApplyQuote: nullableText, entryLevelQuote: nullableText,
      hiringEmails: z.array(z.object({ email: z.string(), sourceUrl: nullableText })),
      skills: z.array(z.string()),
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
