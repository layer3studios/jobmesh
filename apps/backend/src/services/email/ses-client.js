// FILE: src/services/email/ses-client.js
// Amazon SES with the same shape as the Resend client: emails.send(payload,
// options) resolving to { data: { id } } or { error: { name, message } }. The rest
// of the email code does not know which provider it is talking to.
//
// SES HAS NO IDEMPOTENCY KEY. Asking it to send twice sends twice. So the SDK's own
// retries are off (maxAttempts: 1), and a failure with no HTTP answer is reported
// as "delivery_unknown", which callers must not retry: SES may have accepted it.

import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

const REQUEST_TIMEOUT_MILLISECONDS = 15_000;

const THROTTLE_ERROR_NAMES = new Set([
  'TooManyRequestsException', 'LimitExceededException', 'ThrottlingException',
]);

export const SES_ERROR_NAMES = Object.freeze({
  RATE_LIMITED: 'rate_limit_exceeded',
  DELIVERY_UNKNOWN: 'delivery_unknown',
  REJECTED: 'ses_rejected',
});

/** SES takes raw bytes; Resend callers hand over base64 strings or Buffers. */
function toSesAttachment({ filename, content, contentType }) {
  return {
    FileName: filename,
    RawContent: Buffer.isBuffer(content) ? content : Buffer.from(String(content ?? ''), 'base64'),
    ContentType: contentType,
    ContentDisposition: 'ATTACHMENT',
  };
}

/** Translate a Resend-style payload into the SESv2 SendEmail input. */
export function toSesInput(payload, { configurationSetName } = {}) {
  const utf8 = (value) => ({ Data: String(value ?? ''), Charset: 'UTF-8' });
  const headers = Object.entries(payload.headers ?? {}).map(([Name, Value]) => ({ Name, Value }));
  const attachments = (payload.attachments ?? []).map(toSesAttachment);
  return {
    FromEmailAddress: payload.from,
    Destination: { ToAddresses: [payload.to].flat() },
    ...(payload.replyTo ? { ReplyToAddresses: [payload.replyTo].flat() } : {}),
    ...(configurationSetName ? { ConfigurationSetName: configurationSetName } : {}),
    Content: {
      Simple: {
        Subject: utf8(payload.subject),
        Body: {
          ...(payload.html ? { Html: utf8(payload.html) } : {}),
          ...(payload.text ? { Text: utf8(payload.text) } : {}),
        },
        ...(headers.length > 0 ? { Headers: headers } : {}),
        ...(attachments.length > 0 ? { Attachments: attachments } : {}),
      },
    },
  };
}

function toErrorResult(error) {
  const wasAnswered = Boolean(error?.$metadata?.httpStatusCode);
  let name = SES_ERROR_NAMES.REJECTED;
  if (THROTTLE_ERROR_NAMES.has(error?.name)) name = SES_ERROR_NAMES.RATE_LIMITED;
  else if (!wasAnswered && error?.name !== 'CredentialsProviderError') name = SES_ERROR_NAMES.DELIVERY_UNKNOWN;
  return { data: null, error: { name, message: `${error?.name}: ${error?.message}` } };
}

/**
 * Build the SES client. `sesClient` is injectable so tests never open a socket.
 * With no explicit keys the SDK uses the server's own AWS role.
 */
export function createSesEmailClient({
  region, accessKeyId, secretAccessKey, configurationSetName, sesClient,
}) {
  const client = sesClient ?? new SESv2Client({
    region,
    maxAttempts: 1,
    requestHandler: { requestTimeout: REQUEST_TIMEOUT_MILLISECONDS },
    ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
  });
  return {
    emails: {
      send: async (payload) => {
        try {
          const response = await client.send(
            new SendEmailCommand(toSesInput(payload, { configurationSetName })),
          );
          return { data: { id: response?.MessageId ?? null }, error: null };
        } catch (error) {
          return toErrorResult(error);
        }
      },
    },
  };
}

export default createSesEmailClient;
