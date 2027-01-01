// FILE: src/components/seeker/career/MatchSkills.tsx
import type { JobMatch } from '../../../types/career';

function SkillChips({ title, skills, isFound }: { title: string; skills: string[]; isFound: boolean }) {
  if (skills.length === 0) return null;
  return (
    <div>
      <p className="ct-note" style={{ marginBottom: 6 }}>{title}</p>
      <ul className="jb-stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {skills.map((skill) => <li key={skill} className={`jb-stack__chip${isFound ? ' jb-stack__chip--mine' : ''}`}>{skill}</li>)}
      </ul>
    </div>
  );
}

export default function MatchSkills({ skills }: { skills: JobMatch['skills'] }) {
  if (!skills.label) return <p className="ct-note">This posting names no skills, so there is nothing to compare.</p>;
  return (
    <div className="ct-form">
      <p className="ct-note">
        <b style={{ color: 'var(--ink)' }}>{skills.label}</b>{' '}
        {skills.source === 'job_requirements' ? 'from the list in the posting.' : 'that we found in the description. The posting has no list of its own.'}
      </p>
      <SkillChips title="On your resume" skills={skills.found} isFound />
      <SkillChips title="Not on your resume" skills={skills.missing} isFound={false} />
      <SkillChips title="Nice to have, on your resume" skills={skills.niceToHave.found} isFound />
      <SkillChips title="Nice to have, not on your resume" skills={skills.niceToHave.missing} isFound={false} />
    </div>
  );
}
