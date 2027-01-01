// FILE: src/app/(employer)/employer/layout.tsx
// The door of the whole employer side: app, onboarding, sign-in and invites. It
// stays shut until the hire half is switched on at /admin/flags. Checked here,
// above the session guard, so a signed-in employer cannot keep using it either.
import { notFound } from 'next/navigation';
import { isEmployerSideEnabled } from '@/lib/server-api/flags';

export default async function EmployerSideLayout({ children }: { children: React.ReactNode }) {
  if (!(await isEmployerSideEnabled())) notFound();
  return children;
}
