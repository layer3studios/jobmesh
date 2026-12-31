// FILE: src/services/email/templates/job-alert-template.js
// The job alert email: new matches for one saved search.

import { buildUnsubscribeUrl, UNSUBSCRIBE_SCOPES } from '../unsubscribe-token-helpers.js';
import { renderDigestHtml, renderDigestText } from './digest-email-layout-helpers.js';
import {
  buildDigestFooter, buildWebsiteUrl, describeStatedFacts, toJobItem, toSingleLine,
} from './job-item-helpers.js';

const pluralJobs = (count) => `${count} new ${count === 1 ? 'job' : 'jobs'}`;

/** jobs are the ones shown; totalNewCount is how many matched in all. */
export function buildJobAlertEmail({ alert, jobs, totalNewCount }) {
  const alertName = toSingleLine(alert.name, 80);
  const shownCount = jobs.length;
  const totalCount = Math.max(totalNewCount ?? shownCount, shownCount);
  const digest = {
    previewText: jobs.slice(0, 3).map((job) => toSingleLine(job.JobTitle, 60)).join(', '),
    headingText: `${pluralJobs(totalCount)} for ${alertName}`,
    introText: totalCount > shownCount
      ? `The newest ${shownCount} are below. The rest are on JobMesh.`
      : 'You have not been sent any of these before.',
    sections: [{ title: null, items: jobs.map((job) => toJobItem(job, describeStatedFacts(job))) }],
    button: { label: 'See all jobs', url: buildWebsiteUrl('/jobs') },
    ...buildDigestFooter({
      userId: alert.userId,
      reasonText: `You turned on the ${alert.frequency} job alert "${alertName}".`,
      narrowLink: {
        label: 'Turn off this alert',
        url: buildUnsubscribeUrl({ userId: alert.userId, scope: UNSUBSCRIBE_SCOPES.ALERT, alertId: alert._id }),
      },
    }),
  };
  return { subject: digest.headingText, html: renderDigestHtml(digest), text: renderDigestText(digest) };
}

export default buildJobAlertEmail;
