// FILE: src/api/seeker/seeker-connected-app-routes.js
// The apps, such as Claude or ChatGPT, a user connected through MCP. Mounted at
// /api/seeker/connected-apps behind requireSeeker.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { HttpError } from '../../middleware/error-handler-middleware.js';
import { deleteGrantForUser, listGrantsForUser } from '../../models/seeker/oauth-grant-model.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const grants = await listGrantsForUser(req.user.userId);
  res.json({
    data: grants.map((grant) => ({
      id: grant._id.toString(), name: grant.clientName, host: new URL(grant.redirectUri).host,
      scopes: grant.scopes, connectedAt: grant.createdAt, lastRenewedAt: grant.refreshedAt,
    })),
  });
}));

// The app loses access at once: every request checks this row.
router.delete('/:connectionId', asyncHandler(async (req, res) => {
  if (!(await deleteGrantForUser(req.user.userId, req.params.connectionId))) {
    throw new HttpError(404, 'Connected app not found', 'CONNECTED_APP_NOT_FOUND');
  }
  res.json({ data: { isDisconnected: true } });
}));

export default router;
