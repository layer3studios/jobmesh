// FILE: src/services/seeker/outreach/compose-link-helpers.js
// Links that open the student's own mail app with a message filled in. JobMesh never
// sends it and never connects to their mailbox.

import { HttpError } from '../../../middleware/error-handler-middleware.js';

// Strict on purpose: a comma or a question mark in a mailto link would add recipients.
const PLAIN_ADDRESS = /^[a-z0-9._%+'-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const GMAIL_COMPOSE_URL = 'https://mail.google.com/mail/';

/** Works with and without a recipient; without one the student fills it in. */
export function buildComposeLinks({ to = null, subject, body }) {
  const gmailUrl = new URL(GMAIL_COMPOSE_URL);
  gmailUrl.search = new URLSearchParams({ view: 'cm', fs: '1', to: to ?? '', su: subject, body }).toString();
  // mailto wants %20 for a space and CRLF for a line break, so URLSearchParams is wrong here.
  const encodedBody = encodeURIComponent(body.replace(/\r?\n/g, '\r\n'));
  return {
    gmailUrl: gmailUrl.toString(),
    mailtoUrl: `mailto:${encodeURIComponent(to ?? '').replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodedBody}`,
  };
}

export const isPlainEmailAddress = (value) => typeof value === 'string' && PLAIN_ADDRESS.test(value);

/** One plain address the student typed, or null when left out. */
export function readRecipientEmail(value) {
  if (value === undefined || value === null || value === '') return null;
  const address = typeof value === 'string' ? value.trim() : '';
  if (!isPlainEmailAddress(address)) {
    throw new HttpError(400, 'Enter one valid email address', 'INVALID_RECIPIENT');
  }
  return address;
}
