// FILE: src/api/seeker/seeker-alert-routes.js
// Saved searches and reminder settings, mounted at /api/seeker/alerts behind
// requireSeeker. Identity is always req.user.userId, never the request body.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import { deleteAlertForUser } from '../../models/seeker/job-alert-model.js';
import {
  listAlerts, getAlert, createAlert, updateAlert, previewCriteria,
} from '../../services/seeker/alerts/alert-service.js';
import {
  readReminderSettings, saveReminderSettings,
} from '../../services/seeker/user-email/reminder-settings-service.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  res.json({ data: await listAlerts(req.user.userId) });
}));

router.post('/', asyncHandler(async (req, res) => {
  res.status(201).json({ data: await createAlert(req.user.userId, req.body) });
}));

router.post('/preview', asyncHandler(async (req, res) => {
  res.json({ data: await previewCriteria(req.body?.criteria) });
}));

// Before /:alertId, which would otherwise read "reminder-settings" as an id.
router.get('/reminder-settings', asyncHandler(async (req, res) => {
  res.json({ data: await readReminderSettings(req.user.userId) });
}));

router.put('/reminder-settings', asyncHandler(async (req, res) => {
  res.json({ data: await saveReminderSettings(req.user.userId, req.body) });
}));

router.get('/:alertId', asyncHandler(async (req, res) => {
  res.json({ data: await getAlert(req.user.userId, req.params.alertId) });
}));

router.patch('/:alertId', asyncHandler(async (req, res) => {
  res.json({ data: await updateAlert(req.user.userId, req.params.alertId, req.body) });
}));

router.delete('/:alertId', asyncHandler(async (req, res) => {
  if (!(await deleteAlertForUser(req.user.userId, req.params.alertId))) {
    throw new HttpError(404, 'Alert not found', 'ALERT_NOT_FOUND');
  }
  res.json({ data: { isDeleted: true } });
}));

export default router;
