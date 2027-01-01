'use client';
// FILE: src/components/seeker/career/CareerSections.tsx
// The two personal parts of a job: how the user matches, and an email to the
// company. Signed out, one line says what signing in adds.
import Link from 'next/link';
import { useSeeker } from '../../../context/seeker/SeekerContext';
import type { IJob } from '../../../types';
import EmailCompanySection from './EmailCompanySection';
import MatchSection from './MatchSection';

export default function CareerSections({ job }: { job: IJob }) {
  const { currentUser } = useSeeker();
  if (!currentUser) {
    return (
      <section className="jb-section">
        <p className="jb-section__label">How you match</p>
        <p className="ct-note"><Link href="/login">Sign in</Link> to see what rules you out, which skills you have, and a draft email to {job.Company}.</p>
      </section>
    );
  }
  return (
    <>
      <section className="jb-section"><p className="jb-section__label">How you match</p><MatchSection job={job} /></section>
      <section className="jb-section"><p className="jb-section__label">Email this company</p><EmailCompanySection job={job} /></section>
    </>
  );
}
