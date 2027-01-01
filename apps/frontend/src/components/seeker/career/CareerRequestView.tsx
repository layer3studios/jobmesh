'use client';
// FILE: src/components/seeker/career/CareerRequestView.tsx
// Draws every state of a resume tool, and hands the finished answer to children.
import { useEffect, type ReactNode } from 'react';
import { FileText } from 'lucide-react';
import type { CareerRequest } from '../../../hooks/seeker/useCareerRequest';
import ConsentGate from '../../shared/ConsentGate';
import { Button, EmptyState } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';

const DATA_ITEMS = ['your skills, experience, projects and education', 'the text of the job'];

/** Mounted by the consent card once the user has agreed. */
function StartNow({ start }: { start: () => void }) {
  useEffect(() => { start(); }, [start]);
  return <ListSkeleton rowCount={3} />;
}

interface Props<Value> {
  request: CareerRequest<Value>;
  loadingLabel: string;
  children: (value: Value) => ReactNode;
}

export default function CareerRequestView<Value>({ request, loadingLabel, children }: Props<Value>) {
  const { state, value, message, start } = request;
  if (state === 'needs_consent') {
    return (
      <ConsentGate
        purpose="resume_parsing" dataItems={DATA_ITEMS} crossBorderTransfer title="Use your resume with this tool"
        description="This tool reads your saved resume to write for you. You can withdraw your consent at any time under Privacy."
      >
        <StartNow start={start} />
      </ConsentGate>
    );
  }
  if (state === 'needs_resume') {
    return (
      <EmptyState
        icon={<FileText size={28} />} title="Add your resume first" body="This tool works from your resume. Upload a PDF or fill in your profile."
        action={<Button as="a" href="/resume">Add my resume</Button>}
      />
    );
  }
  if (state === 'failed') return <LoadError title="This did not work" message={message ?? ''} onRetry={start} />;
  if (state !== 'ready' || value === null) return <ListSkeleton rowCount={3} label={loadingLabel} />;
  return <>{children(value)}</>;
}
