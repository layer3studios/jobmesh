'use client';
// FILE: src/app/(seeker)/account/answers/page.tsx
import { useSeeker } from '@/context/seeker/SeekerContext';
import LoginScreen from '@/components/seeker/LoginScreen';
import SavedAnswersPage from '@/components/seeker/account/SavedAnswersPage';

export default function Page() {
  const { currentUser } = useSeeker();
  if (!currentUser) return <LoginScreen />;
  return <SavedAnswersPage />;
}
