// FILE: src/models/explore/funded-startup-model.js
// `funded_startups`: funding rounds, entered by an admin from the company's own
// announcement or a news report, each with the link it was read from.
//
// Only facts are stored (who, how much, when), in our own fields. The paid databases
// below forbid commercial reuse of their data, so they are refused as a source.

import { ObjectId } from 'mongodb';
import { col } from '../../Db/connection.js';
import { toCompanyKey } from '../../core/company-key-helpers.js';
import {
  readFields, readText, readChoice, readHttpsUrl, readDate, readCountryCodes, readAmount,
} from '../../services/shared/input-field-helpers.js';

const COLLECTION = 'funded_startups';
const ROUND_TYPES = Object.freeze(['pre-seed', 'seed', 'series-a', 'series-b', 'series-c', 'series-d-or-later', 'grant', 'debt', 'other']);
const REFUSED_SOURCES = ['crunchbase.com', 'pitchbook.com', 'tracxn.com', 'cbinsights.com', 'dealroom.co'];
const PAGE_SIZE = 20;

function readSourceUrl(input) {
  const link = readHttpsUrl(input);
  const { hostname } = new URL(link);
  if (REFUSED_SOURCES.some((source) => hostname === source || hostname.endsWith(`.${source}`))) {
    throw new Error("This database does not allow commercial use of its data. Link the company's announcement or a news report");
  }
  return link;
}

const FIELDS = {
  companyName: { read: readText(120), isRequired: true },
  website: { read: readHttpsUrl },
  countryCodes: { read: readCountryCodes },
  roundType: { read: readChoice(ROUND_TYPES), isRequired: true },
  amount: { read: readAmount, isRequired: true },
  currency: { read: readChoice(['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD', 'AED', 'CHF']), isRequired: true },
  announcedAt: { read: readDate(), isRequired: true },
  sourceUrl: { read: readSourceUrl, isRequired: true },
  sourceName: { read: readText(80), isRequired: true },
};

/** { value, errors } for an admin's input. With isPartial, only the fields sent are checked. */
export function validateFundedStartup(body, { isPartial = false } = {}) {
  const { value, errors } = readFields(body, FIELDS, { isPartial });
  if (value.countryCodes === null) value.countryCodes = [];
  if (value.announcedAt > new Date()) errors.announcedAt = 'Cannot be in the future';
  if (value.companyName) value.companyKey = toCompanyKey(value.companyName);
  return { value, errors };
}

/** Idempotent index setup. Called from server boot. */
export async function ensureFundedStartupIndexes() {
  const startups = await col(COLLECTION);
  await startups.createIndex({ announcedAt: -1, _id: -1 }, { name: 'funded_startups_newest' });
  // One round is one company, type and day, however many papers report it.
  await startups.createIndex({ companyKey: 1, roundType: 1, announcedAt: 1 }, { unique: true, name: 'funded_startups_round' });
}

const WITHOUT_ADMIN_FIELDS = { projection: { createdBy: 0, updatedBy: 0 } };
const isDuplicate = (error) => error?.code === 11000;

/** { startups, totalStartups, totalPages, currentPage }, newest round first. */
export async function findFundedStartups({ countryCodes = [], page = 1 } = {}) {
  const startups = await col(COLLECTION);
  const query = countryCodes.length > 0 ? { countryCodes: { $in: countryCodes } } : {};
  const [list, totalStartups] = await Promise.all([
    startups.find(query, WITHOUT_ADMIN_FIELDS).sort({ announcedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    startups.countDocuments(query),
  ]);
  return { startups: list, totalStartups, totalPages: Math.ceil(totalStartups / PAGE_SIZE), currentPage: page };
}

export async function findFundingRounds(companyKey) {
  const startups = await col(COLLECTION);
  return startups.find({ companyKey }, WITHOUT_ADMIN_FIELDS).sort({ announcedAt: -1 }).toArray();
}

/** The new entry, or null when this round is already listed. */
export async function insertFundedStartup(value, adminUserId) {
  const startups = await col(COLLECTION);
  const now = new Date();
  const startup = { ...value, createdAt: now, updatedAt: now, createdBy: adminUserId, updatedBy: adminUserId };
  try {
    const { insertedId } = await startups.insertOne(startup);
    return { ...startup, _id: insertedId };
  } catch (error) {
    if (isDuplicate(error)) return null;
    throw error;
  }
}

/** The changed entry, null when there is none, or { isDuplicate: true }. */
export async function updateFundedStartup(id, changes, adminUserId) {
  if (!ObjectId.isValid(id)) return null;
  const startups = await col(COLLECTION);
  try {
    return await startups.findOneAndUpdate(
      { _id: new ObjectId(id) }, { $set: { ...changes, updatedAt: new Date(), updatedBy: adminUserId } }, { returnDocument: 'after' });
  } catch (error) {
    if (isDuplicate(error)) return { isDuplicate: true };
    throw error;
  }
}

/** The removed entry, or null. */
export async function deleteFundedStartup(id) {
  if (!ObjectId.isValid(id)) return null;
  return (await col(COLLECTION)).findOneAndDelete({ _id: new ObjectId(id) });
}
