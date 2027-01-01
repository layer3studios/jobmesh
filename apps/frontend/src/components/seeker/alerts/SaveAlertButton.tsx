'use client';
// FILE: src/components/seeker/alerts/SaveAlertButton.tsx
// "Save as alert" next to the filters on the jobs page. Signed out, it leads to
// the sign-in page instead of opening a dialog that could not save.
import { useState } from 'react';
import Link from 'next/link';
import { createAlert } from '../../../api/alerts-api';
import { useSeeker } from '../../../context/seeker/SeekerContext';
import type { AlertSettings } from '../../../types/job-alerts';
import { useToast } from '../../ui';
import type { FilterState } from '../dashboard/filter-state';
import AlertModal from './AlertModal';
import { newAlertSettings } from './alert-text';
import { criteriaFromFilters } from './criteria-from-filters';

export default function SaveAlertButton({ filters }: { filters: FilterState }) {
  const { currentUser } = useSeeker();
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);

  if (!currentUser) return <Link href="/login" className="jb-active__clear press">Sign in to save as alert</Link>;

  const { criteria, leftOut } = criteriaFromFilters(filters);
  const handleSave = async (settings: AlertSettings) => {
    await createAlert(settings);
    setIsOpen(false);
    showToast('success', 'Alert saved. Find it under Job alerts.');
  };

  return (
    <>
      <button type="button" className="jb-active__clear press" onClick={() => setIsOpen(true)}>Save as alert</button>
      {isOpen && (
        <AlertModal title="Save as alert" initialSettings={newAlertSettings(criteria)} leftOut={leftOut} onSave={handleSave} onClose={() => setIsOpen(false)} />
      )}
    </>
  );
}
