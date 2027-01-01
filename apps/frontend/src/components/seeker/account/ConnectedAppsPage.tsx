'use client';
// FILE: src/components/seeker/account/ConnectedAppsPage.tsx
// /account/apps: the guide is for everyone, the list needs an account.
import { useEffect } from 'react';
import { useSeeker } from '../../../context/seeker/SeekerContext';
import { BRAND } from '../../../theme/brand';
import SeekerWorkspace from '../SeekerWorkspace';
import { EdSection } from '../today/shared';
import AssistantGuide from './AssistantGuide';
import ConnectedApps from './ConnectedApps';

export default function ConnectedAppsPage() {
  const { currentUser } = useSeeker();
  useEffect(() => { document.title = `Use ${BRAND.appName} in Claude or ChatGPT · ${BRAND.appName}`; }, []);
  return (
    <SeekerWorkspace label="Connected apps" title={`Use ${BRAND.appName} in Claude or ChatGPT`} lede="Ask your assistant to search jobs, compare one with your resume, or save it for later.">
      <div className="ws-sections">
        <EdSection id="guide" number="01" kicker="Guide" title="Connect it once"><AssistantGuide /></EdSection>
        <EdSection id="connected" number="02" kicker="Your apps" title="What is connected" link={currentUser ? { label: 'Back to profile', to: '/profile' } : { label: 'Sign in', to: '/login' }}>
          {currentUser ? <ConnectedApps /> : <p className="ed__empty">Sign in to see and disconnect the apps that use your account.</p>}
        </EdSection>
      </div>
    </SeekerWorkspace>
  );
}
