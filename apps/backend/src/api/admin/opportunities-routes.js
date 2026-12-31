// FILE: src/api/admin/opportunities-routes.js
// /api/admin/opportunities: add, edit, expire and re-check the curated programmes.
// Mounted behind requireAdmin. Every change is written to the audit log.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import {
  validateOpportunity, findAllOpportunities, insertOpportunity, updateOpportunity, OPPORTUNITY_STATUSES,
} from '../../models/explore/opportunity-model.js';
import { recordAdminChange, invalidFields } from './admin-change-helpers.js';
import { AUDIT_EVENTS } from '../../models/dpdp/dpdp-constants.js';

const DUPLICATE = { officialUrl: 'This official link is already listed' };

export const adminOpportunitiesRouter = Router();

/** Change one entry, record who did it, and answer with the new version. */
async function changeOpportunity(req, res, changes, event) {
  const opportunity = await updateOpportunity(req.params.id, changes, req.adminUser?.adminUserId ?? null);
  if (!opportunity) throw new HttpError(404, 'Opportunity not found', 'OPPORTUNITY_NOT_FOUND');
  if (opportunity.isDuplicate) throw invalidFields(DUPLICATE);
  await recordAdminChange(req, event, 'opportunity', opportunity, { title: opportunity.title, fields: Object.keys(changes) });
  res.json({ data: { opportunity } });
}

adminOpportunitiesRouter.get('/', asyncHandler(async (req, res) => {
  const status = OPPORTUNITY_STATUSES.includes(req.query.status) ? req.query.status : null;
  res.json({ data: { opportunities: await findAllOpportunities({ status }) } });
}));

adminOpportunitiesRouter.post('/', asyncHandler(async (req, res) => {
  const { value, errors } = validateOpportunity(req.body);
  if (Object.keys(errors).length > 0) throw invalidFields(errors);
  const opportunity = await insertOpportunity(value, req.adminUser?.adminUserId ?? null);
  if (!opportunity) throw invalidFields(DUPLICATE);
  await recordAdminChange(req, AUDIT_EVENTS.OPPORTUNITY_CREATED, 'opportunity', opportunity, { title: opportunity.title });
  res.status(201).json({ data: { opportunity } });
}));

adminOpportunitiesRouter.patch('/:id', asyncHandler(async (req, res) => {
  const { value, errors } = validateOpportunity(req.body, { isPartial: true });
  if (Object.keys(errors).length > 0) throw invalidFields(errors);
  if (Object.keys(value).length === 0) throw invalidFields({ _: 'Nothing to update' });
  await changeOpportunity(req, res, value, AUDIT_EVENTS.OPPORTUNITY_UPDATED);
}));

adminOpportunitiesRouter.post('/:id/expire', asyncHandler((req, res) => (
  changeOpportunity(req, res, { status: 'expired' }, AUDIT_EVENTS.OPPORTUNITY_EXPIRED))));

adminOpportunitiesRouter.post('/:id/reopen', asyncHandler((req, res) => (
  changeOpportunity(req, res, { status: 'open', lastCheckedAt: new Date() }, AUDIT_EVENTS.OPPORTUNITY_UPDATED))));

/** "I looked at the official page today and this is still right." */
adminOpportunitiesRouter.post('/:id/checked', asyncHandler((req, res) => (
  changeOpportunity(req, res, { lastCheckedAt: new Date() }, AUDIT_EVENTS.OPPORTUNITY_UPDATED))));
