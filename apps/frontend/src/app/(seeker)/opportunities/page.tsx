// FILE: src/app/(seeker)/opportunities/page.tsx
import type { Metadata } from 'next';
import { Suspense } from 'react';
import OpportunitiesPage from '@/components/seeker/opportunities/OpportunitiesPage';
import { absoluteUrl } from '@/lib/site-url';

export const metadata: Metadata = {
  title: 'Internships, apprenticeships, research and fellowships',
  description: 'Open internships, apprenticeships, research programmes and fellowships worldwide, with deadlines and links to the official pages.',
  alternates: { canonical: absoluteUrl('/opportunities') },
};

export default function Page() {
  return <Suspense fallback={null}><OpportunitiesPage /></Suspense>;
}
