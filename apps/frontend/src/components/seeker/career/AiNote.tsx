// FILE: src/components/seeker/career/AiNote.tsx
// One line that says where the AI part stands. What came from fixed rules is
// already on the page, so nothing here ever blocks it.
import type { AiStatus } from '../../../types/career';
import { Spinner } from '../../ui';

interface Props {
  status: AiStatus | undefined;
  /** What is being made, as in "Working on better wording". */
  subject: string;
  onRetry: () => void;
}

export default function AiNote({ status, subject, onRetry }: Props) {
  if (!status || status === 'done' || status === 'not_needed') return null;
  return (
    <p className="ct-note" role="status">
      {status === 'queued' && <><Spinner size={12} /> Working on {subject}. This can take a minute.</>}
      {status === 'failed' && <>The AI did not finish {subject}. <button type="button" className="ct-button-link" onClick={onRetry}>Try again</button></>}
      {status === 'unavailable' && 'AI is off right now. What you see comes from fixed rules.'}
      {status === 'limit_reached' && 'You have used today’s AI help. What you see comes from fixed rules. More tomorrow.'}
    </p>
  );
}
