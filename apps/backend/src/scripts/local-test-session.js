// FILE: src/scripts/local-test-session.js
// Signs you in on your own computer without Google. Makes one test student, one new
// student without a resume, one company and one admin, and prints a line to paste in the
// browser console for each.
//
//   node src/scripts/local-test-session.js
//   node src/scripts/local-test-session.js --with-employer-side     also shows the hidden employer side
//
// Refuses to run unless the database is on this computer and its name ends in "_test".

import jwt from 'jsonwebtoken';
import { EMPLOYER_JWT_SECRET, JWT_SECRET, MONGO_URI } from '../env.js';
import { col, closeDb } from '../Db/connection.js';
import { setFeatureFlag } from '../models/admin/feature-flags-model.js';
import { upsertAdminByEmail } from '../models/admin/index.js';
import { findOrCreateEmployerGoogleUser } from '../models/employer/index.js';
import { findOrCreateGoogleUser } from '../models/seeker/index.js';
import { onboardEmployerCompany } from '../services/employer/onboarding-service.js';

const TEST_PROFILE = Object.freeze({
  fullName: 'Test Student', totalExperienceYears: 0, currentLocation: { city: 'Pune', state: 'MH', country: 'India' },
  skills: [{ name: 'React' }, { name: 'JavaScript' }, { name: 'Python' }],
  experience: [{ title: 'Web Intern', company: 'Zeta', responsibilities: ['Responsible for the billing page in React'], technologies: ['React'] }],
  projects: [{ name: 'Campus Shop', description: 'An online shop for students', technologies: ['React', 'Node.js'] }],
  education: [{ degree: 'B.Tech', field: 'CSE', institution: 'Test College' }],
});

function assertLocalTestDatabase(uri) {
  const { hostname, pathname } = new URL(uri);
  if (!['127.0.0.1', 'localhost'].includes(hostname) || !pathname.endsWith('_test')) {
    throw new Error('MONGO_URI must be a database on this computer whose name ends in "_test"');
  }
}

const printCookie = (label, name, payload, secret) => {
  const token = jwt.sign(payload, secret, { expiresIn: '7d' });
  console.log(`\n${label}\ndocument.cookie = "${name}=${token}; path=/"`);
};

async function main() {
  assertLocalTestDatabase(MONGO_URI);
  const seeker = await findOrCreateGoogleUser({ googleId: 'local-student', email: 'student@example.com', name: 'Test Student', picture: null });
  await (await col('users')).updateOne({ _id: seeker._id, parsedProfile: null }, { $set: { parsedProfile: TEST_PROFILE } });
  const newcomer = await findOrCreateGoogleUser({ googleId: 'local-newcomer', email: 'newcomer@example.com', name: 'New Student', picture: null });
  const employer = await findOrCreateEmployerGoogleUser({ googleId: 'local-founder', email: 'founder@example.com', name: 'Test Founder', picture: null });
  if (!employer.companyId) await onboardEmployerCompany({ employerUserId: employer._id.toString(), name: 'Test Company' });
  const admin = await upsertAdminByEmail({ email: 'admin@example.com', role: 'super_admin', notes: 'Local test', invitedByAdminUserId: null });
  // Hidden until launch, so it is switched on only when asked for, and off again otherwise.
  const hasEmployerSide = process.argv.includes('--with-employer-side');
  await setFeatureFlag('employerSideEnabled', hasEmployerSide, admin._id);

  console.log('Open http://localhost:3001, press F12, choose "Console", paste a line, then reload the page.');
  printCookie('Student', 'tj_token', { userId: seeker._id.toString(), email: seeker.email }, JWT_SECRET);
  printCookie('New student, no resume yet', 'tj_token', { userId: newcomer._id.toString(), email: newcomer.email }, JWT_SECRET);
  if (hasEmployerSide) printCookie('Employer (then open /employer)', 'jm_employer_token', { employerUserId: employer._id.toString(), email: employer.email }, EMPLOYER_JWT_SECRET);
  printCookie('Admin (then open /admin)', 'jm_admin_token', { adminUserId: admin._id.toString() }, JWT_SECRET);
}

main()
  .catch((error) => { console.error(`[local-test-session] ${error.message}`); process.exitCode = 1; })
  .finally(closeDb);
