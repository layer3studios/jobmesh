'use client';
// FILE: src/components/seeker/career/FixesModal.tsx
// Suggested fixes for one job: what to bring forward, and weak resume lines with
// better wording. Nothing is changed for the user; they copy what they like.
import { useEffect } from 'react';
import { requestResumeFixes, requestSuggestions } from '../../../api/career-api';
import { useAiTask } from '../../../hooks/seeker/useAiTask';
import { useCareerRequest } from '../../../hooks/seeker/useCareerRequest';
import type { IJob } from '../../../types';
import type { JobSuggestions, ResumeFixes } from '../../../types/career';
import { Button, Modal } from '../../ui';
import AiNote from './AiNote';
import CareerRequestView from './CareerRequestView';
import ResumeLineRow from './ResumeLineRow';

interface Fixes { suggestions: JobSuggestions; resumeFixes: ResumeFixes }

const loadFixes = async (jobId: string): Promise<Fixes> => {
  const [suggestions, resumeFixes] = await Promise.all([requestSuggestions(jobId), requestResumeFixes()]);
  return { suggestions, resumeFixes };
};

function FixesContent({ fixes, missingSkills, onRetry }: { fixes: Fixes; missingSkills: string[]; onRetry: () => void }) {
  const suggestionTask = useAiTask(fixes.suggestions.ai);
  const rewriteTask = useAiTask(fixes.resumeFixes.ai);
  const rewrites = new Map(rewriteTask?.result?.rewrites.map((rewrite) => [rewrite.lineId, rewrite.suggestedText]));
  const { lines } = fixes.resumeFixes;

  return (
    <div className="ct-form" style={{ gap: 26 }}>
      <section>
        <p className="jb-section__label">For this job</p>
        {missingSkills.length > 0 && (
          <p className="ct-row__text">The job names {missingSkills.join(', ')}, and your resume does not. Add the ones you have really used, with where you used them. Leave out the rest.</p>
        )}
        <ul className="ct-list">
          {suggestionTask?.result?.suggestions.map(({ action, reason }) => (
            <li key={action} className="ct-row"><div className="ct-row__main"><p className="ct-row__title">{action}</p><p className="ct-row__text">{reason}</p></div></li>
          ))}
        </ul>
        <AiNote status={suggestionTask?.status} subject="suggestions for this job" onRetry={onRetry} />
      </section>
      <section>
        <p className="jb-section__label">Lines to make stronger</p>
        {lines.length === 0 ? <p className="ct-note">We found no weak lines in your resume.</p> : (
          <ul className="ct-list">{lines.map((line) => <ResumeLineRow key={line.lineId} line={line} suggestedText={rewrites.get(line.lineId)} />)}</ul>
        )}
        <AiNote status={rewriteTask?.status} subject="better wording" onRetry={onRetry} />
        {Boolean(rewriteTask?.result?.rejectedCount) && (
          <p className="ct-note">We threw away {rewriteTask?.result?.rejectedCount} of the AI’s lines, because they added facts your resume does not state.</p>
        )}
      </section>
    </div>
  );
}

export default function FixesModal({ job, missingSkills, onClose }: { job: IJob; missingSkills: string[]; onClose: () => void }) {
  const request = useCareerRequest(() => loadFixes(job._id));
  const { start } = request;
  useEffect(() => { start(); }, [start]);

  return (
    <Modal
      isOpen onClose={onClose} title="Suggested fixes" size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button as="a" href="/profile">Edit my profile</Button></>}
    >
      <CareerRequestView request={request} loadingLabel="Reading your resume">
        {(fixes) => <FixesContent fixes={fixes} missingSkills={missingSkills} onRetry={start} />}
      </CareerRequestView>
    </Modal>
  );
}
