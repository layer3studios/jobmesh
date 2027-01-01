'use client';
// FILE: src/components/seeker/common/LoadError.tsx
// The "this did not load" block, with the message and a way to try again.
import { RefreshCw } from 'lucide-react';
import { Button } from '../../ui';

export default function LoadError({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <div className="jb-error rise td-error" role="alert">
      <p className="jb-error__title">{title}</p>
      <p className="jb-error__body">{message}</p>
      <Button variant="secondary" size="sm" onClick={onRetry} iconLeft={<RefreshCw size={13} />}>Try again</Button>
    </div>
  );
}
