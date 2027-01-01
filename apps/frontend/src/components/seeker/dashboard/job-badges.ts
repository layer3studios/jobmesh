// FILE: src/components/seeker/dashboard/job-badges.ts
import type { IJob } from '../../../types';
import type { CompactBadge } from '../JobListItem';
import { OPPORTUNITY_TYPE_OPTIONS, labelOf } from './filter-options';
import { getAutoTags, roleBadgeStyle } from '../JobDetailPanel';

/** What the posting states in so many words. The title is its own sentence, as proof. */
function provenBadges(job: IJob): CompactBadge[] {
  const tone = { bg: 'var(--success-soft)', color: 'var(--success)' };
  const proof = (quote: string | null | undefined) => (quote ? `From the posting: “${quote}”` : undefined);
  const badges: CompactBadge[] = [];
  if (job.visaSponsorship === 'yes') badges.push({ key: 'visa', label: 'Visa sponsored', title: proof(job.visaSponsorshipQuote), ...tone });
  if (job.applyScope === 'worldwide') badges.push({ key: 'worldwide', label: 'Open worldwide', title: proof(job.applyQuote), ...tone });
  if (job.opportunityType && job.opportunityType !== 'job') {
    badges.push({ key: 'type', label: labelOf(OPPORTUNITY_TYPE_OPTIONS, job.opportunityType), ...tone });
  }
  if (job.entryLevel === 'yes') badges.push({ key: 'entry', label: 'Entry-level', title: proof(job.entryLevelQuote), ...tone });
  return badges;
}

/** Build the small set of badges shown on each job card in the list. */
export function compactJobBadges(job: IJob): CompactBadge[] {
  const auto = getAutoTags(job);
  const badges: CompactBadge[] = [];
  if (auto.urgency === 'Urgent') badges.push({ key: 'urgent', label: 'Urgent', bg: 'var(--danger-soft)', color: 'var(--danger)' });
  badges.push(...provenBadges(job));
  if (auto.roleCategory) {
    const tone = roleBadgeStyle(auto.roleCategory);
    badges.push({ key: 'role', label: auto.roleCategory, bg: tone.bg, color: tone.color });
  }
  if (auto.experienceBand) badges.push({ key: 'exp', label: auto.experienceBand, bg: 'var(--paper-2)', color: 'var(--ink-muted)' });
  for (const tech of (auto.techStack || []).slice(0, 2)) {
    badges.push({ key: `tech-${tech}`, label: tech, bg: 'var(--paper-2)', color: 'var(--ink-faint)' });
  }
  return badges.slice(0, 4);
}
