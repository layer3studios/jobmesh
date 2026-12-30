// FILE: src/api/public/public-opportunities-routes.js
// GET /api/public/opportunities: the curated programmes that can still be applied to,
// soonest deadline first.
//
//   ?opportunityType=research,internship  ?kind=fellowship  ?country=CH  ?applyFrom=IN

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import { parseCountryCodes } from '../../core/target-countries.js';
import { OPPORTUNITY_TYPES } from '../../core/jobFacts/opportunity-type.js';
import { findOpenOpportunities, OPPORTUNITY_KINDS } from '../../models/explore/opportunity-model.js';

export const publicOpportunitiesRouter = Router();

const readList = (value) => [].concat(value ?? []).join(',').split(',').map((item) => item.trim()).filter(Boolean);

/** A value we do not know is a 400, not a filter that is quietly left out. */
function readChoices(query, name, choices) {
  const values = readList(query[name]);
  if (values.some((value) => !choices.includes(value))) throw new HttpError(400, `${name} must be one of: ${choices.join(', ')}`);
  return values;
}

function readCountryCodes(query, name) {
  const codes = parseCountryCodes(readList(query[name]).join(','));
  if (codes.length < new Set(readList(query[name])).size) throw new HttpError(400, `${name} takes two-letter country codes`);
  return codes;
}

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
