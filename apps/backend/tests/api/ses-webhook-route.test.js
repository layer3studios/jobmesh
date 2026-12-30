// The SES webhook with real RSA signatures from a throwaway key pair, and the real
// suppression list. No request leaves the machine.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';

import { dropCollections, closeTestDb } from '../_helpers/test-db.js';
import { createSesWebhookRouter } from '../../src/api/public/ses-webhook-route.js';
import { buildSignedText, isSnsUrl, verifySnsMessage } from '../../src/services/email/sns-message-verifier.js';
import { handleResendEvent } from '../../src/services/email/email-feedback-service.js';
import { isEmailAddressSuppressed } from '../../src/models/shared/email-suppression-model.js';
import { listEmailEvents } from '../../src/models/admin/email-event-model.js';
import { col } from '../../src/Db/connection.js';

const TOPIC_ARN = 'arn:aws:sns:ap-south-1:123456789012:ses-events';
const CERTIFICATE_URL = 'https://sns.ap-south-1.amazonaws.com/SimpleNotificationService-test.pem';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' });

let confirmedUrls = [];

function buildApp(overrides = {}) {
  const app = express();
  app.use(express.json());
  app.use('/hook', createSesWebhookRouter({
    topicArn: TOPIC_ARN,
    verifySnsMessage: (message, options) => verifySnsMessage(message, {
      ...options, fetchCertificate: async () => publicKeyPem,
    }),
    confirmSubscription: async (url) => { confirmedUrls.push(url); },
    ...overrides,
  }));
  return app;
}

function signedMessage(fields, version = '2') {
  const message = {
    Type: 'Notification', MessageId: 'm1', TopicArn: TOPIC_ARN, Timestamp: new Date().toISOString(),
    SignatureVersion: version, SigningCertURL: CERTIFICATE_URL, ...fields,
  };
  message.Signature = crypto.createSign(version === '1' ? 'RSA-SHA1' : 'RSA-SHA256')
    .update(buildSignedText(message)).sign(privateKey, 'base64');
  return message;
}

const post = (message, app = buildApp()) => request(app).post('/hook')
  .set('Content-Type', 'text/plain; charset=UTF-8').send(JSON.stringify(message));

const bounce = (bounceType) => JSON.stringify({
  eventType: 'Bounce', mail: { messageId: 'ses-9', destination: ['Gone@Example.com'] },
  bounce: { bounceType, bouncedRecipients: [{ emailAddress: 'Gone@Example.com' }] },
});

beforeEach(async () => { confirmedUrls = []; await dropCollections('email_suppressions', 'email_events'); });
after(async () => { await dropCollections('email_suppressions', 'email_events'); await closeTestDb(); });

test('a signed permanent bounce is logged and suppresses the address, twice over', async () => {
  const message = signedMessage({ Message: bounce('Permanent') });
  assert.equal((await post(message)).status, 200);
  assert.equal((await post(message)).status, 200);
  assert.equal(await isEmailAddressSuppressed('gone@example.com'), true);
  assert.equal(await (await col('email_suppressions')).countDocuments(), 1);
  const [event] = await listEmailEvents({ type: 'bounced' });
  assert.equal(event.resendEmailId, 'ses-9');
  assert.doesNotMatch(JSON.stringify(await (await col('email_suppressions')).findOne()), /example/i);
});

test('a complaint suppresses; a temporary bounce does not', async () => {
  await post(signedMessage({ Message: bounce('Transient') }));
  assert.equal(await isEmailAddressSuppressed('gone@example.com'), false);
  await post(signedMessage({
    Message: JSON.stringify({
      notificationType: 'Complaint', mail: { messageId: 'ses-10' },
      complaint: { complainedRecipients: [{ emailAddress: 'cross@example.com' }] },
    }),
  }, '1'));
  assert.equal(await isEmailAddressSuppressed('cross@example.com'), true);
});

test('a changed body, another topic, an old message or a foreign certificate is refused', async () => {
  const good = signedMessage({ Message: bounce('Permanent') });
  const refused = [
    { ...good, Message: bounce('Permanent').replaceAll('Gone', 'Victim') },
    signedMessage({ Message: bounce('Permanent'), TopicArn: 'arn:aws:sns:ap-south-1:999:other' }),
    signedMessage({ Message: bounce('Permanent'), Timestamp: '2020-01-01T00:00:00.000Z' }),
    signedMessage({ Message: bounce('Permanent'), SigningCertURL: 'https://sns.evil.com/x.pem' }),
    signedMessage({ Message: bounce('Permanent'), SigningCertURL: 'https://sns.ap-south-1.amazonaws.com.evil.com/x.pem' }),
  ];
  for (const message of refused) assert.equal((await post(message)).status, 403);
  assert.equal((await request(buildApp()).post('/hook').set('Content-Type', 'text/plain').send('not json')).status, 403);
  assert.equal(await (await col('email_suppressions')).countDocuments(), 0);
});

test('a signed subscription request is confirmed only at an SNS address', async () => {
  const confirmation = (SubscribeURL) => signedMessage({
    Type: 'SubscriptionConfirmation', Message: 'Confirm', Token: 't', SubscribeURL,
  });
  const genuineUrl = 'https://sns.ap-south-1.amazonaws.com/?Action=ConfirmSubscription';
  await post(confirmation(genuineUrl));
  await post(confirmation('https://169.254.169.254/latest'));
  assert.deepEqual(confirmedUrls, [genuineUrl]);
  assert.equal(isSnsUrl('http://sns.ap-south-1.amazonaws.com/x'), false);
});

test('no topic configured answers 503; a processing failure answers 500 so SNS retries', async () => {
  const message = signedMessage({ Message: bounce('Permanent') });
  assert.equal((await post(message, buildApp({ topicArn: '' }))).status, 503);
  const failing = buildApp({ handleSesEvent: async () => { throw new Error('database down'); } });
  assert.equal((await post(message, failing)).status, 500);
});

test('Resend permanent bounces and complaints suppress too', async () => {
  await handleResendEvent({ resendEmailId: 'r1', rawType: 'email.bounced', to: ['soft@example.com'], bounceType: 'Transient' });
  await handleResendEvent({ resendEmailId: 'r2', rawType: 'email.bounced', to: ['hard@example.com'], bounceType: 'Permanent' });
  await handleResendEvent({ resendEmailId: 'r3', rawType: 'email.complained', to: 'cross@example.com' });
  assert.equal(await isEmailAddressSuppressed('soft@example.com'), false);
  assert.equal(await isEmailAddressSuppressed('hard@example.com'), true);
  assert.equal(await isEmailAddressSuppressed('cross@example.com'), true);
  assert.equal((await listEmailEvents()).length, 3);
});
