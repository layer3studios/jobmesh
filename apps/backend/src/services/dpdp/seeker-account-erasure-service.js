// FILE: src/services/dpdp/seeker-account-erasure-service.js
// Removes one seeker account for good: the user record, its files, everything kept
// under its id, and its address in the email log.
//
// THE USER RECORD IS THE SESSION. Every signed-in request checks that it still exists
// (require-seeker-middleware), so deleting it signs out every device at once. It goes
// before the collections, so a device still signed in cannot write new rows after them.
//
// WHAT STAYS, WITHOUT THE PERSON:
//   consents, rights_requests   that they happened and when; no address, IP or text
//   audit_log                   untouched: append-only evidence, kept for two years
//   email_suppressions          a hash, so an address that bounced is not emailed again

import fs from 'node:fs';
import { col } from '../../Db/connection.js';
import { anonymizeConsentsForUser } from '../../models/dpdp/consent-model.js';
import { usersCol, toOid } from '../../models/seeker/seeker-user-shared-helpers.js';
import { deleteAvatarFile, readAvatarFile } from '../employer/avatar-storage-service.js';
import { deleteTmpFile } from '../seeker/resume-tmp-storage.js';
import { deleteSeekerResume, resolveSeekerResumePath } from '../seeker/seeker-resume-storage.js';
import { eraseSeekerData } from './seeker-data-service.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The account's current address, or null once the account is gone. */
export async function findSeekerAccountEmail(userId) {
  const user = await (await usersCol()).findOne({ _id: toOid(userId) }, { projection: { email: 1 } });
  return user?.email ?? null;
}

/** Throws when a file is still there: the record is the only pointer to it. */
async function deleteAccountFiles(user) {
  const avatarPath = user.seekerAvatar?.storagePath;
  const resumePath = user.seekerResumeFile?.storagePath;
  if (avatarPath) deleteAvatarFile(avatarPath);
  if (resumePath) deleteSeekerResume(resumePath);
  const absoluteResumePath = resolveSeekerResumePath(resumePath);
  if ((avatarPath && readAvatarFile(avatarPath)) || (absoluteResumePath && fs.existsSync(absoluteResumePath))) {
    throw new Error('a file of the account could not be deleted');
  }
  const waitingUploads = await (await col('resume_parse_jobs'))
    .find({ userId: user._id, tmpPath: { $ne: null } }, { projection: { tmpPath: 1 } }).toArray();
  waitingUploads.forEach(({ tmpPath }) => deleteTmpFile(tmpPath));
}

/** The email log keeps its counts; the address and the subject go. */
async function eraseEmailTraces(emailAddresses) {
  for (const emailAddress of emailAddresses) {
    const isRecipient = { $regex: `(^|[\\s,<])${escapeRegex(emailAddress)}($|[\\s,>])`, $options: 'i' };
    await (await col('email_events')).updateMany({ to: isRecipient }, { $set: { to: null, subject: null } });
    await (await col('data_export_requests')).deleteMany({ email: emailAddress.toLowerCase() });
  }
}

/** Safe to repeat: a second run finds nothing. */
export async function eraseSeekerAccount(userId, emailAddresses) {
  const users = await usersCol();
  const user = await users.findOne({ _id: toOid(userId) }, { projection: { seekerAvatar: 1, seekerResumeFile: 1 } });
  if (user) {
    await deleteAccountFiles(user);
    await users.deleteOne({ _id: user._id });
  }
  const seekerRecordsDeleted = await eraseSeekerData(userId);
  await anonymizeConsentsForUser(userId);
  await eraseEmailTraces(emailAddresses);
  return { accountDeleted: Boolean(user), seekerRecordsDeleted };
}
