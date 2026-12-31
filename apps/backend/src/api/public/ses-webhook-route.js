// FILE: src/api/public/ses-webhook-route.js
// POST /api/public/webhooks/ses: Amazon SES bounces, complaints and deliveries,
// delivered by SNS. SNS posts JSON labelled text/plain, so the global express.json
// leaves the body alone and this router reads it as text.
//
// An unverified message is refused with 403. A verified one that we fail to process
// answers 500, because SNS retries and a lost complaint must not stay lost.

import express, { Router } from 'express';
import { AWS_SES_SNS_TOPIC_ARN } from '../../env-email.js';
import {
  verifySnsMessage as defaultVerifySnsMessage, isSnsUrl, SNS_MESSAGE_TYPES,
} from '../../services/email/sns-message-verifier.js';
import { handleSesEvent as defaultHandleSesEvent } from '../../services/email/email-feedback-service.js';

const CONFIRMATION_TIMEOUT_MILLISECONDS = 5000;

async function defaultConfirmSubscription(subscribeUrl) {
  const response = await fetch(subscribeUrl, {
    redirect: 'error', signal: AbortSignal.timeout(CONFIRMATION_TIMEOUT_MILLISECONDS),
  });
  if (!response.ok) throw new Error(`SNS confirmation answered ${response.status}`);
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

/** Deps are injectable so the route can be tested without AWS or a database. */
export function createSesWebhookRouter({
  topicArn = AWS_SES_SNS_TOPIC_ARN,
  verifySnsMessage = defaultVerifySnsMessage,
  handleSesEvent = defaultHandleSesEvent,
  confirmSubscription = defaultConfirmSubscription,
} = {}) {
  const router = Router();

  router.post('/', express.text({ type: () => true, limit: '1mb' }), async (req, res) => {
    if (!topicArn) {
      return res.status(503).json({ error: 'Webhook not configured', code: 'WEBHOOK_NOT_CONFIGURED' });
    }
    const message = typeof req.body === 'string' ? parseJson(req.body) : req.body;
    try {
      if (!(await verifySnsMessage(message, { topicArn }))) {
        return res.status(403).json({ error: 'Invalid signature', code: 'INVALID_SIGNATURE' });
      }
      if (message.Type === SNS_MESSAGE_TYPES.SUBSCRIPTION_CONFIRMATION && isSnsUrl(message.SubscribeURL)) {
        await confirmSubscription(message.SubscribeURL);
        console.log('[ses-webhook] SNS subscription confirmed');
      } else if (message.Type === SNS_MESSAGE_TYPES.NOTIFICATION) {
        // A test notification is plain words rather than JSON; there is nothing to do.
        const sesEvent = parseJson(message.Message);
        if (sesEvent) await handleSesEvent(sesEvent);
      }
      return res.status(200).json({ received: true });
    } catch (error) {
      console.warn(`[ses-webhook] event not processed, SNS will retry: ${error.message}`);
      return res.status(500).json({ error: 'Event not processed', code: 'WEBHOOK_FAILED' });
    }
  });

  return router;
}

export default createSesWebhookRouter;
