// FILE: src/app/(seeker)/explore/page.tsx
import type { Metadata } from 'next';
import { Suspense } from 'react';
import ExplorePage from '@/components/seeker/explore/ExplorePage';
import { absoluteUrl } from '@/lib/site-url';

export const metadata: Metadata = {
  title: 'Jobs by country and city, funded startups and salaries',
  description: 'A world map of open jobs by country, city and company, with funded startups, Y Combinator startups and the pay that postings state.',
  alternates: { canonical: absoluteUrl('/explore') },
};

export default function Page() {
  return <Suspense fallback={null}><ExplorePage /></Suspense>;
}
