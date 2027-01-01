// FILE: src/components/seeker/career/ResumeLineRow.tsx
import type { ResumeLine } from '../../../types/career';
import CopyButton from '../common/CopyButton';

export default function ResumeLineRow({ line, suggestedText }: { line: ResumeLine; suggestedText?: string }) {
  return (
    <li className="ct-row">
      <div className="ct-row__main">
        {line.entryName && <p className="ct-meta">{line.entryName}</p>}
        <p className="ct-row__title" style={{ fontWeight: 500 }}>{line.text}</p>
        {line.issues.map((issue) => <p key={issue.code} className="ct-row__text">{issue.advice}</p>)}
        {suggestedText && (
          <div className="ct-box">
            <p className="ct-note">Suggested by AI. Check that it is true.</p>
            <p style={{ fontSize: 14, color: 'var(--ink)' }}>{suggestedText}</p>
            <div><CopyButton text={suggestedText} label="Copy" /></div>
          </div>
        )}
      </div>
    </li>
  );
}
