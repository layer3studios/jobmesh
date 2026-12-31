// FILE: src/api/public/public-explore-routes.js
// /api/public/explore: the jobs map, company pages, YC and funded startups, and salaries.
// Read-only and without personal data, so every answer may be cached.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import { toCompanyKey } from '../../core/company-key-helpers.js';
import { getCountriesOnMap, getCitiesOnMap, getCompaniesOnMap } from '../../services/explore/job-map-service.js';
import { getCompanyProfile } from '../../services/explore/company-profile-service.js';
import { getSalaryRanges, MINIMUM_SAMPLE_SIZE } from '../../services/explore/salary-service.js';
import { findFundedStartups } from '../../models/explore/funded-startup-model.js';
import { findYcCompanies } from '../../models/explore/yc-company-model.js';
import { readChoices, readCountryCodes, readPage } from './public-query-helpers.js';

export const publicExploreRouter = Router();

const sendCached = (res, data) => { res.set('Cache-Control', 'public, max-age=600'); res.json({ data }); };
const readText = (value) => (typeof value === 'string' ? value.trim() : '');

/** No query: countries. ?country=IN: its cities. ?country=IN&city=Pune: companies there. */
publicExploreRouter.get('/map', asyncHandler(async (req, res) => {
  const [countryCode] = readCountryCodes(req.query, 'country');
  const city = readText(req.query.city);
  if (city && !countryCode) throw new HttpError(400, 'city needs country');
  if (!countryCode) return sendCached(res, await getCountriesOnMap());
  return sendCached(res, city ? await getCompaniesOnMap(countryCode, city) : await getCitiesOnMap(countryCode));
}));

/** The key from the map or the feed, or the company's name: both lead to the same page. */
publicExploreRouter.get('/companies/:companyKey', asyncHandler(async (req, res) => {
  const companyKey = toCompanyKey(req.params.companyKey);
  const company = companyKey && await getCompanyProfile(companyKey);
  if (!company) throw new HttpError(404, 'Company not found', 'COMPANY_NOT_FOUND');
  sendCached(res, { company });
}));

publicExploreRouter.get('/yc-companies', asyncHandler(async (req, res) => {
  sendCached(res, await findYcCompanies({
    countryCodes: readCountryCodes(req.query, 'country'),
    isHiringOnly: readChoices(req.query, 'isHiring', ['true']).length > 0,
    hasJobsOnly: readChoices(req.query, 'hasJobBoard', ['true']).length > 0,
    page: readPage(req.query),
  }));
}));

publicExploreRouter.get('/funded-startups', asyncHandler(async (req, res) => {
  sendCached(res, await findFundedStartups({ countryCodes: readCountryCodes(req.query, 'country'), page: readPage(req.query) }));
}));

publicExploreRouter.get('/salaries', asyncHandler(async (req, res) => {
  const [countryCode] = readCountryCodes(req.query, 'country');
  const [entryLevel] = readChoices(req.query, 'entryLevel', ['yes', 'no', 'unknown']);
  const salaries = await getSalaryRanges({ countryCode, entryLevel, role: readText(req.query.role) || null });
  sendCached(res, { salaries, minimumSampleSize: MINIMUM_SAMPLE_SIZE });
}));
