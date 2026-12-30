// FILE: src/services/email/unsubscribe-token-helpers.js
// Signed unsubscribe links. The token names the user and what to stop, and the HMAC
// means nobody can unsubscribe somebody else by editing a link. It grants nothing
// except stopping email, so it does not expire: a link in a year-old email must
// still work.

import crypto from 'node:crypto';
import { EMAIL_LINK_SECRET, PUBLIC_API_URL } from '../../env-email.js';

export const UNSUBSCRIBE_SCOPES = Object.freeze({ ALERT: 'alert', REMINDERS: 'reminders', ALL: 'all' });

const PURPOSE = 'unsubscribe.v1';

const sign = (encodedPayload, secret) => crypto.createHmac('sha256', secret)
  .update(`${PURPOSE}.${encodedPayload}`).digest('base64url');

export function createUnsubscribeToken({ userId, scope, alertId = null }, secret = EMAIL_LINK_SECRET) {
  const encodedPayload = Buffer.from(JSON.stringify({
    userId: String(userId), scope, alertId: alertId ? String(alertId) : null,
  })).toString('base64url');
  return `${encodedPayload}.${sign(encodedPayload, secret)}`;
}

/** The token's { userId, scope, alertId }, or null when it is not one we signed. */
export function readUnsubscribeToken(token, secret = EMAIL_LINK_SECRET) {
  if (typeof token !== 'string' || token.length > 600) return null;
  const [encodedPayload, signature, ...rest] = token.split('.');
  if (!encodedPayload || !signature || rest.length > 0) return null;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(encodedPayload, secret));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    return Object.values(UNSUBSCRIBE_SCOPES).includes(payload.scope) ? payload : null;
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrl(target) {
  return `${PUBLIC_API_URL}/api/public/email/unsubscribe?token=${createUnsubscribeToken(target)}`;
}

/** The two headers that put a one-click unsubscribe button in Gmail and Yahoo (RFC 8058). */
export function buildUnsubscribeHeaders(unsubscribeUrl) {
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}
