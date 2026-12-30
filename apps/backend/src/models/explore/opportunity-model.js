// FILE: src/models/explore/opportunity-model.js
// `opportunities`: research programmes, fellowships and government portals, entered by
// an admin from the official page. Nothing is scraped into it.
//
// An entry is shown while its status is 'open' and its deadline has not passed. It is
// never deleted: a programme that comes back next year is edited and opened again.

import { ObjectId } from 'mongodb';
import { col } from '../../Db/connection.js';
import { OPPORTUNITY_TYPES } from '../../core/jobFacts/opportunity-type.js';
import {
  readFields, readText, readChoice, readBoolean, readHttpsUrl, readDate, readCountryCodes,
} from '../../services/shared/input-field-helpers.js';

const COLLECTION = 'opportunities';
export const OPPORTUNITY_KINDS = Object.freeze(['research-programme', 'fellowship', 'internship-programme', 'government-portal']);
export const OPPORTUNITY_STATUSES = Object.freeze(['open', 'expired']);

const FIELDS = {
  title: { read: readText(160), isRequired: true },
  organization: { read: readText(120), isRequired: true },
  kind: { read: readChoice(OPPORTUNITY_KINDS), isRequired: true },
  opportunityType: { read: readChoice(Object.values(OPPORTUNITY_TYPES)) }, // none when it is not one of these
  officialUrl: { read: readHttpsUrl, isRequired: true },
  summary: { read: readText(600), isRequired: true },
  eligibility: { read: readText(800), isRequired: true },
  countryCodes: { read: readCountryCodes }, // where it takes place; empty when remote
  isRemote: { read: readBoolean },
  applyScope: { read: readChoice(['countries', 'worldwide', 'unknown']) },
  applyCountryCodes: { read: readCountryCodes },
  opensAt: { read: readDate() },
  deadlineAt: { read: readDate({ isEndOfDay: true }) },
  deadlineNote: { read: readText(200) }, // "Open all year", "Two rounds a year"
  lastCheckedAt: { read: readDate() },
};

const EMPTY_VALUES = {
  countryCodes: () => [], applyCountryCodes: () => [], isRemote: () => false,
  applyScope: () => 'unknown', lastCheckedAt: () => new Date(),
};

/** { value, errors } for an admin's input. With isPartial, only the fields sent are checked. */
export function validateOpportunity(body, { isPartial = false } = {}) {
  const { value, errors } = readFields(body, FIELDS, { isPartial });
  if (value.applyScope === 'countries' && !value.applyCountryCodes?.length && !errors.applyCountryCodes) {
    errors.applyCountryCodes = 'Name at least one country';
  }
  // Null here means left out on creation, or cleared by an edit.
  for (const [name, getEmptyValue] of Object.entries(EMPTY_VALUES)) {
    if (value[name] === null) value[name] = getEmptyValue();
  }
  return { value, errors };
}

/** Idempotent index setup. Called from server boot. */
export async function ensureOpportunityIndexes() {
  const opportunities = await col(COLLECTION);
  await opportunities.createIndex({ officialUrl: 1 }, { unique: true, name: 'opportunities_official_url' });
  await opportunities.createIndex({ status: 1, deadlineAt: 1, _id: 1 }, { name: 'opportunities_status_deadline' });
}

const toObjectId = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const isDuplicate = (error) => error?.code === 11000;

/** The entries a visitor sees: soonest deadline first, then those without one. */
export async function findOpenOpportunities({ opportunityTypes = [], kinds = [], countryCodes = [], applyCountryCode = null } = {}, now = new Date()) {
  const opportunities = await col(COLLECTION);
  const query = {
    status: 'open',
    $and: [{ $or: [{ deadlineAt: null }, { deadlineAt: { $gte: now } }] }],
    ...(opportunityTypes.length > 0 && { opportunityType: { $in: opportunityTypes } }),
    ...(kinds.length > 0 && { kind: { $in: kinds } }),
    ...(countryCodes.length > 0 && { countryCodes: { $in: countryCodes } }),
  };
  if (applyCountryCode) query.$and.push({ $or: [{ applyScope: 'worldwide' }, { applyCountryCodes: applyCountryCode }] });
  return opportunities.aggregate([
    { $match: query },
    { $addFields: { hasNoDeadline: { $eq: ['$deadlineAt', null] } } },
    { $sort: { hasNoDeadline: 1, deadlineAt: 1, _id: 1 } },
    { $project: { hasNoDeadline: 0, createdBy: 0, updatedBy: 0 } },
  ]).toArray();
}

/** Every entry for the admin list, the longest unchecked first. */
export async function findAllOpportunities({ status = null } = {}) {
  const opportunities = await col(COLLECTION);
  return opportunities.find(status ? { status } : {}).sort({ lastCheckedAt: 1, _id: 1 }).toArray();
}

/** The new entry, or null when this official link is already listed. */
export async function insertOpportunity(value, adminUserId) {
  const opportunities = await col(COLLECTION);
  const now = new Date();
  const opportunity = { ...value, status: 'open', createdAt: now, updatedAt: now, createdBy: adminUserId, updatedBy: adminUserId };
  try {
    const { insertedId } = await opportunities.insertOne(opportunity);
    return { ...opportunity, _id: insertedId };
  } catch (error) {
    if (isDuplicate(error)) return null;
    throw error;
  }
}

/** The changed entry, null when there is none, or { isDuplicate: true }. */
export async function updateOpportunity(id, changes, adminUserId) {
  const _id = toObjectId(id);
  if (!_id) return null;
  const opportunities = await col(COLLECTION);
  try {
    return await opportunities.findOneAndUpdate(
      { _id }, { $set: { ...changes, updatedAt: new Date(), updatedBy: adminUserId } }, { returnDocument: 'after' });
  } catch (error) {
    if (isDuplicate(error)) return { isDuplicate: true };
    throw error;
  }
}
