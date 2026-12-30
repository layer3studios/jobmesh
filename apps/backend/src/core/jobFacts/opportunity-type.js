// FILE: src/core/jobFacts/opportunity-type.js
// job, internship, apprenticeship or research, from the title and the contract type.
// A research internship is an internship: that is what a student looks for.

export const OPPORTUNITY_TYPES = Object.freeze({
  JOB: 'job', INTERNSHIP: 'internship', APPRENTICESHIP: 'apprenticeship', RESEARCH: 'research',
});

const APPRENTICESHIP = /\bapprentice(?:s|ship|ships)?\b/i;
const INTERNSHIP = /\b(?:interns?|internships?|co-?op|working student|werkstudent|summer (?:analyst|associate)|industrial placement|placement (?:student|year))\b/i;
const RESEARCH = /\b(?:research (?:fellow(?:ship)?|assistant|associate|scholar|student)|post-?doc(?:toral)?|ph\.?d\.? (?:position|student|fellow|candidate|researcher)|doctoral (?:researcher|student)|(?:predoctoral|visiting) (?:researcher|fellow|scholar)|(?:ai|science|academic) resident|residency program(?:me)?)\b/i;

export function readOpportunityType(job) {
  const title = String(job.JobTitle ?? '');
  const contractType = String(job.ContractType ?? '');
  if (APPRENTICESHIP.test(title) || APPRENTICESHIP.test(contractType)) return OPPORTUNITY_TYPES.APPRENTICESHIP;
  if (INTERNSHIP.test(title) || INTERNSHIP.test(contractType)) return OPPORTUNITY_TYPES.INTERNSHIP;
  if (RESEARCH.test(title)) return OPPORTUNITY_TYPES.RESEARCH;
  return OPPORTUNITY_TYPES.JOB;
}
