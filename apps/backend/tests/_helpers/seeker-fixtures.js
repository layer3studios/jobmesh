// FILE: tests/_helpers/seeker-fixtures.js
// Seekers, jobs and a fake email sender for the seeker feature tests. Import
// test-db.js before this file.

import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';

import { dropCollections } from './test-db.js';
import { readJobFacts } from '../../src/core/jobFacts/index.js';
import { col } from '../../src/Db/connection.js';
import { JWT_SECRET } from '../../src/env.js';
import { errorHandler } from '../../src/middleware/error-handler-middleware.js';
import { requireSeeker } from '../../src/middleware/require-seeker-middleware.js';

/** Collections the seeker features write to. */
export const SEEKER_COLLECTIONS = [
  'users', 'jobs', 'job_alerts', 'user_emails', 'user_email_items', 'user_email_quota', 'email_suppressions',
];

export const dropSeekerCollections = (...others) => dropCollections(...SEEKER_COLLECTIONS, ...others);

let userNumber = 0;

export async function insertSeeker(fields = {}) {
  userNumber += 1;
  const user = {
    _id: new ObjectId(), name: 'Asha Rao', email: `seeker${userNumber}@example.com`, slug: `seeker-${userNumber}`,
    appliedJobs: [], comeBackTo: [], dismissedJobs: [], ...fields,
  };
  await (await col('users')).insertOne(user);
  return user;
}

/** A job as the scraper stores it: with the facts read from its own text. */
export async function insertJob(fields = {}) {
  const job = {
    _id: new ObjectId(), JobTitle: 'React Developer', Company: 'Acme', Location: 'Pune, India', Status: 'active',
    autoTags: { techStack: ['React'] }, createdAt: new Date(), ...fields,
  };
  const stored = { ...job, ...readJobFacts(job), ...fields };
  await (await col('jobs')).insertOne(stored);
  return stored;
}

export const cookieFor = (user) => `tj_token=${jwt.sign({ userId: user._id.toString(), email: user.email }, JWT_SECRET)}`;

/** An app with one seeker router behind the real login check. */
export function buildSeekerApp(path, router) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(path, requireSeeker, router);
  app.use(errorHandler);
  return app;
}

/** Records every message. `respond` may return a different outcome per message. */
export function createFakeSender(respond = () => ({ sent: true, code: null, emailId: 'fake' })) {
  const messages = [];
  const sendEmail = async (message) => { messages.push(message); return respond(message, messages.length); };
  return { messages, sendEmail };
}
