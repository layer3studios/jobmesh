// FILE: src/api/public/public-opportunities-routes.js
// GET /api/public/opportunities: the curated programmes that can still be applied to,
// soonest deadline first.
//
//   ?opportunityType=research,internship  ?kind=fellowship  ?country=CH  ?applyFrom=IN

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { OPPORTUNITY_TYPES } from '../../core/jobFacts/opportunity-type.js';
import { findOpenOpportunities, OPPORTUNITY_KINDS } from '../../models/explore/opportunity-model.js';
import { readChoices, readCountryCodes } from './public-query-helpers.js';

export const publicOpportunitiesRouter = Router();

publicOpportunitiesRouter.get('/', asyncHandler(async (req, res) => {
  const [applyCountryCode = null] = readCountryCodes(req.query, 'applyFrom');
  const opportunities = await findOpenOpportunities({
    opportunityTypes: readChoices(req.query, 'opportunityType', Object.values(OPPORTUNITY_TYPES)),
    kinds: readChoices(req.query, 'kind', OPPORTUNITY_KINDS),
    countryCodes: readCountryCodes(req.query, 'country'),
    applyCountryCode,
  });
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ data: { opportunities } });
}));
