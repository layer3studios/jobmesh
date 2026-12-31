// FILE: src/models/dpdp/rights-request-model.js
// rights_requests collection — access/correction/erasure/grievance requests from
// Data Principals (DPDP Rule 14). dueBy encodes the 90-day SLA (R4). Every
// user-scoped read carries the owning userId (§6.5).

import { ObjectId } from 'mongodb';
import { col } from '../../Db/connection.js';
import { RIGHTS_REQUEST_STATUSES, RIGHTS_REQUEST_TYPES } from './dpdp-constants.js';

const rightsCol = () => col('rights_requests');

function toOid(id) {
  if (id instanceof ObjectId) return id;
  if (typeof id === 'string' && ObjectId.isValid(id)) return new ObjectId(id);
  return null;
}

/** Idempotent index setup. Called on boot. */
export async function ensureRightsRequestIndexes() {
  const collection = await rightsCol();
  await collection.createIndex({ userId: 1, submittedAt: -1 }, { name: 'rights_user' });
  await collection.createIndex({ status: 1, dueBy: 1 }, { name: 'rights_ops_queue' });
}

/** Pure insert. Stamps createdAt/updatedAt. Returns the inserted doc. */
export async function insertRightsRequest(doc) {
  const collection = await rightsCol();
  const now = new Date();
  const full = {
    userId: toOid(doc.userId),
    requestType: doc.requestType,
    contactEmail: doc.contactEmail,
    description: doc.description ?? '',
    status: doc.status,
    submittedAt: doc.submittedAt ?? now,
    dueBy: doc.dueBy,
    fulfilledAt: doc.fulfilledAt ?? null,
    fulfilledByAdminId: toOid(doc.fulfilledByAdminId),
    notes: doc.notes ?? '',
    createdAt: now,
    updatedAt: now,
  };
  const result = await collection.insertOne(full);
  return { ...full, _id: result.insertedId };
}

/** All rights requests for a user, newest first. */
export async function listRightsRequestsForUser(userId) {
  const oid = toOid(userId);
  if (!oid) return [];
  const collection = await rightsCol();
  return collection.find({ userId: oid }).sort({ submittedAt: -1 }).toArray();
}

/** Fetch a rights request by id. Returns null when missing/invalid. */
export async function findRightsRequestById(rid) {
  const oid = toOid(rid);
  if (!oid) return null;
  const collection = await rightsCol();
  return collection.findOne({ _id: oid });
}

/**
 * Requests still awaiting fulfilment, oldest-due first — the ops queue this model's
 * rights_ops_queue index exists for. `types` narrows to e.g. erasure only.
 */
export async function listOpenRightsRequests({ types, dueBefore, limit = 200 } = {}) {
  const query = { status: { $in: ['submitted', 'in_progress'] } };
  if (Array.isArray(types) && types.length > 0) query.requestType = { $in: types };
  if (dueBefore instanceof Date) query.dueBy = { $lte: dueBefore };
  const collection = await rightsCol();
  return collection.find(query).sort({ dueBy: 1 }).limit(limit).toArray();
}

/** Move a request to a terminal status. Stamps fulfilledAt when fulfilling. */
export async function markRightsRequestStatus(rid, status, { fulfilledByAdminId, notes } = {}) {
  const oid = toOid(rid);
  if (!oid) return null;
  const set = { status, updatedAt: new Date() };
  if (status === 'fulfilled') set.fulfilledAt = new Date();
  if (fulfilledByAdminId) set.fulfilledByAdminId = toOid(fulfilledByAdminId);
  if (typeof notes === 'string') set.notes = notes;
  const collection = await rightsCol();
  return collection.findOneAndUpdate({ _id: oid }, { $set: set }, { returnDocument: 'after' });
}

/**
 * After an erasure: keep that each request was made and when, drop the address and the
 * person's own words. Requests still open have nothing left to act on, so they close.
 *
 * An OPEN GRIEVANCE is left as it is: it is a complaint we still have to answer, and
 * without the address nobody could. Returns how many were left.
 */
export async function anonymizeRightsRequestsForUser(userId, erasureRequestId, now = new Date()) {
  const collection = await rightsCol();
  const isOpen = { status: { $in: [RIGHTS_REQUEST_STATUSES.SUBMITTED, RIGHTS_REQUEST_STATUSES.IN_PROGRESS] } };
  const openGrievance = { ...isOpen, requestType: RIGHTS_REQUEST_TYPES.GRIEVANCE };
  const userOid = toOid(userId);
  const ofPerson = userOid ? { userId: userOid } : { _id: toOid(erasureRequestId) };
  await collection.updateMany(
    { ...ofPerson, $nor: [openGrievance] },
    { $set: { contactEmail: null, description: '', updatedAt: now } },
  );
  // The request being fulfilled closes last, by its own path, so a crash retries it.
  await collection.updateMany(
    { ...ofPerson, ...isOpen, _id: { $ne: toOid(erasureRequestId) }, requestType: { $ne: RIGHTS_REQUEST_TYPES.GRIEVANCE } },
    { $set: { status: RIGHTS_REQUEST_STATUSES.FULFILLED, fulfilledAt: now, notes: 'Closed by the erasure of the account' } },
  );
  return collection.countDocuments({ ...ofPerson, ...openGrievance });
}

/** Client-safe projection. */
export function toPublicRightsRequest(reqDoc) {
  return {
    id: reqDoc._id.toString(),
    requestType: reqDoc.requestType,
    contactEmail: reqDoc.contactEmail,
    description: reqDoc.description,
    status: reqDoc.status,
    submittedAt: reqDoc.submittedAt,
    dueBy: reqDoc.dueBy,
    fulfilledAt: reqDoc.fulfilledAt ?? null,
    createdAt: reqDoc.createdAt,
  };
}
