// FILE: src/services/email/templates/reminder-template.js
// The reminder email: saved jobs about to close, and applications due a follow-up.
// One email carries both, so a user never gets two reminders on one morning.

import { DateTime } from 'luxon';
import { buildUnsubscribeUrl, UNSUBSCRIBE_SCOPES } from '../unsubscribe-token-helpers.js';
import { renderDigestHtml, renderDigestText } from './digest-email-layout-helpers.js';
import {
  buildDigestFooter, buildJobUrl, buildWebsiteUrl, formatClosingDay, toJobItem, toSingleLine,
} from './job-item-helpers.js';

const formatDay = (date, timezoneId) => DateTime.fromJSDate(new Date(date), { zone: timezoneId }).toFormat('cccc, d LLLL');

const plural = (count, singular, many) => `${count} ${count === 1 ? singular : many}`;

function buildSubject(closingCount, followUpCount) {
  const parts = [];
  if (closingCount > 0) parts.push(`${plural(closingCount, 'saved job closes', 'saved jobs close')} soon`);
  if (followUpCount > 0) parts.push(`${plural(followUpCount, 'application is', 'applications are')} due a follow-up`);
  return parts.join(', ');
}

/**
 * closingJobs: [{ job, closesAt }].
 * followUps: [{ jobId, jobTitle, company, appliedAt }].
 */
export function buildReminderEmail({ userId, timezoneId, closingJobs, followUps }) {
  const subject = buildSubject(closingJobs.length, followUps.length);
  const digest = {
    previewText: 'A short list for today.',
    headingText: subject,
    introText: null,
    sections: [
      {
        title: 'Closing soon',
        items: closingJobs.map(({ job, closesAt }) => toJobItem(job, `Last day to apply: ${formatClosingDay(closesAt)}`)),
      },
      {
        title: 'Follow up',
        items: followUps.map((followUp) => ({
          title: toSingleLine(followUp.jobTitle) || 'Your application',
          url: buildJobUrl(followUp.jobId),
          detailLines: [toSingleLine(followUp.company, 80), `You applied on ${formatDay(followUp.appliedAt, timezoneId)}`],
        })),
      },
    ],
    button: { label: 'Open my applications', url: buildWebsiteUrl('/progress') },
    ...buildDigestFooter({
      userId,
      reasonText: 'You turned on reminder emails.',
      narrowLink: {
        label: 'Turn off reminders',
        url: buildUnsubscribeUrl({ userId, scope: UNSUBSCRIBE_SCOPES.REMINDERS }),
      },
    }),
  };
  return { subject, html: renderDigestHtml(digest), text: renderDigestText(digest) };
}

export default buildReminderEmail;
