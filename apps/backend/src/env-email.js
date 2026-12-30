// FILE: src/env-email.js
// Settings for the email provider choice, job alert emails and the links inside
// them. Kept apart from env.js, which is past the file length limit. Everything here
// is optional: with none of it set, email keeps working through Resend as before.

import { EMAIL_FROM_ADDRESS, FRONTEND_URL, JWT_SECRET } from './env.js';

// ─── Provider ─────────────────────────────────────────────────────
// 'resend' (default) or 'ses'. With no access keys the AWS SDK uses the server's
// own IAM role.
export const EMAIL_PROVIDER = (process.env.EMAIL_PROVIDER || 'resend').trim().toLowerCase();
export const AWS_SES_REGION = process.env.AWS_SES_REGION || '';
export const AWS_SES_ACCESS_KEY_ID = process.env.AWS_SES_ACCESS_KEY_ID || '';
export const AWS_SES_SECRET_ACCESS_KEY = process.env.AWS_SES_SECRET_ACCESS_KEY || '';
// The configuration set that publishes bounces and complaints to SNS.
export const AWS_SES_CONFIGURATION_SET = process.env.AWS_SES_CONFIGURATION_SET || '';
// The only SNS topic the SES webhook accepts. Unset: it refuses every message.
export const AWS_SES_SNS_TOPIC_ARN = process.env.AWS_SES_SNS_TOPIC_ARN || '';

// ─── Job alerts and reminders ─────────────────────────────────────
export const ALERT_EMAIL_FROM_ADDRESS = process.env.ALERT_EMAIL_FROM_ADDRESS || EMAIL_FROM_ADDRESS;
// Most alert and reminder emails sent in one UTC day, across all users. 0 sends none.
const parsedDailyCap = Number.parseInt(process.env.USER_EMAIL_DAILY_CAP ?? '', 10);
export const USER_EMAIL_DAILY_CAP = Number.isInteger(parsedDailyCap) && parsedDailyCap >= 0
  ? parsedDailyCap
  : 100;
// Bulk email law in several countries asks for a postal address in the footer.
export const EMAIL_POSTAL_ADDRESS = process.env.EMAIL_POSTAL_ADDRESS || '';

// Public origin of THIS server. Unsubscribe links must reach Express, not the
// website, because mail providers POST to them directly.
export const PUBLIC_API_URL = (process.env.PUBLIC_API_URL || FRONTEND_URL).replace(/\/$/, '');

// Signs unsubscribe links. Production should set it; changing it breaks the links in
// every email already sent.
export const EMAIL_LINK_SECRET = process.env.EMAIL_LINK_SECRET || JWT_SECRET || 'dev-email-link-secret';
