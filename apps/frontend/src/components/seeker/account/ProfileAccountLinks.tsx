// FILE: src/components/seeker/account/ProfileAccountLinks.tsx
// The account pages, linked from the bottom of the profile.
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { EdSection } from '../today/shared';

const ACCOUNT_PAGES = [
  { href: '/account/answers', title: 'Saved answers', text: 'Answers to common application questions, ready to copy.' },
  { href: '/account/apps', title: 'Connected apps', text: 'Use JobMesh in Claude or ChatGPT, and see what has access.' },
  { href: '/account/privacy', title: 'Privacy and account', text: 'Your consents, your data, and deleting your account.' },
];

export default function ProfileAccountLinks() {
  return (
    <div style={{ marginTop: 48 }}>
      <EdSection id="account" number="→" kicker="Account" title="More of your account">
        <ul className="ct-list">
          {ACCOUNT_PAGES.map(({ href, title, text }) => (
            <li key={href} className="ct-row" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
              <div className="ct-row__main"><h3 className="ct-row__title"><Link href={href}>{title}</Link></h3><p className="ct-row__text">{text}</p></div>
              <ArrowRight size={14} aria-hidden style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
            </li>
          ))}
        </ul>
      </EdSection>
    </div>
  );
}
