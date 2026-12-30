// FILE: src/services/seeker/user-email/unsubscribe-service.js
// Carries out what an unsubscribe link asks for. Repeating it changes nothing.

import {
  disableAlertsForUser, ALERT_DISABLED_REASONS,
} from '../../../models/seeker/job-alert-model.js';
import { disableRemindersForUser } from '../../../models/seeker/email-preferences-model.js';
import { UNSUBSCRIBE_SCOPES } from '../../email/unsubscribe-token-helpers.js';

export async function applyUnsubscribe({ userId, scope, alertId }) {
  const reason = ALERT_DISABLED_REASONS.UNSUBSCRIBED;
  if (scope === UNSUBSCRIBE_SCOPES.ALERT) {
    // An alert link with no alert in it must not fall through to "all alerts".
    if (alertId) await disableAlertsForUser(userId, { alertId, reason });
    return;
  }
  if (scope === UNSUBSCRIBE_SCOPES.ALL) await disableAlertsForUser(userId, { reason });
  await disableRemindersForUser(userId);
}

/** The address does not accept mail: stop everything and say why in the alert list. */
export async function stopEmailsForUndeliverableUser(userId) {
  await disableAlertsForUser(userId, { reason: ALERT_DISABLED_REASONS.EMAIL_UNDELIVERABLE });
  await disableRemindersForUser(userId);
}
