'use client';
// FILE: src/components/seeker/common/CopyButton.tsx
import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button, useToast } from '../../ui';

const COPIED_SHOWN_MILLISECONDS = 1800;

export default function CopyButton({ text, label }: { text: string; label: string }) {
  const { showToast } = useToast();
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), COPIED_SHOWN_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch { showToast('error', 'Your browser did not allow copying. Select the text and copy it yourself.'); }
  };

  return (
    <Button variant="ghost" size="sm" onClick={handleCopy} iconLeft={isCopied ? <Check size={13} /> : <Copy size={13} />}>
      {isCopied ? 'Copied' : label}
    </Button>
  );
}
