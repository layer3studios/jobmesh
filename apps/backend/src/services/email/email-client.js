// FILE: src/services/email/email-client.js
// Process-wide singleton for the outbound email client, same shape as
// gemma-runtime.js: lazily built, memoized, and null when nothing is configured. A
// missing key is a normal, logged, non-throwing condition — the server boots fine
// without email, exactly like Gemma with no keys.
//
// EMAIL_PROVIDER chooses Resend (the default) or Amazon SES. Both are wrapped by the
// suppression guard, so an address that bounced or complained is never emailed.

import { Resend } from 'resend';
import {
  EMAIL_PROVIDER, AWS_SES_REGION, AWS_SES_ACCESS_KEY_ID,
  AWS_SES_SECRET_ACCESS_KEY, AWS_SES_CONFIGURATION_SET,
} from '../../env-email.js';
import { RESEND_API_KEY } from '../../env.js';
import { createSesEmailClient } from './ses-client.js';
import { withSuppressionGuard } from './suppression-guard.js';

export const EMAIL_PROVIDERS = Object.freeze({ RESEND: 'resend', SES: 'ses' });

let emailClient = null;
let initialized = false;

/** Build the client for one configuration, or null when it is incomplete. */
export function buildEmailClient({
  provider = EMAIL_PROVIDER, resendApiKey = RESEND_API_KEY, sesRegion = AWS_SES_REGION,
} = {}) {
  if (provider === EMAIL_PROVIDERS.SES) {
    if (!sesRegion) {
      console.log('[email] EMAIL_PROVIDER=ses but AWS_SES_REGION is empty — outbound email disabled');
      return null;
    }
    console.log('[email] Amazon SES client initialized');
    return createSesEmailClient({
      region: sesRegion,
      accessKeyId: AWS_SES_ACCESS_KEY_ID,
      secretAccessKey: AWS_SES_SECRET_ACCESS_KEY,
      configurationSetName: AWS_SES_CONFIGURATION_SET,
    });
  }
  if (provider !== EMAIL_PROVIDERS.RESEND) {
    console.warn(`[email] Unknown EMAIL_PROVIDER "${provider}" — outbound email disabled`);
    return null;
  }
  if (!resendApiKey) {
    console.log('[email] No RESEND_API_KEY configured — outbound email disabled');
    return null;
  }
  console.log('[email] Resend client initialized');
  return new Resend(resendApiKey);
}

/** The memoized, suppression-checked client, or null when email is not configured. */
export function getEmailClient() {
  if (initialized) return emailClient;
  initialized = true;
  const client = buildEmailClient();
  emailClient = client ? withSuppressionGuard(client) : null;
  return emailClient;
}
