'use client';
// FILE: src/components/seeker/tracker/InterviewPrepSection.tsx
// Questions to expect and topics to revise: from rules at once, from AI when ready.
import { ListChecks } from 'lucide-react';
import { requestInterviewPrep } from '../../../api/career-api';
import { useAiTask } from '../../../hooks/seeker/useAiTask';
import { useCareerRequest } from '../../../hooks/seeker/useCareerRequest';
import type { InterviewPrep, InterviewQuestion } from '../../../types/career';
import { Button } from '../../ui';
import AiNote from '../career/AiNote';
import CareerRequestView from '../career/CareerRequestView';

const QUESTION_TYPE_LABELS: Record<InterviewQuestion['type'], string> = {
  technical: 'Technical', project: 'Your projects', behavioural: 'How you work', company: 'The company',
};

function QuestionList({ questions }: { questions: InterviewQuestion[] }) {
  return (
    <ul className="ct-list">
      {questions.map(({ type, question, howToAnswer }) => (
        <li key={question} className="ct-row">
          <div className="ct-row__main">
            <p className="ct-meta">{QUESTION_TYPE_LABELS[type] ?? type}</p>
            <p className="ct-row__title">{question}</p>
            <p className="ct-row__text">{howToAnswer}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PrepContent({ prep, onRetry }: { prep: InterviewPrep; onRetry: () => void }) {
  const task = useAiTask(prep.ai);
  return (
    <div className="ct-form">
      <AiNote status={task?.status} subject="questions written for you" onRetry={onRetry} />
      {task?.result && (
        <>
          <p className="ct-note">Written for you by AI</p>
          <QuestionList questions={task.result.questions} />
          {task.result.topics.map(({ name, whatToRevise }) => <p key={name} className="ct-row__text"><b>{name}.</b> {whatToRevise.join(', ')}</p>)}
          <p className="ct-note">Worth preparing for any interview</p>
        </>
      )}
      <QuestionList questions={prep.basic.questions} />
      {prep.basic.topics.length > 0 && (
        <div>
          <p className="ct-note" style={{ marginBottom: 6 }}>Topics from the posting. The marked ones are on your resume.</p>
          <ul className="jb-stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {prep.basic.topics.map(({ name, isOnResume }) => (
              <li key={name} className={`jb-stack__chip${isOnResume ? ' jb-stack__chip--mine' : ''}`}>{name}{isOnResume && <span className="sr-only"> (on your resume)</span>}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function InterviewPrepSection({ jobId }: { jobId: string }) {
  const request = useCareerRequest(() => requestInterviewPrep(jobId));
  if (request.state === 'idle') {
    return <div><Button variant="secondary" size="sm" iconLeft={<ListChecks size={13} />} onClick={request.start}>Show questions to prepare</Button></div>;
  }
  return <CareerRequestView request={request} loadingLabel="Preparing questions">{(prep) => <PrepContent prep={prep} onRetry={request.start} />}</CareerRequestView>;
}
