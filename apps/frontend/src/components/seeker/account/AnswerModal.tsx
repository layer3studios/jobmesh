'use client';
// FILE: src/components/seeker/account/AnswerModal.tsx
// Write or change one answer. A common question is fixed; an own question is typed.
import { useState } from 'react';
import { errorMessage } from '../../../api/seeker-request';
import { Alert, Button, Input, Modal, Textarea } from '../../ui';

const MAXIMUM_QUESTION_LENGTH = 300;
const MAXIMUM_ANSWER_LENGTH = 4000;

export interface AnswerDraft { answerKey: string | null; question: string; answer: string }

interface Props {
  initialDraft: AnswerDraft;
  onSave: (draft: AnswerDraft) => Promise<void>;
  onClose: () => void;
}

export default function AnswerModal({ initialDraft, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(initialDraft);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const canSave = Boolean(draft.question.trim() && draft.answer.trim());

  const handleSave = async () => {
    setIsSaving(true);
    setError('');
    try { await onSave(draft); } catch (failure) { setError(errorMessage(failure)); setIsSaving(false); }
  };

  return (
    <Modal
      isOpen title={initialDraft.answer ? 'Change answer' : 'Save an answer'} onClose={() => { if (!isSaving) onClose(); }} closeOnOverlayClick={false}
      footer={<><Button variant="ghost" disabled={isSaving} onClick={onClose}>Cancel</Button><Button loading={isSaving} disabled={!canSave} onClick={handleSave}>Save</Button></>}
    >
      <div className="ct-form">
        {draft.answerKey ? <p className="ct-row__title">{draft.question}</p> : (
          <Input label="Question" value={draft.question} maxLength={MAXIMUM_QUESTION_LENGTH} onChange={(event) => setDraft({ ...draft, question: event.target.value })} />
        )}
        <Textarea label="Your answer" rows={5} value={draft.answer} maxLength={MAXIMUM_ANSWER_LENGTH} onChange={(event) => setDraft({ ...draft, answer: event.target.value })} />
        {error && <Alert type="error">{error}</Alert>}
      </div>
    </Modal>
  );
}
