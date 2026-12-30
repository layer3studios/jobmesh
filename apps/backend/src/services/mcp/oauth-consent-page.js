// FILE: src/services/mcp/oauth-consent-page.js
// The two small pages of the connect flow: "sign in first" and "allow this app?".
// Rendered here because the flow must work without any frontend release.

import { FRONTEND_URL } from '../../env.js';
import { escapeHtml } from '../email/templates/email-layout-helpers.js';
import { SCOPE_DESCRIPTIONS } from './mcp-settings.js';

const PAGE_STYLE = 'body{font-family:system-ui,sans-serif;background:#f3f4f6;color:#1f2937;margin:0;padding:48px 16px}'
  + 'main{max-width:460px;margin:0 auto;background:#fff;padding:32px;border-radius:12px}h1{font-size:20px;margin:0 0 12px}'
  + 'p,li{line-height:1.5}form{display:flex;gap:12px;margin-top:24px}'
  + 'button,.button{border:1px solid #1f2937;border-radius:8px;padding:12px 20px;font-size:16px;cursor:pointer;background:#fff;color:#1f2937;text-decoration:none;display:inline-block}'
  + '.primary{background:#1f2937;color:#fff}.note{color:#4b5563;font-size:14px}';

function sendPage(res, status, heading, content) {
  res.status(status).set({
    'Cache-Control': 'no-store',
    // Not "no-referrer": the form's POST would then carry "Origin: null".
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY', // nobody may place this page under a hidden click
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  }).type('html').send('<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
    + `<title>${escapeHtml(heading)}</title><style>${PAGE_STYLE}</style></head><body><main>`
    + `<h1>${escapeHtml(heading)}</h1>${content}</main></body></html>`);
}

export function sendSignInPage(res, continueUrl) {
  const loginUrl = `${FRONTEND_URL.replace(/\/$/, '')}/login`;
  sendPage(res, 200, 'Sign in to JobMesh first',
    '<p>Open JobMesh in a new tab, sign in, then come back here.</p>'
    + `<p><a class="button primary" href="${escapeHtml(loginUrl)}" target="_blank" rel="noopener">Sign in</a> `
    + `<a class="button" href="${escapeHtml(continueUrl)}">I have signed in</a></p>`);
}

/** The app chose its own name, so the address it sends people to is shown as well. */
export function sendConsentPage(res, { clientName, redirectUri, scopes, userEmail, consentToken }) {
  const scopeItems = scopes.map((scope) => `<li>${escapeHtml(SCOPE_DESCRIPTIONS[scope])}</li>`).join('');
  sendPage(res, 200, `Connect ${clientName} to JobMesh?`,
    `<p>You are signed in as ${escapeHtml(userEmail)}. This app will be able to:</p><ul>${scopeItems}</ul>`
    + `<p>You will be sent back to <strong>${escapeHtml(new URL(redirectUri).host)}</strong>.</p>`
    + '<p class="note">Continue only if you started this yourself. The app cannot see your password or apply to jobs for you.</p>'
    + `<form method="post"><input type="hidden" name="consent_token" value="${escapeHtml(consentToken)}">`
    + '<button class="primary" name="decision" value="allow">Allow</button>'
    + '<button name="decision" value="deny">Cancel</button></form>');
}

/** For requests that must not be redirected, because their address cannot be trusted. */
export function sendErrorPage(res, message) {
  sendPage(res, 400, 'This connection cannot be made', `<p>${escapeHtml(message)}</p>`);
}
