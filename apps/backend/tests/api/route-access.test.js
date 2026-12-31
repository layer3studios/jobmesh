// Who may open what, over EVERY route the server mounts. A route added later is covered
// the day it is added: the list is read from register-routes.js itself.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';

import { closeTestDb } from '../_helpers/test-db.js';
import { listMountedRoutes } from '../_helpers/route-list.js';
import { cookieFor, dropSeekerCollections, insertSeeker } from '../_helpers/seeker-fixtures.js';
import { EMPLOYER_JWT_SECRET, JWT_SECRET } from '../../src/env.js';
import { findOrCreateEmployerGoogleUser } from '../../src/models/employer/index.js';
import { registerRoutes } from '../../src/register-routes.js';

const ID = '000000000000000000000001';

const app = express();
registerRoutes(app);
const routes = listMountedRoutes(ID);
const protectedRoutes = (area) => routes.filter((route) => route.includes(` /api/${area}/`));
const send = (route, cookies = []) => {
  const [method, path] = route.split(' ');
  return request(app)[method](path).set('Cookie', cookies).send(method === 'get' ? undefined : {});
};
/** Routes that answered anything but one of `allowed`. */
async function findOpenRoutes(list, cookies, allowed) {
  const open = [];
  for (const route of list) {
    const { status } = await send(route, cookies);
    if (!allowed.includes(status)) open.push(`${route} -> ${status}`);
  }
  return open;
}

let seekerCookie;
let employerCookie;
before(async () => {
  await dropSeekerCollections('employer_users', 'admin_users');
  seekerCookie = cookieFor(await insertSeeker());
  const employer = await findOrCreateEmployerGoogleUser({ googleId: 'e1', email: 'e1@acme.com', name: 'E', picture: null });
  employerCookie = `jm_employer_token=${jwt.sign({ employerUserId: String(employer._id), email: employer.email }, EMPLOYER_JWT_SECRET)}`;
});
after(async () => { await dropSeekerCollections('employer_users', 'admin_users'); await closeTestDb(); });

test('every admin route refuses visitors, seekers, employers and removed admins', async () => {
  const adminRoutes = protectedRoutes('admin');
  assert.ok(adminRoutes.length > 60, `only ${adminRoutes.length} admin routes were found`);
  assert.ok(adminRoutes.includes(`post /api/admin/dpdp/rights-requests/${ID}/fulfil`));
  assert.deepEqual(await findOpenRoutes(adminRoutes, [], [401]), []);
  assert.deepEqual(await findOpenRoutes(adminRoutes, [seekerCookie, employerCookie], [401]), []);
  // A seeker's own token under the admin cookie's name, and a token of an admin who was removed.
  const stolen = seekerCookie.replace('tj_token', 'jm_admin_token');
  assert.deepEqual(await findOpenRoutes(adminRoutes, [stolen], [401]), []);
  const removed = `jm_admin_token=${jwt.sign({ adminUserId: ID }, JWT_SECRET)}`;
  assert.deepEqual(await findOpenRoutes(adminRoutes, [removed], [403]), []);
});

test('every private seeker and employer route needs its own sign-in', async () => {
  const isPublic = (route) => /^get \/api\/seeker\/(jobs|news)/.test(route);
  const seekerRoutes = protectedRoutes('seeker').filter((route) => !isPublic(route));
  const employerRoutes = protectedRoutes('employer');
  assert.ok(seekerRoutes.length > 50 && employerRoutes.length > 60, `${seekerRoutes.length} and ${employerRoutes.length} routes`);
  assert.deepEqual(await findOpenRoutes(seekerRoutes, [employerCookie], [401]), []);
  assert.deepEqual(await findOpenRoutes(employerRoutes, [seekerCookie], [401]), []);
  const dpdpRoutes = protectedRoutes('dpdp').filter((route) => !route.endsWith('/notice-version'));
  assert.deepEqual(await findOpenRoutes(dpdpRoutes, [employerCookie], [401]), []);
});
