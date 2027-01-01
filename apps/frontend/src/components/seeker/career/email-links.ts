// FILE: src/components/seeker/career/email-links.ts
// Links that open a finished email in Gmail or in the mail app. Built again on
// every edit. JobMesh itself never sends the email.
export interface EmailFields {
  to: string;
  subject: string;
  body: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isEmailAddress = (text: string): boolean => EMAIL_PATTERN.test(text.trim());

export function gmailUrl({ to, subject, body }: EmailFields): string {
  const query = new URLSearchParams({ view: 'cm', fs: '1', to: to.trim(), su: subject, body });
  return `https://mail.google.com/mail/?${query}`;
}

/** encodeURIComponent, because mail apps show the + that URLSearchParams writes for a space. */
export function mailtoUrl({ to, subject, body }: EmailFields): string {
  return `mailto:${encodeURIComponent(to.trim()).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
