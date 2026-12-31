// FILE: src/models/seeker/seeker-feature-indexes.js
// Every index for alerts, reminders and the other seeker tools, in one call, so
// boot-indexes.js needs a single line for all of them. Idempotent.

import { ensureJobAlertIndexes } from './job-alert-model.js';
import { ensureUserEmailIndexes } from './user-email-model.js';
import { ensureUserEmailItemIndexes } from './user-email-item-model.js';
import { ensureUserEmailQuotaIndexes } from './user-email-quota-model.js';
import { ensureEmailPreferenceIndexes } from './email-preferences-model.js';
import { ensureAiTaskIndexes } from './ai-task-model.js';
import { ensureApplicationTrackerIndexes } from './application-tracker-model.js';
import { ensureDailyUsageIndexes } from './daily-usage-model.js';
import { ensureSavedAnswerIndexes } from './saved-answer-model.js';
import { ensureOauthClientIndexes } from './oauth-client-model.js';
import { ensureOauthGrantIndexes } from './oauth-grant-model.js';

export async function ensureSeekerFeatureIndexes() {
  await ensureJobAlertIndexes();
  await ensureUserEmailIndexes();
  await ensureUserEmailItemIndexes();
  await ensureUserEmailQuotaIndexes();
  await ensureEmailPreferenceIndexes();
  await ensureAiTaskIndexes();
  await ensureApplicationTrackerIndexes();
  await ensureDailyUsageIndexes();
  await ensureSavedAnswerIndexes();
  await ensureOauthClientIndexes();
  await ensureOauthGrantIndexes();
}
