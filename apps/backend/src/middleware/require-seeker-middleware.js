// FILE: src/middleware/require-seeker-middleware.js
// Verifies the seeker auth cookie (tj_token) and attaches req.user. Admin identity
// is a separate audience now — see require-admin-middleware.js (jm_admin_token).
// This file no longer knows anything about admins.
//
// A VALID COOKIE IS NOT ENOUGH: the account must still exist. The cookie is a signed
// token that lives for days, so this lookup is what signs an erased account out
// everywhere. It is one read by _id, on purpose not cached: an erasure run from the
// command line could not clear this process's cache.

import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../env.js';
import { toOid, usersCol } from '../models/seeker/seeker-user-shared-helpers.js';
import { HttpError } from './error-handler-middleware.js';

/** { userId, email } for a valid cookie of an account that exists, else null. */
async function readSignedInUser(req) {
  const token = req.cookies?.tj_token;
  if (!token) return null;
  let decoded;
  try { decoded = jwt.verify(token, JWT_SECRET); } catch { return null; }
  const userOid = toOid(decoded?.userId);
  if (!userOid) return null;
  const user = await (await usersCol()).findOne({ _id: userOid }, { projection: { _id: 1 } });
  return user ? { userId: decoded.userId, email: decoded.email } : null;
}

export async function requireSeeker(req, _res, next) {
  try {
    const user = await readSignedInUser(req);
    if (!user) return next(new HttpError(401, 'Unauthorized'));
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

// Optional auth: attaches req.user if a valid cookie is present, never rejects.
export async function optionalAuth(req, _res, next) {
  try {
    const user = await readSignedInUser(req);
    if (user) req.user = user;
  } catch (error) {
    console.warn('[auth] session check failed, continuing signed out:', error.message);
  }
  next();
}

export default requireSeeker;
