// FILE: src/services/shared/job-summary-helpers.js
// One job, scraped (PascalCase) or posted here (camelCase), in one shape.

import { findJobById } from '../../Db/jobs/queries.js';
import { getPlainDescription } from '../../core/jobTags/helpers.js';
import { inferTechStack } from '../../core/jobTags/techStack.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import { readJobFacts } from './job-facts-adapter.js';

const asList = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === 'string' && item.trim()) : []);

export function toJobSummary(job) {
  const descriptionText = getPlainDescription({ ...job, Description: job.Description ?? job.description });
  const title = job.JobTitle ?? job.title ?? 'Job';
  const requirements = job.parsedRequirements ?? {};
  const statedSkills = asList(requirements.required_skills);
  const taggedSkills = asList(job.autoTags?.techStack);
  const inferredSkills = () => (taggedSkills.length > 0
    ? taggedSkills : inferTechStack({ JobTitle: title, DescriptionPlain: descriptionText }));
  return {
    id: String(job._id),
    title,
    isOpen: (job.Status ?? job.status) === 'active', // the same test the job board uses
    company: job.Company ?? job.companyName ?? null,
    location: job.Location ?? job.location ?? null,
    applicationUrl: job.ApplicationURL ?? null,
    descriptionText,
    requiredSkills: statedSkills.length > 0 ? statedSkills : inferredSkills(),
    // False means the skills were found in the text, not marked as required there.
    isSkillListStated: statedSkills.length > 0,
    preferredSkills: asList(requirements.preferred_skills),
    minimumExperienceYears: Number.isFinite(requirements.min_experience_years) ? requirements.min_experience_years : null,
    requiredEducation: typeof requirements.required_education === 'string' ? requirements.required_education : null,
    facts: readJobFacts(job),
  };
}

/** A job a seeker may see, or a 404. */
export async function loadJobSummary(jobId) {
  const job = await findJobById(jobId);
  if (!job || job.status === 'draft') throw new HttpError(404, 'Job not found', 'JOB_NOT_FOUND');
  return toJobSummary(job);
}
