// FILE: src/services/email/email-feedback-service.js
// What happens when a provider reports back on an email: the event goes to the admin
// email log, and an address that bounced for good or complained is never emailed
// again. Shared by the Resend and SES webhooks.

import { recordEmailEvent as defaultRecordEmailEvent } from '../../models/admin/email-event-model.js';
import {
  suppressEmailAddress as defaultSuppressEmailAddress, SUPPRESSION_REASONS,
} from '../../models/shared/email-suppression-model.js';
import { EMAIL_PROVIDERS } from './email-client.js';

const PERMANENT_BOUNCE = 'permanent';

const RAW_TYPE_BY_SES_EVENT = Object.freeze({
  Bounce: 'email.bounced', Complaint: 'email.complained', Delivery: 'email.delivered',
  Send: 'email.sent', Reject: 'email.failed', DeliveryDelay: 'email.delivery_delayed',
});

const addressesOf = (recipients) => (Array.isArray(recipients) ? recipients : [])
  .map((recipient) => recipient?.emailAddress).filter(Boolean);

/**
 * Handle one SES event. Failures propagate, so SNS delivers the event again: losing a
 * complaint would mean emailing that person again.
 */
export async function handleSesEvent(sesEvent, {
  recordEmailEvent = defaultRecordEmailEvent, suppressEmailAddress = defaultSuppressEmailAddress,
} = {}) {
  const eventType = sesEvent?.eventType ?? sesEvent?.notificationType;
  const rawType = RAW_TYPE_BY_SES_EVENT[eventType];
  if (!rawType) return { handled: false, suppressedCount: 0 };

  let suppressed = [];
  let reason = null;
  // A transient bounce is a full mailbox or a busy server: the address is still good.
  if (eventType === 'Bounce' && String(sesEvent.bounce?.bounceType).toLowerCase() === PERMANENT_BOUNCE) {
    suppressed = addressesOf(sesEvent.bounce?.bouncedRecipients);
    reason = SUPPRESSION_REASONS.BOUNCE;
  } else if (eventType === 'Complaint') {
    suppressed = addressesOf(sesEvent.complaint?.complainedRecipients);
    reason = SUPPRESSION_REASONS.COMPLAINT;
  }
  for (const emailAddress of suppressed) {
    await suppressEmailAddress(emailAddress, { reason, provider: EMAIL_PROVIDERS.SES });
  }

  const mail = sesEvent.mail ?? {};
  await recordEmailEvent({
    resendEmailId: mail.messageId ?? null,
    rawType,
    to: mail.destination ?? null,
    subject: mail.commonHeaders?.subject ?? null,
    occurredAt: sesEvent.bounce?.timestamp ?? sesEvent.complaint?.timestamp ?? mail.timestamp ?? null,
  });
  return { handled: true, suppressedCount: suppressed.length };
}

/** The Resend webhook's event sink: the same log entry, plus the same suppression. */
export async function handleResendEvent({ bounceType = null, ...event }, {
  recordEmailEvent = defaultRecordEmailEvent, suppressEmailAddress = defaultSuppressEmailAddress,
} = {}) {
  const isPermanentBounce = event.rawType === 'email.bounced'
    && String(bounceType).toLowerCase() === PERMANENT_BOUNCE;
  if (isPermanentBounce || event.rawType === 'email.complained') {
    const reason = isPermanentBounce ? SUPPRESSION_REASONS.BOUNCE : SUPPRESSION_REASONS.COMPLAINT;
    for (const emailAddress of [event.to].flat().filter(Boolean)) {
      await suppressEmailAddress(emailAddress, { reason, provider: EMAIL_PROVIDERS.RESEND });
    }
  }
  return recordEmailEvent(event);
}
