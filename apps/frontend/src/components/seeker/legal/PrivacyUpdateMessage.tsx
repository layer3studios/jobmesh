'use client';
// FILE: src/components/seeker/legal/PrivacyUpdateMessage.tsx
// "We updated our privacy notice": one line for signed-in people, until they close
// it or open the notice. Guests have agreed to nothing earlier, so they never see it.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { NOTICE_UPDATED_ON } from '../../shared/consent-copy';

const SEEN_STORAGE_KEY = 'jm-privacy-notice-seen';

function readSeenDate(): string | null {
  try { return localStorage.getItem(SEEN_STORAGE_KEY); } catch { return NOTICE_UPDATED_ON; }
}

export default function PrivacyUpdateMessage() {
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => { setIsVisible(readSeenDate() !== NOTICE_UPDATED_ON); }, []);

  const handleClose = () => {
    setIsVisible(false);
    try { localStorage.setItem(SEEN_STORAGE_KEY, NOTICE_UPDATED_ON); } catch { /* Private mode: it may show again. */ }
  };

  if (!isVisible) return null;
  return (
    <div role="region" aria-label="Privacy notice update" className="ct-update">
      <p className="ct-note">We updated our privacy notice: it now covers alerts, tracking and connected apps. <Link href="/legal/privacy" onClick={handleClose}>Read it</Link></p>
      <button type="button" className="ct-update__close" onClick={handleClose} aria-label="Close this message"><X size={15} /></button>
    </div>
  );
}
