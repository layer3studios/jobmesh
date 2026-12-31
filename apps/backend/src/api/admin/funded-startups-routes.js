// FILE: src/api/admin/funded-startups-routes.js
// /api/admin/funded-startups: add, edit and remove funding rounds. Mounted behind
// requireAdmin. Every change is written to the audit log.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import {
  validateFundedStartup, insertFundedStartup, updateFundedStartup, deleteFundedStartup,
} from '../../models/explore/funded-startup-model.js';
import { AUDIT_EVENTS } from '../../models/dpdp/dpdp-constants.js';
import { recordAdminChange, invalidFields } from './admin-change-helpers.js';

const DUPLICATE = { announcedAt: 'This round of this company is already listed' };

export const adminFundedStartupsRouter = Router();

const notFound = () => new HttpError(404, 'Funding round not found', 'FUNDED_STARTUP_NOT_FOUND');
const record = (req, event, startup) => recordAdminChange(req, event, 'funded_startup', startup, { companyName: startup.companyName });

function readInput(body, options) {
  const { value, errors } = validateFundedStartup(body, options);
  if (Object.keys(errors).length > 0) throw invalidFields(errors);
  return value;
}

adminFundedStartupsRouter.post('/', asyncHandler(async (req, res) => {
  const startup = await insertFundedStartup(readInput(req.body), req.adminUser?.adminUserId ?? null);
  if (!startup) throw invalidFields(DUPLICATE);
  await record(req, AUDIT_EVENTS.FUNDED_STARTUP_CREATED, startup);
  res.status(201).json({ data: { startup } });
}));

adminFundedStartupsRouter.patch('/:id', asyncHandler(async (req, res) => {
  const changes = readInput(req.body, { isPartial: true });
  if (Object.keys(changes).length === 0) throw invalidFields({ _: 'Nothing to update' });
  const startup = await updateFundedStartup(req.params.id, changes, req.adminUser?.adminUserId ?? null);
  if (!startup) throw notFound();
  if (startup.isDuplicate) throw invalidFields(DUPLICATE);
  await record(req, AUDIT_EVENTS.FUNDED_STARTUP_UPDATED, startup);
  res.json({ data: { startup } });
}));

adminFundedStartupsRouter.delete('/:id', asyncHandler(async (req, res) => {
  const startup = await deleteFundedStartup(req.params.id);
  if (!startup) throw notFound();
  await record(req, AUDIT_EVENTS.FUNDED_STARTUP_DELETED, startup);
  res.json({ data: { deleted: true } });
}));
