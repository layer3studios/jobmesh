// FILE: src/services/email/suppression-guard.js
// Wraps an email client so that a suppressed address, or a person who asked us to delete
// their account, is refused before the provider is called. It sits on the client, not in
// each caller, so no email can skip it.
//
// The lookup is imported on first use: the email service is also loaded by code that
// never opens a database connection.

export const RECIPIENT_SUPPRESSED = 'recipient_suppressed';
export const ERASURE_PENDING = 'erasure_pending';

/** Stands in for the address of an erased candidate (see contact-anonymization-model). */
const isErasedAddress = (emailAddress) => /@anonymized\.local>?$/i.test(String(emailAddress).trim());

async function defaultIsSuppressed(emailAddress) {
  const { isEmailAddressSuppressed } = await import('../../models/shared/email-suppression-model.js');
  return isEmailAddressSuppressed(emailAddress);
}

/** "Asha Rao <asha@example.com>" → "asha@example.com" */
const toPlainAddress = (recipient) => /<([^>]+)>\s*$/.exec(String(recipient))?.[1] ?? String(recipient);

async function defaultIsErasurePending(emailAddress) {
  const { hasOpenErasureForEmail } = await import('../../models/dpdp/rights-request-model.js');
  return hasOpenErasureForEmail(emailAddress);
}

/** The same client, refusing any recipient who must not be emailed. */
export function withSuppressionGuard(client, {
  isSuppressed = defaultIsSuppressed, isErasurePending = defaultIsErasurePending,
} = {}) {
  return {
    emails: {
      send: async (payload, options) => {
        const recipients = [payload.to].flat();
        for (const recipient of recipients) {
          if (isErasedAddress(recipient) || await isSuppressed(recipient)) {
            return { data: null, error: { name: RECIPIENT_SUPPRESSED, message: 'recipient is suppressed' } };
          }
          if (await isErasurePending(toPlainAddress(recipient))) {
            return { data: null, error: { name: ERASURE_PENDING, message: 'recipient asked for their account to be deleted' } };
          }
        }
        return client.emails.send(payload, options);
      },
    },
  };
}

export default withSuppressionGuard;
