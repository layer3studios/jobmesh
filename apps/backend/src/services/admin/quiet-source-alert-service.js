// FILE: src/services/admin/quiet-source-alert-service.js
// After each scrape, emails the admins when a source has gone quiet: it read no
// board successfully, or it has found no new job for two days. Either way the
// scrape itself still "succeeds", which is how a dead source can go unnoticed
// for a month.
//
// NEVER THROWS, and never sends unless alerts are switched on with recipients:
// the scrape that calls this must finish whatever state email is in.

import { findScrapeRuns } from '../../models/admin/scrape-run-model.js';
import {
  getAlertSettings, getSourceAlertTimes, markSourceAlertsSent,
} from '../../models/admin/alert-settings-model.js';
import { sendTransactionalEmail } from '../email/send-email-service.js';

const MILLISECONDS_PER_HOUR = 3_600_000;
const QUIET_AFTER_HOURS = 48;
/** Two runs in one morning are not two days of silence. */
const MINIMUM_HISTORY_HOURS = 20;
/** Scrapes are daily, so anything under a day would repeat every morning. */
const COOLDOWN_HOURS = 72;
const RUNS_PER_SOURCE = 20;

const hoursBetween = (earlier, later) => (new Date(later).getTime() - new Date(earlier).getTime()) / MILLISECONDS_PER_HOUR;

/**
 * Why a source counts as quiet, or null. `runs` are its own, newest first.
 * Rows written before boardsRead was recorded are never read as "no boards".
 */
export function findQuietReason(runs, now) {
  const [latestRun] = runs;
  if (!latestRun) return null;
  if (latestRun.boardsRead === 0) {
    return `read no boards successfully${latestRun.errorMessage ? ` (${latestRun.errorMessage})` : ''}`;
  }
  const recentRuns = runs.filter((run) => hoursBetween(run.startedAt, now) <= QUIET_AFTER_HOURS);
  if (recentRuns.length === 0) return null;
  const hasEnoughHistory = hoursBetween(recentRuns.at(-1).startedAt, latestRun.startedAt) >= MINIMUM_HISTORY_HOURS;
  const hasFoundNothing = recentRuns.every((run) => run.newJobs === 0);
  return hasEnoughHistory && hasFoundNothing ? 'found no new jobs for two days' : null;
}

function buildEmail(quietSources, now) {
  const text = [
    'These job sources need a look:',
    '',
    ...quietSources.map(({ siteName, reason }) => `- ${siteName}: ${reason}`),
    '',
    'The other sources were scraped as usual. See Scraper Health in the admin panel for the run history.',
    `No further alert will be sent for these sources for ${COOLDOWN_HOURS / 24} days.`,
  ].join('\n');
  const escapedText = text.replace(/[<>&]/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[character]));
  return {
    subject: `[JobMesh] ${quietSources.length} quiet job source${quietSources.length === 1 ? '' : 's'} — ${now.toISOString().slice(0, 10)}`,
    text,
    html: `<pre style="font:14px/1.5 ui-monospace,monospace;white-space:pre-wrap">${escapedText}</pre>`,
  };
}

/** Check every source and alert once. Resolves to { sent, reason?, siteNames? }. */
export async function alertOnQuietSources(siteNames, deps = {}) {
  const {
    getSettings = getAlertSettings,
    getAlertTimes = getSourceAlertTimes,
    findRuns = findScrapeRuns,
    sendEmail = sendTransactionalEmail,
    markSent = markSourceAlertsSent,
    now = new Date(),
  } = deps;

  try {
    const settings = await getSettings();
    if (!settings.alertsEnabled) return { sent: false, reason: 'alerts_disabled' };
    if (settings.alertEmails.length === 0) return { sent: false, reason: 'no_recipients' };

    const alertTimes = await getAlertTimes();
    const quietSources = [];
    for (const siteName of siteNames) {
      const lastAlertAt = alertTimes[siteName];
      if (lastAlertAt && hoursBetween(lastAlertAt, now) < COOLDOWN_HOURS) continue;
      const reason = findQuietReason(await findRuns({ siteName, limit: RUNS_PER_SOURCE }), now);
      if (reason) quietSources.push({ siteName, reason });
    }
    if (quietSources.length === 0) return { sent: false, reason: 'nothing_quiet' };

    // One message each: the email service takes a single address per send.
    const email = buildEmail(quietSources, now);
    let sentCount = 0;
    for (const alertEmail of settings.alertEmails) {
      const result = await sendEmail({ to: alertEmail, ...email });
      if (result?.sent) sentCount += 1;
    }
    // Nothing went out, so the cooldown must not start: try again next run.
    if (sentCount === 0) return { sent: false, reason: 'email_not_sent' };

    const quietSiteNames = quietSources.map(({ siteName }) => siteName);
    await markSent(quietSiteNames, now);
    return { sent: true, siteNames: quietSiteNames };
  } catch (error) {
    console.warn(`[quiet-source-alert] check failed: ${error.message}`);
    return { sent: false, reason: 'error' };
  }
}

export default alertOnQuietSources;
