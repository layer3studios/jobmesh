// FILE: src/services/seeker/outreach/message-template-helpers.js
// Short messages written from the student's own facts, without AI. Every line is left
// out when its fact is missing, so nothing is ever filled in with a guess.

import { buildJobUrl } from '../../email/templates/job-item-helpers.js';

const MAXIMUM_SKILLS = 3;

const joinLines = (paragraphs) => paragraphs.filter(Boolean).join('\n\n');
const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

function describeStudent(profile) {
  const job = (profile.experience ?? []).find((entry) => entry.title && entry.company);
  if (job) return `${job.isCurrent ? 'I work as' : 'I worked as'} ${job.title} at ${job.company}.`;
  const education = (profile.education ?? []).find((entry) => entry.institution);
  if (!education) return null;
  const studied = [education.degree, education.field].filter(Boolean).join(' in ');
  return studied ? `I studied ${studied} at ${education.institution}.` : `I studied at ${education.institution}.`;
}

function describeProject(profile) {
  const project = (profile.projects ?? []).find((entry) => entry.name);
  if (!project) return null;
  const tools = (project.technologies ?? []).slice(0, MAXIMUM_SKILLS);
  return `One project I built is ${project.name}${tools.length > 0 ? `, using ${joinNames(tools)}` : ''}.`;
}

/** { subject, body } for a first email about a job, or to a company without one. */
export function buildColdEmailTemplate({ profile, studentName, job, companyName, matchedSkills = [] }) {
  const skills = matchedSkills.slice(0, MAXIMUM_SKILLS);
  return {
    subject: job ? `${job.title} role: ${studentName}` : `Entry-level roles at ${companyName}: ${studentName}`,
    body: joinLines([
      'Hello,',
      job
        ? `I am ${studentName}, and I would like to apply for the ${job.title} role at ${companyName}.`
        : `I am ${studentName}, and I am looking for an entry-level role at ${companyName}.`,
      [describeStudent(profile), describeProject(profile)].filter(Boolean).join(' '),
      skills.length > 0 ? `The role asks for ${joinNames(skills)}, which I have used.` : null,
      job ? `Job link: ${buildJobUrl(job.id)}` : null,
      job ? 'My resume is attached. Is this role still open?' : 'My resume is attached. Is there a role I could apply for?',
      `Thank you,\n${studentName}`,
    ]),
  };
}

const formatDate = (date) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);

/** { subject, body } for a follow-up on an application. */
export function buildFollowUpTemplate({ studentName, application }) {
  const title = application.jobTitle ?? 'open';
  const appliedAt = application.appliedAt && new Date(application.appliedAt).getTime() > 0
    ? ` on ${formatDate(new Date(application.appliedAt))}` : '';
  return {
    subject: `Following up: ${application.jobTitle ?? 'my application'}, ${studentName}`,
    body: joinLines([
      'Hello,',
      `I applied for the ${title} role${application.company ? ` at ${application.company}` : ''}${appliedAt}, and I am still very interested.`,
      'Could you tell me where my application stands, or if you need anything else from me?',
      `Thank you,\n${studentName}`,
    ]),
  };
}
