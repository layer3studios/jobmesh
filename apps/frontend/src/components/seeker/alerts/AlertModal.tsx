'use client';
// FILE: src/components/seeker/alerts/AlertModal.tsx
// The dialog that makes an alert or changes one. The caller decides what saving
// does; a failure stays in the dialog so nothing typed is lost.
import { useState } from 'react';
import { errorMessage } from '../../../api/seeker-request';
import type { AlertCriteria, AlertSettings } from '../../../types/job-alerts';
import { Alert, Button, Modal } from '../../ui';
import AlertForm from './AlertForm';
import AlertPreviewBox from './AlertPreviewBox';
import { hasCriteria } from './alert-text';

interface Props {
  title: string;
  initialSettings: AlertSettings;
  /** Filters that did not fit in the alert, so the user knows. */
  leftOut?: string[];
  onSave: (settings: AlertSettings) => Promise<void>;
  onClose: () => void;
}

const tidyCriteria = (criteria: AlertCriteria): AlertCriteria =>
  ({ ...criteria, keywords: criteria.keywords?.trim() || null, city: criteria.city?.trim() || null });

export default function AlertModal({ title, initialSettings, leftOut = [], onSave, onClose }: Props) {
  const [settings, setSettings] = useState(initialSettings);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await onSave({ ...settings, criteria: tidyCriteria(settings.criteria) });
    } catch (failure) {
      setError(errorMessage(failure));
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen onClose={() => { if (!isSaving) onClose(); }} title={title} closeOnOverlayClick={false}
      footer={(
        <>
          <Button variant="ghost" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button loading={isSaving} disabled={!hasCriteria(settings.criteria)} onClick={handleSave}>Save alert</Button>
        </>
      )}
    >
      <div className="ct-form">
        {leftOut.length > 0 && <Alert type="info">An alert cannot hold these filters yet: {leftOut.join(', ')}.</Alert>}
        <AlertForm settings={settings} onChange={setSettings} />
        <AlertPreviewBox criteria={settings.criteria} />
        {error && <Alert type="error">{error}</Alert>}
      </div>
    </Modal>
  );
}
