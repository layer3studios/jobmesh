// FILE: admin/flags/parts/flag-copy.ts
// Plain-language copy for each flag. `whenOff` states exactly what stops AND
// what keeps working — someone reaching for a kill switch during an incident
// needs to know the blast radius, not a restatement of the flag's name.

import type { FeatureFlagName } from '@/types/admin-feature-flags';

export interface FlagCopy {
  title: string;
  /** What the flag governs while it is on. */
  description: string;
  /** What turning it OFF actually does. Shown on the card and in the confirm. */
  whenOff: string;
  /** Confirm-modal title, used only when switching a flag off. */
  confirmTitle: string;
}

export const FLAG_COPY: Record<FeatureFlagName, FlagCopy> = {
  scraperCronEnabled: {
    title: 'Daily job scrape',
    description: 'The 06:00 scrape that pulls new jobs from every configured ATS.',
    whenOff: 'Pauses the daily scrape. Jobs already in the database stay live and searchable, but no new ones arrive and expired ones stop being cleaned up. A scrape started by hand still runs.',
    confirmTitle: 'Pause the daily job scrape?',
  },
  jdExtractionEnabled: {
    title: 'JD extraction',
    description: 'AI parsing of scraped job descriptions into structured requirements.',
    whenOff: 'Scraping keeps running and jobs still arrive; they just land without AI-parsed requirements. Unparsed jobs are picked up automatically once this is switched back on.',
    confirmTitle: 'Pause JD extraction?',
  },
  aiScoringEnabled: {
    title: 'Applicant scoring',
    description: 'AI scoring of applicant resumes against the posting.',
    whenOff: 'New applications are still accepted and queued for scoring, but nothing is scored until this is switched back on. No queued job is lost — the queue simply stops draining.',
    confirmTitle: 'Pause applicant scoring?',
  },
  publicApplyEnabled: {
    title: 'Public applications',
    description: 'Candidates submitting applications through public job pages.',
    whenOff: 'Candidates can still browse and read every job page, but submitting an application returns a "temporarily disabled" message. This is candidate-visible — use it only during an incident.',
    confirmTitle: 'Stop accepting applications?',
  },
  validatorCronEnabled: {
    title: 'Dead-job sweep',
    description: 'The 09:00 sweep that asks each ATS whether its jobs still exist, expires the ones that are gone, and re-opens any the scrape expired by mistake.',
    whenOff: 'Dead listings stay on the board until they are seen missing by a scrape, and jobs wrongly expired by a failed crawl are not re-opened. Nothing is deleted either way — pause this while an ATS is misbehaving, then switch it back on.',
    confirmTitle: 'Pause the dead-job sweep?',
  },
  postingDeadlineCronEnabled: {
    title: 'Posting deadlines',
    description: 'The 02:00 check that closes employer postings whose application deadline has passed, where the employer asked for that.',
    whenOff: 'Postings stay open after their deadline until someone closes them. Candidates still see the deadline. Nothing is deleted, and overdue postings are closed on the first night after this is switched back on.',
    confirmTitle: 'Pause closing postings on their deadline?',
  },
  autoArchiveCronEnabled: {
    title: 'Stale candidate archive',
    description: 'The 02:30 task that archives candidates with no activity, only for companies that set a limit. No email is sent.',
    whenOff: 'Inactive candidates stay on their boards. Companies that never set a limit are not affected either way.',
    confirmTitle: 'Pause archiving stale candidates?',
  },
  userEmailsEnabled: {
    title: 'Alert and reminder emails',
    description: 'Job alerts, closing-soon reminders and follow-up reminders, sent only to people who turned them on.',
    whenOff: 'No alert or reminder is sent. People can still create and change them, and overdue ones send one email, not several, once this is switched back on.',
    confirmTitle: 'Stop alert and reminder emails?',
  },
  mcpEnabled: {
    title: 'Claude and ChatGPT connector',
    description: 'The address that lets assistants search jobs, and use an account its owner connected.',
    whenOff: 'Connected assistants get an error until this is switched back on. Nobody is disconnected, and the website is not affected.',
    confirmTitle: 'Pause the connector?',
  },
  // Starts OFF: it cannot be undone.
  erasureCronEnabled: {
    title: 'Erasure requests',
    description: 'The 03:00 task that fulfils open data-erasure requests. It permanently deletes the personal data of everyone in the queue and cannot be undone.',
    whenOff: 'Erasure requests are still accepted, but wait until someone processes them by hand. Each has a legal deadline of 90 days.',
    confirmTitle: 'Pause automatic erasure?',
  },
  // Starts OFF: the hire half has not launched.
  employerSideEnabled: {
    title: 'Hire side',
    description: 'The whole employer half: the /hire pitch page, the "Post a job" and "Hire talent" doors, and the employer app at hire.jobmesh.in.',
    whenOff: 'Visitors see a seeker-only site. /hire and every employer page return 404, and no link to them is rendered anywhere. Nothing is deleted — every employer feature, job and account is untouched and comes straight back when this is switched on.',
    confirmTitle: 'Hide the hire side?',
  },
};

/** Order shown on the page: least to most candidate-visible. */
export const FLAG_ORDER: FeatureFlagName[] = [
  'scraperCronEnabled',
  'jdExtractionEnabled',
  'aiScoringEnabled',
  'validatorCronEnabled',
  'postingDeadlineCronEnabled',
  'autoArchiveCronEnabled',
  'userEmailsEnabled',
  'mcpEnabled',
  'erasureCronEnabled',
  'publicApplyEnabled',
  'employerSideEnabled',
];
