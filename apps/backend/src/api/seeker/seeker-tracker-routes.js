// FILE: src/api/seeker/seeker-tracker-routes.js
// The application tracker, mounted at /api/seeker/tracker, and saved answers, mounted
// at /api/seeker/saved-answers. Both behind requireSeeker.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { createFollowUpDraft } from '../../services/seeker/outreach/cold-email-service.js';
import {
  listTrackedApplications, markFollowedUp, readTrackedApplication, updateTrackedApplication,
} from '../../services/seeker/tracker/application-tracker-service.js';
import {
  readSavedAnswers, removeSavedAnswer, writeSavedAnswer,
} from '../../services/seeker/tracker/saved-answer-service.js';

export const trackerRouter = Router();

trackerRouter.get('/', asyncHandler(async (req, res) => {
  const { stage, followUpDue } = req.query;
  res.json({
    data: await listTrackedApplications(req.user.userId, {
      stage: stage ? String(stage) : null, isFollowUpDueOnly: followUpDue === 'true',
    }),
  });
}));

trackerRouter.get('/:jobId', asyncHandler(async (req, res) => {
  res.json({ data: await readTrackedApplication(req.user.userId, req.params.jobId) });
}));

trackerRouter.patch('/:jobId', asyncHandler(async (req, res) => {
  res.json({ data: await updateTrackedApplication(req.user.userId, req.params.jobId, req.body) });
}));

trackerRouter.post('/:jobId/follow-up-draft', asyncHandler(async (req, res) => {
  res.json({ data: await createFollowUpDraft(req.user.userId, req.params.jobId, req.body) });
}));

trackerRouter.post('/:jobId/followed-up', asyncHandler(async (req, res) => {
  res.json({ data: await markFollowedUp(req.user.userId, req.params.jobId) });
}));

export const savedAnswerRouter = Router();

savedAnswerRouter.get('/', asyncHandler(async (req, res) => {
  res.json({ data: await readSavedAnswers(req.user.userId) });
}));

savedAnswerRouter.put('/:answerKey', asyncHandler(async (req, res) => {
  res.json({ data: await writeSavedAnswer(req.user.userId, req.params.answerKey, req.body) });
}));

savedAnswerRouter.delete('/:answerKey', asyncHandler(async (req, res) => {
  await removeSavedAnswer(req.user.userId, req.params.answerKey);
  res.json({ data: { isDeleted: true } });
}));
