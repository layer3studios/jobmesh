'use client';
// FILE: src/components/seeker/account/SavedAnswersPage.tsx
// /account/answers: answers to the questions most application forms ask.
import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteSavedAnswer, fetchSavedAnswers, saveAnswer } from '../../../api/seeker-account-api';
import { errorMessage } from '../../../api/seeker-request';
import { useLoad } from '../../../hooks/shared/useLoad';
import { BRAND } from '../../../theme/brand';
import type { SavedAnswer } from '../../../types/seeker-account';
import { Button, Modal, useToast } from '../../ui';
import CopyButton from '../common/CopyButton';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import SeekerWorkspace from '../SeekerWorkspace';
import { EdSection } from '../today/shared';
import AnswerModal, { type AnswerDraft } from './AnswerModal';
import { toAnswerKey } from './answer-key';

const MAXIMUM_SAVED_ANSWERS = 50;
const EMPTY_DRAFT: AnswerDraft = { answerKey: null, question: '', answer: '' };

export default function SavedAnswersPage() {
  const { showToast } = useToast();
  const { value, error, isLoading, reload } = useLoad('saved-answers', fetchSavedAnswers);
  const [draft, setDraft] = useState<AnswerDraft | null>(null);
  const [answerToDelete, setAnswerToDelete] = useState<SavedAnswer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  useEffect(() => { document.title = `Saved answers · ${BRAND.appName}`; }, []);

  const answers = value?.answers ?? [];
  const isFull = answers.length >= MAXIMUM_SAVED_ANSWERS;

  const handleSave = async ({ answerKey, question, answer }: AnswerDraft) => {
    await saveAnswer({ answerKey: answerKey ?? toAnswerKey(question, answers.map((entry) => entry.answerKey)), question: question.trim(), answer: answer.trim() });
    setDraft(null);
    showToast('success', 'Answer saved');
    reload();
  };

  const handleDelete = async () => {
    if (!answerToDelete) return;
    setIsDeleting(true);
    try {
      await deleteSavedAnswer(answerToDelete.answerKey);
      setAnswerToDelete(null);
      showToast('success', 'Answer deleted');
      reload();
    } catch (failure) { showToast('error', errorMessage(failure)); } finally { setIsDeleting(false); }
  };

  return (
    // data-ph-mask: the person's own answers stay out of session replay.
    <div data-ph-mask style={{ display: 'contents' }}>
      <SeekerWorkspace
        label="Saved answers" title="Write it once" lede="Answers to the questions application forms keep asking. Copy them when you apply."
        tally={answers.length > 0 ? [{ value: answers.length, label: `of ${MAXIMUM_SAVED_ANSWERS} saved` }] : undefined}
        actions={<Button size="md" disabled={!value || isFull} iconLeft={<Plus size={14} />} onClick={() => setDraft(EMPTY_DRAFT)}>Own question</Button>}
      >
        {isLoading && !value ? <ListSkeleton label="Loading your answers" />
          : error || !value ? <LoadError title="Your answers did not load" message={error?.message ?? ''} onRetry={reload} /> : (
            <div className="ws-sections">
              <EdSection id="answers" number="01" kicker="Answers" title="Yours" link={{ label: 'Back to profile', to: '/profile' }}>
                {answers.length === 0 ? <p className="ed__empty">Nothing saved yet. Start with one of the common questions below.</p> : (
                  <ul className="ct-list">
                    {answers.map((entry) => (
                      <li key={entry.answerKey} className="ct-row">
                        <div className="ct-row__main">
                          <h3 className="ct-row__title">{entry.question}</h3>
                          <p className="ct-row__text" style={{ whiteSpace: 'pre-wrap' }}>{entry.answer}</p>
                        </div>
                        <div className="ct-row__actions">
                          <CopyButton text={entry.answer} label="Copy" />
                          <Button variant="ghost" size="sm" iconLeft={<Pencil size={13} />} onClick={() => setDraft(entry)} aria-label={`Change: ${entry.question}`}>Change</Button>
                          <Button variant="ghost" size="sm" iconLeft={<Trash2 size={13} />} onClick={() => setAnswerToDelete(entry)} aria-label={`Delete: ${entry.question}`}>Delete</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </EdSection>
              {value.suggestedQuestions.length > 0 && !isFull && (
                <EdSection id="suggested" number="02" kicker="Common questions" title="Most forms ask these">
                  <ul className="ct-list">
                    {value.suggestedQuestions.map((entry) => (
                      <li key={entry.answerKey} className="ct-row" style={{ alignItems: 'center', padding: '12px 0' }}>
                        <div className="ct-row__main"><h3 className="ct-row__title">{entry.question}</h3></div>
                        <div className="ct-row__actions"><Button variant="secondary" size="sm" onClick={() => setDraft({ ...entry, answer: '' })} aria-label={`Answer: ${entry.question}`}>Answer</Button></div>
                      </li>
                    ))}
                  </ul>
                </EdSection>
              )}
            </div>
          )}
        {draft && <AnswerModal initialDraft={draft} onSave={handleSave} onClose={() => setDraft(null)} />}
        <Modal
          isOpen={answerToDelete !== null} title="Delete this answer?" size="sm" onClose={() => { if (!isDeleting) setAnswerToDelete(null); }}
          footer={<><Button variant="ghost" disabled={isDeleting} onClick={() => setAnswerToDelete(null)}>Cancel</Button><Button variant="danger" loading={isDeleting} onClick={handleDelete}>Delete</Button></>}
        >
          Your answer to “{answerToDelete?.question}” cannot be brought back.
        </Modal>
      </SeekerWorkspace>
    </div>
  );
}
