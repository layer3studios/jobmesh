// FILE: src/models/shared/job-model.js
// Pure-JS job factory. Previous version used Mongoose for schema + hooks,
// but `saveJobs` always wrote via the native driver bulkWrite, so hooks
// never actually fired — they were dead code. Removed.
//
// `ensureJobIndexes` is kept; it now creates indexes via the native driver.

import { col } from '../../Db/connection.js';
import { cleanJobDescription } from '../../core/cleanJobDescription/index.js';
import { generateJobTags, getPlainTextForTagging } from '../../core/jobTags/index.js';
import { readJobFacts } from '../../core/jobFacts/index.js';

/** Authoritative shape of a job document. Drives field defaults + casting. */
export const jobSchemaDefinition = {
  JobID: { type: String, required: true },
  sourceSite: { type: String, required: true },
  JobTitle: { type: String, required: true, trim: true },
  ApplicationURL: { type: String, required: true },
  Description: { type: String, default: '' },
  Location: { type: String, default: 'N/A' },
  Company: { type: String, default: 'N/A' },
  Status: { type: String, default: 'active' },
  Department: { type: String, default: 'N/A' },
  ContractType: { type: String, default: 'N/A' },
  ExperienceLevel: { type: String, default: 'N/A' },
  PostedDate: { type: Date, default: null },

  // ATS-provided
  DirectApplyURL: { type: String, default: null },
  Team: { type: String, default: null },
  AllLocations: { type: Array, default: [] },
  Tags: { type: Array, default: [] },
  WorkplaceType: { type: String, default: null },
  IsRemote: { type: Boolean, default: null },

  // Description variants
  DescriptionPlain: { type: String, default: null },
  AdditionalInfo: { type: String, default: null },
  DescriptionCleaned: { type: String, default: null },

  // Salary
  SalaryMin: { type: Number, default: null },
  SalaryMax: { type: Number, default: null },
  SalaryCurrency: { type: String, default: null },
  SalaryInterval: { type: String, default: null },
  SalaryInfo: { type: String, default: null },

  // Misc
  Office: { type: String, default: null },
  ATSPlatform: { type: String, default: null },
  isEntryLevel: { type: Boolean, default: null },
  // What the source says about these, kept so the facts can be read again later.
  sourceSeniority: { type: String, default: null },
  sourceLanguage: { type: String, default: null },
  sourceClosingDate: { type: String, default: null },

  // Auto-generated tags
  autoTags: {
    techStack: { type: Array, default: [] },
    roleCategory: { type: String, default: 'Other' },
    experienceBand: { type: String, default: null },
    isEntryLevel: { type: Boolean, default: false },
    domain: { type: Array, default: [] },
    urgency: { type: String, default: null },
    education: { type: String, default: null },
  },
};

function isNestedDef(field) {
  return field && typeof field === 'object' && !Array.isArray(field) && !field.type;
}

function cast(field, value) {
  if (value === undefined || value === null) return field.default;

  if (isNestedDef(field)) {
    const src = value && typeof value === 'object' ? value : {};
    const out = {};
    for (const key of Object.keys(field)) out[key] = cast(field[key], src[key]);
    return out;
  }

  switch (field.type) {
    case String: {
      const s = String(value);
      return field.trim ? s.trim() : s;
    }
    case Number: {
      const n = Number(value);
      return Number.isNaN(n) ? field.default : n;
    }
    case Boolean:
      if (typeof value === 'string') return value === 'true';
      return Boolean(value);
    case Date: {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? field.default : d;
    }
    case Array:
      return Array.isArray(value) ? value : field.default;
    default:
      return value;
  }
}

function buildPayload(data = {}, siteName) {
  const payload = {
    createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
    updatedAt: data.updatedAt ? new Date(data.updatedAt) : new Date(),
    scrapedAt: data.scrapedAt ? new Date(data.scrapedAt) : new Date(),
  };
  for (const key of Object.keys(jobSchemaDefinition)) {
    payload[key] = cast(jobSchemaDefinition[key], data[key]);
  }
  payload.sourceSite = payload.sourceSite || siteName;
  payload.Company = payload.Company || siteName || jobSchemaDefinition.Company.default;

  // Pre-compute cleaned description + auto tags
  if (payload.Description) {
    const cleaned = cleanJobDescription(payload.Description);
    payload.DescriptionPlain = getPlainTextForTagging({ ...payload, DescriptionCleaned: cleaned });
    const tags = generateJobTags(payload);
    payload.autoTags = tags;
    payload.isEntryLevel = tags.isEntryLevel;
  }
  // Country, city, work mode, who can apply, visa, entry-level, type and pay (core/jobFacts).
  return { ...payload, ...readJobFacts(payload) };
}

/** Create a normalised job object ready for persistence. */
export const createJobModel = (mappedJob, siteName) =>
  buildPayload({ ...mappedJob, sourceSite: siteName, Company: mappedJob.Company || siteName }, siteName);

// Index setup lives next door; re-exported so every existing import path holds.
export {
  safeCreateIndex, ensureJobIndexes,
  JOBS_TEXT_INDEX_NAME, JOB_ID_UNIQUE_INDEX_NAME, JOB_ID_UNIQUE_INDEX_OPTIONS,
} from './job-indexes.js';
