// FILE: src/services/seeker/match/skill-match-helpers.js
// Which of a job's skills a resume shows. Counts only, never a score: "6 of 8 skills"
// can be checked by the student, a percentage cannot.

import { inferTechStack } from '../../../core/jobTags/techStack.js';
import { normalizeSkill, normalizeSkillSet } from '../profile-match-helpers.js';

/** A longer entry is a sentence, such as "Strong experience with React and Redux". */
const MAXIMUM_SKILL_NAME_WORDS = 3;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findNamedSkills = (text) => inferTechStack({ JobTitle: '', DescriptionPlain: text });

/** Everything a student wrote about what they did, as one text. */
export function buildResumeText(profile) {
  return [
    profile.summary,
    ...(profile.skills ?? []).map((skill) => skill.name),
    ...(profile.experience ?? []).flatMap((entry) => [
      entry.title, ...(entry.responsibilities ?? []), ...(entry.technologies ?? []),
    ]),
    ...(profile.projects ?? []).flatMap((project) => [
      project.name, project.description, ...(project.technologies ?? []),
    ]),
    ...(profile.education ?? []).flatMap((entry) => [entry.degree, entry.field]),
    ...(profile.certifications ?? []).map((certification) => certification.name),
  ].filter(Boolean).join('\n');
}

/** Checks one skill name against a resume. */
export function buildSkillChecker(profile, extraSkills = []) {
  const resumeText = buildResumeText(profile);
  const resumeSkills = normalizeSkillSet([
    ...(profile.skills ?? []).map((skill) => skill.name),
    ...(profile.experience ?? []).flatMap((entry) => entry.technologies ?? []),
    ...(profile.projects ?? []).flatMap((project) => project.technologies ?? []),
    ...extraSkills, ...findNamedSkills(resumeText),
  ]);
  const isWrittenInResume = (skillName) => (
    new RegExp(`(^|[^a-z0-9+#])${escapeRegex(skillName.trim())}s?($|[^a-z0-9+#])`, 'i').test(resumeText));

  return function hasSkill(skillName) {
    if (resumeSkills.has(normalizeSkill(skillName)) || isWrittenInResume(skillName)) return true;
    if (skillName.trim().split(/\s+/).length <= MAXIMUM_SKILL_NAME_WORDS) return false;
    const namedSkills = findNamedSkills(skillName);
    return namedSkills.length > 0 && namedSkills.every((name) => resumeSkills.has(normalizeSkill(name)));
  };
}

function splitSkills(skillNames, hasSkill) {
  const seen = new Set();
  const found = [];
  const missing = [];
  for (const skillName of skillNames) {
    const key = normalizeSkill(skillName) || skillName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    (hasSkill(skillName) ? found : missing).push(skillName);
  }
  return { found, missing, foundCount: found.length, totalCount: found.length + missing.length };
}

/** Skills found and missing, for required and nice-to-have skills separately. */
export function compareSkills(job, profile, extraSkills = []) {
  const hasSkill = buildSkillChecker(profile, extraSkills);
  const required = splitSkills(job.requiredSkills, hasSkill);
  return {
    ...required,
    label: required.totalCount > 0 ? `${required.foundCount} of ${required.totalCount} skills` : null,
    source: job.isSkillListStated ? 'job_requirements' : 'job_text',
    niceToHave: splitSkills(job.preferredSkills, hasSkill),
  };
}
