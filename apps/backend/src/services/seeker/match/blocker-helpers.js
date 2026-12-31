// FILE: src/services/seeker/match/blocker-helpers.js
// The things that rule an application out whatever the skills: country, visa,
// experience and degree. Each check answers one of:
//
//   blocked   the job and the student's facts clearly disagree
//   check     the job says something the student must judge, or a fact is missing
//   ok        they agree
//   unknown   the job does not say
//
// NOTHING IS GUESSED. "Not stated" is never turned into a yes or a no.

import { extractExperienceMentions } from '../../../core/jobTags/experience.js';
import { getCountryName } from '../../shared/country-code-helpers.js';
import { ANYWHERE } from '../../shared/job-facts-adapter.js';

const CHECK_TYPES = Object.freeze({ COUNTRY: 'country', VISA: 'visa', EXPERIENCE: 'experience', DEGREE: 'degree' });
export const CHECK_STATUSES = Object.freeze({ BLOCKED: 'blocked', CHECK: 'check', OK: 'ok', UNKNOWN: 'unknown' });

/** Above this, "20 years" is the company's age, not a requirement. */
const HIGHEST_PLAUSIBLE_YEARS = 15;
/** From here on, a job that is "not entry level" may well suit the student. */
const ENTRY_LEVEL_YEARS = 2;
const DEGREE_LEVELS = [
  { level: 3, name: 'doctorate', pattern: /\b(?:ph\.?\s?d|doctorate|doctoral)\b/i },
  { level: 2, name: "master's degree", pattern: /\b(?:master'?s?|m\.?\s?tech|m\.?\s?sc|m\.?\s?e\.|mba|mca|m\.?\s?com|post[\s-]?graduate)\b/i },
  { level: 1, name: "bachelor's degree", pattern: /\b(?:bachelor'?s?|b\.?\s?tech|b\.?\s?sc|b\.?\s?e\b|bba|bca|b\.?\s?com|b\.?\s?a\b)\b/i },
];
/** Words that name no level: "a degree in design" asks for a first degree. */
const ANY_DEGREE = /\b(?:undergraduate|graduate|graduation|degree)\b/i;

const { BLOCKED, CHECK, OK, UNKNOWN } = CHECK_STATUSES;
const toCheck = (type, status, message, quote = null) => ({ type, status, message, quote });
const listCountries = (codes) => codes.map(getCountryName).join(', ');

function checkCountry(job, applicant) {
  const { countryCodes, isRemote, whoCanApply, whoCanApplyQuote } = job.facts;
  if (whoCanApply === ANYWHERE) {
    return toCheck(CHECK_TYPES.COUNTRY, OK, 'People in any country can apply.', whoCanApplyQuote);
  }
  const allowed = whoCanApply ?? [];
  const jobCountries = allowed.length > 0 ? allowed : countryCodes;
  if (jobCountries.length === 0) {
    return toCheck(CHECK_TYPES.COUNTRY, UNKNOWN, 'The job does not name a country.');
  }
  const names = listCountries(jobCountries);
  if (applicant.workCountryCodes.length === 0) {
    return toCheck(CHECK_TYPES.COUNTRY, CHECK, `The job is in ${names}. Add the countries you can work in to check this.`);
  }
  if (jobCountries.some((code) => applicant.workCountryCodes.includes(code))) {
    return toCheck(CHECK_TYPES.COUNTRY, OK, `You can work in ${listCountries(jobCountries.filter((code) => applicant.workCountryCodes.includes(code)))}.`);
  }
  if (allowed.length > 0) return toCheck(CHECK_TYPES.COUNTRY, BLOCKED, `Only people in ${names} can apply.`, whoCanApplyQuote);
  return toCheck(CHECK_TYPES.COUNTRY, CHECK, isRemote
    ? `This remote job is tied to ${names}. Check that they accept people elsewhere.`
    : `The job is in ${names}, and you can work in ${listCountries(applicant.workCountryCodes)}.`);
}

/**
 * A visa only matters when the student cannot already work in the job's country. "Anyone
 * may apply" does not settle it: only a remote job can be done without moving.
 */
function checkVisa(job, applicant, countryCheck) {
  const { countryCodes, isRemote, offersVisa, visaQuote } = job.facts;
  const canWorkThere = countryCodes.some((code) => applicant.workCountryCodes.includes(code));
  if (canWorkThere || (countryCheck.status === OK && isRemote === true)) {
    return toCheck(CHECK_TYPES.VISA, OK, 'You do not need a visa for this job.');
  }
  if (countryCheck.status === BLOCKED || countryCodes.length === 0 || applicant.workCountryCodes.length === 0) {
    return toCheck(CHECK_TYPES.VISA, UNKNOWN, 'Not checked.');
  }
  if (offersVisa === true) return toCheck(CHECK_TYPES.VISA, OK, 'The job says it sponsors a visa.', visaQuote);
  if (offersVisa === false) {
    return toCheck(CHECK_TYPES.VISA, BLOCKED, `The job says it does not sponsor a visa for ${listCountries(countryCodes)}.`, visaQuote);
  }
  return toCheck(CHECK_TYPES.VISA, CHECK, 'You may need a visa, and the job does not say if it sponsors one.');
}

/** The years the job asks for, with the words it used. */
function readRequiredYears(job) {
  if (job.minimumExperienceYears !== null) return { years: job.minimumExperienceYears, quote: null };
  const allMentions = extractExperienceMentions(job.descriptionText);
  // "0-1 years" is also found as a single "1 years"; the range is the real one.
  const ranges = allMentions.filter((mention) => mention.kind === 'range');
  const isInsideRange = ({ kind, index }) => kind === 'single'
    && ranges.some((range) => index >= range.index && index < range.index + range.raw.length);
  const mentions = allMentions.filter((mention) => !isInsideRange(mention))
    .filter(({ min, index, raw }) => min <= HIGHEST_PLAUSIBLE_YEARS
      && /experience/i.test(job.descriptionText.slice(Math.max(0, index - 60), index + raw.length + 60)));
  const highest = mentions.sort((left, right) => right.min - left.min)[0];
  return highest ? { years: highest.min, quote: highest.raw.trim() } : { years: null, quote: null };
}

/** For a job that asks for no number of years: what it says about the level. */
function checkEntryLevel(job, applicant) {
  const { isEntryLevel, entryLevelQuote } = job.facts;
  if (isEntryLevel === true) return toCheck(CHECK_TYPES.EXPERIENCE, OK, 'The job is meant for people starting out.', entryLevelQuote);
  const isStartingOut = applicant.experienceYears === null || applicant.experienceYears < ENTRY_LEVEL_YEARS;
  if (isEntryLevel === false && isStartingOut) {
    return toCheck(CHECK_TYPES.EXPERIENCE, CHECK, 'The job is not meant for people starting out.', entryLevelQuote);
  }
  return toCheck(CHECK_TYPES.EXPERIENCE, UNKNOWN, 'The job does not say how much experience it wants.');
}

function checkExperience(job, applicant) {
  const { years: requiredYears, quote } = readRequiredYears(job);
  if (requiredYears === null) return checkEntryLevel(job, applicant);
  if (requiredYears === 0) return toCheck(CHECK_TYPES.EXPERIENCE, OK, 'The job is open to people without experience.', quote);
  const asked = `The job asks for ${requiredYears}+ ${requiredYears === 1 ? 'year' : 'years'} of experience`;
  if (applicant.experienceYears === null) return toCheck(CHECK_TYPES.EXPERIENCE, CHECK, `${asked}.`, quote);
  const missingYears = requiredYears - applicant.experienceYears;
  if (missingYears <= 0) return toCheck(CHECK_TYPES.EXPERIENCE, OK, `${asked}, and your resume shows ${applicant.experienceYears}.`, quote);
  // One year short is worth trying, above all with internships and projects.
  return toCheck(CHECK_TYPES.EXPERIENCE, missingYears > 1 ? BLOCKED : CHECK,
    `${asked}. Your resume shows ${applicant.experienceYears}.`, quote);
}

const findAnyDegree = (text) => (ANY_DEGREE.test(text) ? DEGREE_LEVELS.at(-1) : null);
const findDegreeLevel = (text) => DEGREE_LEVELS.find(({ pattern }) => pattern.test(text)) ?? findAnyDegree(text);
/** The LOWEST degree named is the requirement: "Bachelor's or Master's" asks for the first. */
const findRequiredDegree = (text) => DEGREE_LEVELS.toReversed().find(({ pattern }) => pattern.test(text)) ?? findAnyDegree(text);

function checkDegree(job, applicant) {
  const required = job.requiredEducation ? findRequiredDegree(job.requiredEducation) : null;
  if (!required) return toCheck(CHECK_TYPES.DEGREE, UNKNOWN, 'The job does not ask for a specific degree.', job.requiredEducation);
  const asked = `The job asks for: ${job.requiredEducation}`;
  if (applicant.degreeLevel === null) return toCheck(CHECK_TYPES.DEGREE, CHECK, `${asked}.`, job.requiredEducation);
  if (applicant.degreeLevel >= required.level) {
    return toCheck(CHECK_TYPES.DEGREE, OK, `Your resume shows a ${required.name} or higher.`, job.requiredEducation);
  }
  const isFlexible = /equivalent|prefer|or (?:relevant|similar) experience/i.test(job.requiredEducation);
  return toCheck(CHECK_TYPES.DEGREE, isFlexible ? CHECK : BLOCKED, `${asked}.`, job.requiredEducation);
}

/** Facts about the student that the checks need, read from the resume and settings. */
export function readApplicantFacts(profile, workCountryCodes) {
  const levels = (profile.education ?? [])
    .map((entry) => findDegreeLevel(`${entry.degree ?? ''}`)?.level).filter(Boolean);
  const hasNoJobs = (profile.experience ?? []).length === 0;
  return {
    workCountryCodes,
    experienceYears: Number.isFinite(profile.totalExperienceYears) ? profile.totalExperienceYears : (hasNoJobs ? 0 : null),
    degreeLevel: levels.length > 0 ? Math.max(...levels) : null,
  };
}

/** All four checks, worst first. */
export function runBlockerChecks(job, applicant) {
  const country = checkCountry(job, applicant);
  const checks = [country, checkVisa(job, applicant, country), checkExperience(job, applicant), checkDegree(job, applicant)];
  const order = [BLOCKED, CHECK, UNKNOWN, OK];
  return checks.sort((left, right) => order.indexOf(left.status) - order.indexOf(right.status));
}
