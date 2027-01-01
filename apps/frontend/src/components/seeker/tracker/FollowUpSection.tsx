'use client';
// FILE: src/components/seeker/tracker/FollowUpSection.tsx
// When to follow up, a draft to send, and "I sent it".
import { useState } from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { requestFollowUpDraft } from '../../../api/tracker-api';
import { useCareerRequest } from '../../../hooks/seeker/useCareerRequest';
import type { EmailDraft } from '../../../types/career';
import type { TrackedApplication } from '../../../types/tracker';
import { Button } from '../../ui';
import CareerRequestView from '../career/CareerRequestView';
import EmailEditor from '../career/EmailEditor';
import RecipientNote from '../career/RecipientNote';
import { describeFollowUp } from './tracker-text';

interface Props {
  application: TrackedApplication;
  isSaving: boolean;
  onFollowedUp: () => void;
}

function FollowUpDraft({ companyName, email }: { companyName: string; email: EmailDraft }) {
  const [fields, setFields] = useState({ to: email.to ?? '', ...email.draft });
  return <EmailEditor fields={fields} onChange={setFields} onOpened={() => undefined} recipientNote={<RecipientNote companyName={companyName} email={email} />} />;
}

export default function FollowUpSection({ application, isSaving, onFollowedUp }: Props) {
  const request = useCareerRequest(() => requestFollowUpDraft(application.jobId));
  return (
    <div className="ct-form">
      <p className="ct-note">{describeFollowUp(application.followUp)} <Link href="/alerts#reminders">Get reminders by email</Link></p>
      <div className="ct-row__actions">
        {request.state === 'idle' && <Button variant="secondary" size="sm" iconLeft={<Mail size={13} />} onClick={request.start}>Write a follow-up</Button>}
        <Button variant="ghost" size="sm" loading={isSaving} onClick={onFollowedUp}>I followed up</Button>
      </div>
      {request.state !== 'idle' && (
        <CareerRequestView request={request} loadingLabel="Writing a follow-up">
          {(email) => <FollowUpDraft companyName={application.company} email={email} />}
        </CareerRequestView>
      )}
    </div>
  );
}
