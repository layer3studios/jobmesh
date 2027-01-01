'use client';
// FILE: src/components/seeker/career/EmailCompanyModal.tsx
// A first email to the company about one job.
import { useEffect, useState } from 'react';
import { useAiTask } from '../../../hooks/seeker/useAiTask';
import type { CareerRequest } from '../../../hooks/seeker/useCareerRequest';
import type { IJob } from '../../../types';
import type { ColdEmail, EmailText } from '../../../types/career';
import { Button, Modal } from '../../ui';
import AiNote from './AiNote';
import CareerRequestView from './CareerRequestView';
import EmailEditor from './EmailEditor';
import RecipientNote from './RecipientNote';
import type { EmailFields } from './email-links';

interface Props {
  job: IJob;
  request: CareerRequest<ColdEmail>;
  isSent: boolean;
  isMarking: boolean;
  onMarkSent: () => void;
  onClose: () => void;
}

const toFields = ({ to, draft }: ColdEmail): EmailFields => ({ to: to ?? '', subject: draft.subject, body: draft.body });

function EmailContent({ job, email, onRetry, onOpened }: { job: IJob; email: ColdEmail; onRetry: () => void; onOpened: () => void }) {
  const [fields, setFields] = useState(() => toFields(email));
  const task = useAiTask<EmailText>(email.ai);
  useEffect(() => { setFields(toFields(email)); }, [email]);

  const aiText = task?.status === 'done' ? task.result : null;
  const isAiTextUsed = aiText !== null && fields.subject === aiText.subject && fields.body === aiText.body;

  return (
    <div className="ct-form">
      <EmailEditor fields={fields} onChange={setFields} onOpened={onOpened} recipientNote={<RecipientNote companyName={job.Company} email={email} />} />
      <AiNote status={task?.status} subject="a more personal version" onRetry={onRetry} />
      {aiText && !isAiTextUsed && (
        <div className="ct-box">
          <p className="ct-note">A more personal version is ready. It replaces the subject and the message above.</p>
          <div><Button variant="secondary" size="sm" onClick={() => setFields({ ...fields, subject: aiText.subject, body: aiText.body })}>Use it</Button></div>
        </div>
      )}
      <p className="ct-note">{email.remainingToday} {email.remainingToday === 1 ? 'draft' : 'drafts'} left today.</p>
    </div>
  );
}

export default function EmailCompanyModal({ job, request, isSent, isMarking, onMarkSent, onClose }: Props) {
  const [hasOpened, setHasOpened] = useState(false);
  return (
    <Modal
      isOpen onClose={onClose} title={`Email ${job.Company}`} size="lg" closeOnOverlayClick={false}
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          {request.state === 'ready' && (
            <Button variant={isSent ? 'success' : hasOpened ? 'primary' : 'secondary'} disabled={isSent} loading={isMarking} onClick={onMarkSent}>
              {isSent ? 'Marked as sent' : 'Mark as sent'}
            </Button>
          )}
        </>
      )}
    >
      <CareerRequestView request={request} loadingLabel="Writing a draft">
        {(email) => <EmailContent job={job} email={email} onRetry={request.start} onOpened={() => setHasOpened(true)} />}
      </CareerRequestView>
    </Modal>
  );
}
