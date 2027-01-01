'use client';
// FILE: src/app/(seeker)/alerts/page.tsx
import { useSeeker } from '@/context/seeker/SeekerContext';
import LoginScreen from '@/components/seeker/LoginScreen';
import AlertsPage from '@/components/seeker/alerts/AlertsPage';

export default function Page() {
  const { currentUser } = useSeeker();
  if (!currentUser) return <LoginScreen />;
  return <AlertsPage />;
}
