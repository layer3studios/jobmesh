// FILE: src/api/public/email-unsubscribe-routes.js
// The unsubscribe link in alert and reminder emails. No login: the signed token in
// the link is the permission.
//
// GET ONLY SHOWS A PAGE. Mail scanners open every link in an email, so a GET that
// unsubscribed would switch alerts off for people who never clicked. POST does the
// work: Gmail and Yahoo send it from their own button (RFC 8058), and the page's
// button sends the same request.

import { Router } from 'express';
import { asyncHandler } from '../../middleware/async-handler-middleware.js';
import { FRONTEND_URL } from '../../env.js';
import { escapeHtml } from '../../services/email/templates/email-layout-helpers.js';
import {
  readUnsubscribeToken as defaultReadToken, UNSUBSCRIBE_SCOPES,
} from '../../services/email/unsubscribe-token-helpers.js';
import { applyUnsubscribe as defaultApplyUnsubscribe } from '../../services/seeker/user-email/unsubscribe-service.js';

const DESCRIPTION_BY_SCOPE = Object.freeze({
  [UNSUBSCRIBE_SCOPES.ALERT]: 'this job alert',
  [UNSUBSCRIBE_SCOPES.REMINDERS]: 'reminder emails',
  [UNSUBSCRIBE_SCOPES.ALL]: 'all job alerts and reminder emails',
});

const PAGE_STYLE = 'body{font-family:system-ui,sans-serif;background:#f3f4f6;color:#1f2937;margin:0;padding:48px 16px}'
  + 'main{max-width:440px;margin:0 auto;background:#fff;padding:32px;border-radius:12px}h1{font-size:20px;margin:0 0 12px}'
  + 'p{line-height:1.5}button{background:#1f2937;color:#fff;border:0;border-radius:8px;padding:12px 20px;font-size:16px;cursor:pointer}'
  + 'a{color:#1a56db}';

function renderPage({ heading, message, hasConfirmButton = false }) {
  // The form has no action, so it posts back to the address it was opened from.
  const form = hasConfirmButton ? '<form method="post"><button type="submit">Unsubscribe</button></form>' : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">`
    + `<title>${escapeHtml(heading)}</title><style>${PAGE_STYLE}</style></head><body><main>`
    + `<h1>${escapeHtml(heading)}</h1><p>${escapeHtml(message)}</p>${form}`
    + `<p><a href="${escapeHtml(FRONTEND_URL)}">Go to JobMesh</a></p></main></body></html>`;
}

function sendPage(res, status, page) {
  res.status(status)
    .set('Cache-Control', 'no-store')
    // The token is in this page's address, so other sites must not see it. Not
    // "no-referrer": that makes the button's POST send "Origin: null", which CORS refuses.
    .set('Referrer-Policy', 'same-origin')
    .type('html')
    .send(renderPage(page));
}

const INVALID_LINK_PAGE = Object.freeze({
  heading: 'This link does not work',
  message: 'It may have been cut off by your email app. You can turn emails off in your JobMesh settings.',
});

/** Deps are injectable so the routes can be tested without a database. */
export function createEmailUnsubscribeRouter({
  readToken = defaultReadToken, applyUnsubscribe = defaultApplyUnsubscribe,
} = {}) {
  const router = Router();

  router.get('/unsubscribe', (req, res) => {
    const target = readToken(req.query.token);
    if (!target) return sendPage(res, 400, INVALID_LINK_PAGE);
    return sendPage(res, 200, {
      heading: 'Unsubscribe?',
      message: `You will stop getting ${DESCRIPTION_BY_SCOPE[target.scope]} from JobMesh.`,
      hasConfirmButton: true,
    });
  });

  router.post('/unsubscribe', asyncHandler(async (req, res) => {
    const target = readToken(req.query.token);
    if (!target) return sendPage(res, 400, INVALID_LINK_PAGE);
    await applyUnsubscribe(target);
    return sendPage(res, 200, {
      heading: 'You are unsubscribed',
      message: `You will no longer get ${DESCRIPTION_BY_SCOPE[target.scope]}. You can turn them on again in JobMesh.`,
    });
  }));

  return router;
}

export default createEmailUnsubscribeRouter;
