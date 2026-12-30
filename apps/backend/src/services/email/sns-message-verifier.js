// FILE: src/services/email/sns-message-verifier.js
// Proves that a message really came from Amazon SNS, following AWS's documented
// check: rebuild the exact signed text, fetch the signing certificate from AWS, and
// verify the RSA signature. The certificate address is inside the message, so it is
// only fetched when it is an https .pem on an SNS host. Otherwise a forger could
// sign with their own key and point us at their own certificate.

import crypto from 'node:crypto';
import { createBoundedCache } from '../shared/bounded-cache.js';

const SNS_HOST_PATTERN = /^sns\.[a-z0-9-]{3,}\.amazonaws\.com(\.cn)?$/;
const MAXIMUM_MESSAGE_AGE_MILLISECONDS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MILLISECONDS = 5000;
const ALGORITHM_BY_VERSION = Object.freeze({ 1: 'RSA-SHA1', 2: 'RSA-SHA256' });

export const SNS_MESSAGE_TYPES = Object.freeze({
  NOTIFICATION: 'Notification',
  SUBSCRIPTION_CONFIRMATION: 'SubscriptionConfirmation',
  UNSUBSCRIBE_CONFIRMATION: 'UnsubscribeConfirmation',
});

const NOTIFICATION_FIELDS = ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type'];
const CONFIRMATION_FIELDS = ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'];

const certificateCache = createBoundedCache({ ttlMilliseconds: 24 * 60 * 60 * 1000, maxEntries: 5 });

/** True for an https URL on an Amazon SNS host. */
export function isSnsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && SNS_HOST_PATTERN.test(url.host) && !url.username;
  } catch {
    return false;
  }
}

/** The exact text SNS signs. A missing Subject is left out, as AWS specifies. */
export function buildSignedText(message) {
  const fields = message.Type === SNS_MESSAGE_TYPES.NOTIFICATION ? NOTIFICATION_FIELDS : CONFIRMATION_FIELDS;
  return fields
    .filter((field) => typeof message[field] === 'string')
    .map((field) => `${field}\n${message[field]}\n`)
    .join('');
}

async function defaultFetchCertificate(certificateUrl) {
  const cached = certificateCache.get(certificateUrl);
  if (cached) return cached;
  const response = await fetch(certificateUrl, {
    redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MILLISECONDS),
  });
  if (!response.ok) throw new Error(`certificate request answered ${response.status}`);
  const certificate = await response.text();
  certificateCache.set(certificateUrl, certificate);
  return certificate;
}

/**
 * True only for an authentic, recent message from the expected topic. A certificate
 * that cannot be fetched throws, so the caller can ask SNS to try again.
 */
export async function verifySnsMessage(message, {
  topicArn, fetchCertificate = defaultFetchCertificate, now = Date.now(),
} = {}) {
  if (!message || typeof message !== 'object') return false;
  if (!topicArn || message.TopicArn !== topicArn) return false;
  if (!Object.values(SNS_MESSAGE_TYPES).includes(message.Type)) return false;

  const sentAt = Date.parse(message.Timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(now - sentAt) > MAXIMUM_MESSAGE_AGE_MILLISECONDS) return false;

  const algorithm = ALGORITHM_BY_VERSION[message.SignatureVersion];
  if (!algorithm || typeof message.Signature !== 'string') return false;
  if (!isSnsUrl(message.SigningCertURL) || !new URL(message.SigningCertURL).pathname.endsWith('.pem')) return false;

  const certificate = await fetchCertificate(message.SigningCertURL);
  try {
    return crypto.createVerify(algorithm)
      .update(buildSignedText(message), 'utf8')
      .verify(certificate, message.Signature, 'base64');
  } catch {
    return false; // an unreadable certificate verifies nothing
  }
}

export default verifySnsMessage;
