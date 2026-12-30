// FILE: src/api/seeker/seeker-career-routes.js
// Resume match, resume fixes, cold email, recruiter search, interview prep and AI task
// status. Mounted at /api/seeker/career behind requireSeeker.
//
// Every route that may send resume text to the AI provider also needs the
// resume_parsing consent, the same one the resume upload asks for.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { requireConsentForPurpose } from '../../middleware/require-consent-middleware.js';
import { CONSENT_PURPOSES } from '../../models/dpdp/dpdp-constants.js';
import { readAiTask, readAiUsage } from '../../services/seeker/ai/ai-task-service.js';
import { matchResumeToJob, requestMatchSuggestions } from '../../services/seeker/match/job-match-service.js';
import { requestResumeFixes } from '../../services/seeker/match/resume-fix-service.js';
import { readWorkCountries, saveWorkCountries } from '../../services/seeker/match/work-country-service.js';
import { buildRecruiterSearch, createColdEmailDraft } from '../../services/seeker/outreach/cold-email-service.js';
import { requestInterviewPrep } from '../../services/seeker/outreach/interview-prep-service.js';

const router = Router();
const requireAiConsent = requireConsentForPurpose(CONSENT_PURPOSES.RESUME_PARSING);

router.get('/work-countries', asyncHandler(async (req, res) => {
  res.json({ data: await readWorkCountries(req.user.userId) });
}));

router.put('/work-countries', asyncHandler(async (req, res) => {
  res.json({ data: await saveWorkCountries(req.user.userId, req.body?.countryCodes) });
}));

router.get('/jobs/:jobId/match', asyncHandler(async (req, res) => {
  res.json({ data: await matchResumeToJob(req.user.userId, req.params.jobId) });
}));

router.post('/jobs/:jobId/suggestions', requireAiConsent, asyncHandler(async (req, res) => {
  res.json({ data: await requestMatchSuggestions(req.user.userId, req.params.jobId) });
}));

router.post('/jobs/:jobId/interview-prep', requireAiConsent, asyncHandler(async (req, res) => {
  res.json({ data: await requestInterviewPrep(req.user.userId, req.params.jobId) });
}));

router.post('/resume-fixes', requireAiConsent, asyncHandler(async (req, res) => {
  res.json({ data: await requestResumeFixes(req.user.userId) });
}));

router.post('/cold-emails', requireAiConsent, asyncHandler(async (req, res) => {
  res.json({ data: await createColdEmailDraft(req.user.userId, req.body) });
}));

router.get('/recruiter-search', asyncHandler(async (req, res) => {
  res.json({ data: buildRecruiterSearch(req.query.companyName) });
}));

router.get('/ai-usage', asyncHandler(async (req, res) => {
  res.json({ data: await readAiUsage(req.user.userId) });
}));

router.get('/ai-tasks/:taskId', asyncHandler(async (req, res) => {
  res.json({ data: await readAiTask(req.user.userId, req.params.taskId) });
}));

export default router;
