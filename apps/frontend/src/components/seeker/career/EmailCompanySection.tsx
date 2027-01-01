'use client';
// FILE: src/components/seeker/career/EmailCompanySection.tsx
// "Email this company". The draft is kept while the job is open, because each
// new one counts towards ten a day.
import { useState } from 'react';
import { Mail } from 'lucide-react';
import { requestColdEmail } from '../../../api/career-api';
import { errorMessage } from '../../../api/seeker-request';
import { markFollowedUp } from '../../../api/tracker-api';
import { useSeeker } from '../../../context/seeker/SeekerContext';
import { useCareerRequest } from '../../../hooks/seeker/useCareerRequest';
import type { IJob } from '../../../types';
import { Button, useToast } from '../../ui';
import EmailCompanyModal from './EmailCompanyModal';

export default function EmailCompanySection({ job }: { job: IJob }) {
  const { appliedJobIds, toggleApplied } = useSeeker();
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [isMarking, setIsMarking] = useState(false);
  const request = useCareerRequest(() => requestColdEmail(job._id));

  const handleOpen = () => {
    setIsOpen(true);
    if (request.state === 'idle') request.start();
  };

  /** A first email is an application; for a job already applied to it is a follow-up. */
  const handleMarkSent = async () => {
    setIsMarking(true);
    try {
      const wasApplied = appliedJobIds.has(job._id);
      if (wasApplied) await markFollowedUp(job._id);
      else await toggleApplied(job._id);
      setIsSent(true);
      showToast('success', wasApplied ? 'Saved as a follow-up in your pipeline' : 'Added to your pipeline as applied');
    } catch (failure) {
      showToast('error', errorMessage(failure));
    } finally {
      setIsMarking(false);
    }
  };

  return (
    <div className="ct-form">
      <p className="ct-note">Get a short draft from your resume, change it, and send it from your own email.</p>
      <div><Button variant="secondary" size="sm" iconLeft={<Mail size={13} />} onClick={handleOpen}>{request.state === 'ready' ? 'Open my draft' : 'Write a draft'}</Button></div>
      {isOpen && (
        <EmailCompanyModal job={job} request={request} isSent={isSent} isMarking={isMarking} onMarkSent={handleMarkSent} onClose={() => setIsOpen(false)} />
      )}
    </div>
  );
}
