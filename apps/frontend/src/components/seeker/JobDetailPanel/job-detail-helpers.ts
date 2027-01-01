// FILE: src/components/seeker/JobDetailPanel/job-detail-helpers.ts
// Pure helpers + shared CSS. Re-exported via the shim at ../JobDetailPanel.tsx
// so existing import sites keep working.

import type { CSSProperties } from 'react';
import type { IJob, IJobAutoTags } from '../../../types';

export function stripHtmlText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function buildSkillsRegex(skills: string[]): RegExp | null {
  if (!skills || skills.length === 0) return null;
  const escaped = skills
    .filter(s => s && s.trim().length >= 1)
    .map(s => s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return null;
  return new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
}

export function relTime(d: string | null): string | null {
  if (!d) return null;
  const t = new Date(d);
  if (isNaN(t.getTime())) return null;
  const diff = Math.floor((Date.now() - t.getTime()) / 86400000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return '1d ago';
  if (diff < 7) return `${diff}d ago`;
  if (diff < 30) return `${Math.floor(diff / 7)}w ago`;
  return `${Math.floor(diff / 30)}mo ago`;
}

export const DEFAULT_AUTO_TAGS: IJobAutoTags = {
  techStack: [], roleCategory: null, experienceBand: null, isEntryLevel: null,
  domain: [], urgency: null, education: null,
};

export function getAutoTags(job: IJob): IJobAutoTags {
  return job.autoTags ?? DEFAULT_AUTO_TAGS;
}

export function roleBadgeStyle(role: string | null): { bg: string; color: string } {
  if (!role) return { bg: 'var(--paper-2)', color: 'var(--ink-muted)' };
  const r = role.toLowerCase();
  if (r.includes('engineer') || r.includes('developer') || r.includes('dev')) return { bg: 'var(--info-soft)', color: 'var(--info)' };
  if (r.includes('design')) return { bg: 'var(--accent-soft)', color: 'var(--accent)' };
  if (r.includes('product')) return { bg: 'var(--warning-soft)', color: 'var(--warning)' };
  if (r.includes('data') || r.includes('analyst')) return { bg: 'var(--status-purple-bg)', color: 'var(--cat-indigo)' };
  if (r.includes('manag')) return { bg: 'var(--success-soft)', color: 'var(--success)' };
  if (r.includes('sales') || r.includes('account')) return { bg: 'var(--danger-soft)', color: 'var(--danger)' };
  return { bg: 'var(--paper-2)', color: 'var(--ink-muted)' };
}

export function inferWorkplace(job: IJob): string | null {
  const wt = (job.WorkplaceType || '').toLowerCase();
  if (wt === 'remote' || job.IsRemote) return 'Remote';
  if (wt === 'hybrid') return 'Hybrid';
  if (wt === 'on-site' || wt === 'onsite') return 'On-site';
  const loc = (job.Location || '').toLowerCase();
  if (loc.includes('remote')) return 'Remote';
  if (loc.includes('hybrid')) return 'Hybrid';
  return null;
}

/** "₹12L – ₹18L" from the numeric fields, or the listing's own salary text. */
export function salaryText(job: IJob): string | null {
  if (job.SalaryInfo) return job.SalaryInfo;
  if (!job.SalaryMin && !job.SalaryMax) return null;
  const inr = job.SalaryCurrency === 'INR';
  const fmt = (n: number) => inr && n >= 100000 ? `${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n);
  const curr = inr ? '₹' : job.SalaryCurrency === 'USD' ? '$' : job.SalaryCurrency ? `${job.SalaryCurrency} ` : '';
  const lo = job.SalaryMin ? `${curr}${fmt(job.SalaryMin)}` : null;
  const hi = job.SalaryMax ? `${curr}${fmt(job.SalaryMax)}` : null;
  const range = lo && hi ? `${lo} – ${hi}` : lo ?? hi ?? '';
  const per = job.SalaryInterval ? ` / ${job.SalaryInterval.toLowerCase().replace(/ly$/, '')}` : '';
  return range ? `${range}${per}` : null;
}

// Boilerplate detection — chunks that talk about company benefits / EEO
export const BOILERPLATE_REGEX = /\b(equal\s+opportunity|EEO|diversity|inclusion|benefits|perks|why\s+work|about\s+(us|the\s+company)|our\s+mission|our\s+values)/i;

export const metaPill: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 5,
  padding: '4px 10px', borderRadius: 999,
  background: 'transparent', color: 'var(--ink-muted)',
  border: '1px solid var(--border)',
  fontSize: '0.75rem', fontWeight: 500,
};

// Mono label — the board's "TECH STACK" / "COMPENSATION" section heads.
export const MONO = 'var(--font-jetbrains-mono), ui-monospace, monospace';
export const sectionLabel: CSSProperties = {
  fontFamily: MONO,
  fontSize: 11, fontWeight: 500, color: 'var(--ink-muted)',
  letterSpacing: '0.08em', textTransform: 'uppercase',
  marginBottom: 10,
};
