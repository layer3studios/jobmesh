// FILE: src/services/seeker/outreach/cold-email-service.js
// Drafts for the student to send from their own mailbox: a first email about a job or
// to a company, and a follow-up. The recipient is the company's published hiring email
// or an address the student types; nothing is looked up or guessed.

import { toCompanyKey } from '../../../core/company-key-helpers.js';
import { HttpError } from '../../../middleware/error-handler-middleware.js';
import { getProfileForUser } from '../../../models/seeker/seeker-profile-helpers.js';
import { getUserById } from '../../../models/seeker/index.js';
import {
  countRemainingUses, reserveDailyUse, USAGE_NAMES,
} from '../../../models/seeker/daily-usage-model.js';
import { buildJobUrl } from '../../email/templates/job-item-helpers.js';
import { getCompanyProfile } from '../../explore/company-profile-service.js';
import { loadJobSummary } from '../../shared/job-summary-helpers.js';
import { requestAiTask, AI_TASK_KINDS } from '../ai/ai-task-service.js';
import { toJobPromptData, toResumePromptData } from '../ai/ai-text-helpers.js';
import { loadResumeProfile } from '../match/job-match-service.js';
import { compareSkills } from '../match/skill-match-helpers.js';
import { findApplication } from '../tracker/application-tracker-service.js';
import { buildComposeLinks, isPlainEmailAddress, readRecipientEmail } from './compose-link-helpers.js';
import { buildColdEmailTemplate, buildFollowUpTemplate } from './message-template-helpers.js';

export const COLD_EMAIL_DAILY_LIMIT = 10;
const MAXIMUM_COMPANY_NAME_LENGTH = 120;

function readCompanyName(value) {
  const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!name || name.length > MAXIMUM_COMPANY_NAME_LENGTH) {
    throw new HttpError(400, 'Give a jobId or a companyName', 'INVALID_COLD_EMAIL');
  }
  return name;
}

/**
 * An address the company published for applicants, with the page it was read on, or null.
 * One from this very posting comes first, then the one seen last. The company page decides
 * which addresses belong to the company: two companies can share a name.
 */
async function findPublishedContact(companyName, applicationUrl) {
  const companyKey = toCompanyKey(companyName);
  const profile = companyKey ? await getCompanyProfile(companyKey) : null;
  const contacts = (profile?.hiringEmails ?? []).filter(({ email }) => isPlainEmailAddress(email));
  return contacts.find(({ sourceUrl }) => applicationUrl && sourceUrl === applicationUrl) ?? contacts[0] ?? null;
}

async function resolveRecipient(typedEmail, companyName, applicationUrl = null) {
  if (typedEmail) return { to: typedEmail, recipientSource: 'typed', publishedContact: null };
  const contact = companyName ? await findPublishedContact(companyName, applicationUrl) : null;
  if (!contact) return { to: null, recipientSource: null, publishedContact: null };
  const { email, quote, sourceType, sourceUrl, lastSeenAt } = contact;
  return { to: email, recipientSource: 'published', publishedContact: { quote, sourceType, sourceUrl, lastSeenAt } };
}

async function readStudentName(userId, profile) {
  return profile?.fullName ?? (await getUserById(userId))?.name ?? 'A student';
}

const toDraft = (to, message) => ({ ...message, ...buildComposeLinks({ to, ...message }) });

/** Body: { jobId } or { companyName }, and optionally { recipientEmail }. */
export async function createColdEmailDraft(userId, body, dependencies = {}) {
  const { now = new Date() } = dependencies;
  const typedEmail = readRecipientEmail(body?.recipientEmail);
  const [profile, job] = await Promise.all([
    loadResumeProfile(userId), body?.jobId ? loadJobSummary(body.jobId) : null,
  ]);
  const companyName = job?.company ?? readCompanyName(body?.companyName);
  if (!(await reserveDailyUse(userId, USAGE_NAMES.COLD_EMAILS, COLD_EMAIL_DAILY_LIMIT, now))) {
    throw new HttpError(429, `You can write ${COLD_EMAIL_DAILY_LIMIT} emails a day`, 'COLD_EMAIL_LIMIT_REACHED');
  }

  const { to, recipientSource, publishedContact } = await resolveRecipient(typedEmail, companyName, job?.applicationUrl);
  const studentName = await readStudentName(userId, profile);
  const matchedSkills = job ? compareSkills(job, profile).found : [];
  const ai = await requestAiTask({
    userId, kind: AI_TASK_KINDS.COLD_EMAIL, jobId: job?.id ?? null,
    input: {
      job: job ? toJobPromptData(job) : null, resume: toResumePromptData(profile), companyName, studentName,
      jobUrl: job ? buildJobUrl(job.id) : null, recipientEmail: to,
    },
  }, dependencies);
  return {
    to, recipientSource, publishedContact,
    draft: toDraft(to, buildColdEmailTemplate({ profile, studentName, job, companyName, matchedSkills })),
    ai,
    remainingToday: await countRemainingUses(userId, USAGE_NAMES.COLD_EMAILS, COLD_EMAIL_DAILY_LIMIT, now),
  };
}

/** A follow-up on an application. A template, so it needs no AI and has no limit. */
export async function createFollowUpDraft(userId, jobId, body = {}) {
  const typedEmail = readRecipientEmail(body?.recipientEmail);
  const application = await findApplication(userId, jobId);
  const { to, recipientSource, publishedContact } = await resolveRecipient(typedEmail, application.company, application.applicationURL);
  const studentName = await readStudentName(userId, await getProfileForUser(userId));
  return { to, recipientSource, publishedContact, draft: toDraft(to, buildFollowUpTemplate({ studentName, application })) };
}

/** A LinkedIn people search the student opens themselves. LinkedIn is never fetched. */
export function buildRecruiterSearch(companyNameInput) {
  const companyName = readCompanyName(companyNameInput).replace(/"/g, '');
  const url = new URL('https://www.linkedin.com/search/results/people/');
  url.searchParams.set('keywords', `"${companyName}" (recruiter OR "talent acquisition" OR "campus hiring")`);
  return { companyName, url: url.toString() };
}
