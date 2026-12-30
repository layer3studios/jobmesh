// FILE: src/api/admin/admin-change-helpers.js
// What the curated-data admin routes share: the audit entry and the 400 for bad fields.

import { HttpError } from '../../middleware/error-handler-middleware.js';
import { appendAudit } from '../../services/dpdp/audit-log-service.js';

export const recordAdminChange = (req, event, targetType, target, metadata = {}) => appendAudit({
  event, actorType: 'admin', actorId: req.adminUser?.adminUserId ?? null, targetType, targetId: target._id, metadata,
});

/** `errors` is one message per field, for the form. */
export function invalidFields(errors) {
  const error = new HttpError(400, 'Some fields need fixing', 'INVALID_FIELDS');
  error.details = errors;
  return error;
}
