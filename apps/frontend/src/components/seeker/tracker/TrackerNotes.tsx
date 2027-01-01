'use client';
// FILE: src/components/seeker/tracker/TrackerNotes.tsx
import { useState } from 'react';
import { Button, Textarea } from '../../ui';

const MAXIMUM_NOTES_LENGTH = 5000;

interface Props {
  savedNotes: string;
  isSaving: boolean;
  onSave: (notes: string) => void;
}

export default function TrackerNotes({ savedNotes, isSaving, onSave }: Props) {
  const [notes, setNotes] = useState(savedNotes);
  return (
    <div className="ct-form">
      <Textarea
        aria-label="Notes" rows={4} maxLength={MAXIMUM_NOTES_LENGTH} value={notes} placeholder="Who you spoke to, what they asked, what comes next…"
        onChange={(event) => setNotes(event.target.value)}
      />
      <div><Button size="sm" variant="secondary" loading={isSaving} disabled={notes === savedNotes} onClick={() => onSave(notes)}>Save notes</Button></div>
    </div>
  );
}
