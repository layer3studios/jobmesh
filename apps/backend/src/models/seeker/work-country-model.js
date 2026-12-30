// FILE: src/models/seeker/work-country-model.js
// The countries a seeker may work in without a visa, on the user document.

import { toOid, usersCol } from './seeker-user-shared-helpers.js';

/** The saved codes, or null when the user never set any. */
export async function getWorkCountryCodes(userId) {
  const user = await (await usersCol()).findOne({ _id: toOid(userId) }, { projection: { workCountryCodes: 1 } });
  return Array.isArray(user?.workCountryCodes) ? user.workCountryCodes : null;
}

export async function setWorkCountryCodes(userId, workCountryCodes) {
  const { matchedCount } = await (await usersCol()).updateOne({ _id: toOid(userId) }, { $set: { workCountryCodes } });
  return matchedCount > 0;
}
