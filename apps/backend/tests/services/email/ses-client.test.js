// Pure tests: the AWS client is always a fake, so nothing reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSesEmailClient, toSesInput } from '../../../src/services/email/ses-client.js';
import { withSuppressionGuard } from '../../../src/services/email/suppression-guard.js';
import { buildEmailClient } from '../../../src/services/email/email-client.js';
import { sendTransactionalEmail } from '../../../src/services/email/send-email-service.js';
import { EMAIL_ERROR_CODES } from '../../../src/services/email/email-constants.js';

const MESSAGE = { to: 'student@example.com', subject: 'Hello ₹', html: '<p>Hi</p>', text: 'Hi' };

function fakeSes(respond) {
  const inputs = [];
  return { inputs, send: async (command) => { inputs.push(command.input); return respond(); } };
}

const awsError = (name, httpStatusCode) => Object.assign(new Error('refused'), {
  name, $metadata: httpStatusCode ? { httpStatusCode } : {},
});

const sendThrough = (sesClient, message = MESSAGE) => sendTransactionalEmail(message, {
  emailEnabled: true, getEmailClient: () => createSesEmailClient({ region: 'ap-south-1', sesClient }),
});

test('SES sends through the same service as Resend and returns the message id', async () => {
  const ses = fakeSes(() => ({ MessageId: 'ses-1' }));
  const result = await sendThrough(ses, {
    ...MESSAGE, fromAddress: 'alerts@jobmesh.in', headers: { 'List-Unsubscribe': '<https://x.test/u>' },
  });
  assert.deepEqual(result, { sent: true, code: null, emailId: 'ses-1' });
  const [input] = ses.inputs;
  assert.equal(input.FromEmailAddress, 'JobMesh <alerts@jobmesh.in>');
  assert.deepEqual(input.Destination.ToAddresses, ['student@example.com']);
  assert.equal(input.Content.Simple.Subject.Data, 'Hello ₹');
  assert.deepEqual(input.Content.Simple.Headers, [{ Name: 'List-Unsubscribe', Value: '<https://x.test/u>' }]);
});

test('a calendar attachment keeps its exact content type and bytes', () => {
  const contentType = 'text/calendar; charset=utf-8; method=REQUEST';
  const input = toSesInput({
    ...MESSAGE, attachments: [{ filename: 'i.ics', content: Buffer.from('BEGIN').toString('base64'), contentType }],
  });
  const [attachment] = input.Content.Simple.Attachments;
  assert.equal(attachment.ContentType, contentType);
  assert.equal(attachment.RawContent.toString(), 'BEGIN');
});

test('a refusal, a throttle and no answer are three different codes', async () => {
  const codeFor = async (error) => (await sendThrough(fakeSes(() => { throw error; }))).code;
  assert.equal(await codeFor(awsError('MessageRejected', 400)), EMAIL_ERROR_CODES.SEND_FAILED);
  assert.equal(await codeFor(awsError('TooManyRequestsException', 429)), EMAIL_ERROR_CODES.RATE_LIMITED);
  assert.equal(await codeFor(awsError('TimeoutError')), EMAIL_ERROR_CODES.DELIVERY_UNKNOWN);
});

test('a suppressed address never reaches the provider', async () => {
  const ses = fakeSes(() => ({ MessageId: 'never' }));
  const client = withSuppressionGuard(createSesEmailClient({ sesClient: ses }), { isSuppressed: async () => true });
  const result = await sendTransactionalEmail(MESSAGE, { emailEnabled: true, getEmailClient: () => client });
  assert.equal(result.code, EMAIL_ERROR_CODES.RECIPIENT_SUPPRESSED);
  assert.equal(ses.inputs.length, 0);
});

test('EMAIL_PROVIDER picks the client; an incomplete setup disables email instead of crashing', () => {
  assert.ok(buildEmailClient({ provider: 'resend', resendApiKey: 're_test' }).emails);
  assert.ok(buildEmailClient({ provider: 'ses', sesRegion: 'ap-south-1' }).emails);
  assert.equal(buildEmailClient({ provider: 'ses', sesRegion: '' }), null);
  assert.equal(buildEmailClient({ provider: 'resend', resendApiKey: '' }), null);
  assert.equal(buildEmailClient({ provider: 'pigeon', resendApiKey: 're_test' }), null);
});
