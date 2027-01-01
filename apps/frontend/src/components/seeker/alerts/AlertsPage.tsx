'use client';
// FILE: src/components/seeker/alerts/AlertsPage.tsx
// /alerts: every saved search, with pause, change and delete, and the two
// reminder emails below.
import { useEffect, useState } from 'react';
import { BellRing, Plus } from 'lucide-react';
import { useSeeker } from '../../../context/seeker/SeekerContext';
import { errorMessage } from '../../../api/seeker-request';
import { useJobAlerts } from '../../../hooks/seeker/useJobAlerts';
import { BRAND } from '../../../theme/brand';
import type { AlertSettings, JobAlert } from '../../../types/job-alerts';
import { Button, EmptyState, Modal, useToast } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import SeekerWorkspace from '../SeekerWorkspace';
import { EdSection } from '../today/shared';
import AlertModal from './AlertModal';
import AlertRow from './AlertRow';
import ReminderSettings from './ReminderSettings';
import { MAXIMUM_ALERTS, newAlertSettings } from './alert-text';

export default function AlertsPage() {
  const { currentUser } = useSeeker();
  const { showToast } = useToast();
  const { alerts, error, isLoading, reload, saveAlert, setEnabled, removeAlert } = useJobAlerts(Boolean(currentUser));
  const [editedAlert, setEditedAlert] = useState<JobAlert | 'new' | null>(null);
  const [alertToDelete, setAlertToDelete] = useState<JobAlert | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  useEffect(() => { document.title = `Job alerts · ${BRAND.appName}`; }, []);

  const alertCount = alerts?.length ?? 0;
  const activeCount = alerts?.filter((alert) => alert.isEnabled).length ?? 0;
  const isFull = alertCount >= MAXIMUM_ALERTS;

  const handleSave = async (settings: AlertSettings) => {
    await saveAlert(settings, editedAlert && editedAlert !== 'new' ? editedAlert.id : undefined);
    setEditedAlert(null);
    showToast('success', 'Alert saved');
  };

  const handleSetEnabled = async (alert: JobAlert, isEnabled: boolean) => {
    try {
      await setEnabled(alert.id, isEnabled);
      showToast('success', isEnabled ? 'Alert resumed' : 'Alert paused');
    } catch (failure) { showToast('error', errorMessage(failure)); }
  };

  const handleDelete = async () => {
    if (!alertToDelete) return;
    setIsDeleting(true);
    try {
      await removeAlert(alertToDelete.id);
      setAlertToDelete(null);
      showToast('success', 'Alert deleted');
    } catch (failure) { showToast('error', errorMessage(failure)); } finally { setIsDeleting(false); }
  };

  const newAlertButton = <Button size="md" disabled={isFull} iconLeft={<Plus size={14} />} onClick={() => setEditedAlert('new')}>New alert</Button>;

  return (
    <SeekerWorkspace
      label="Job alerts" title="Searches that write to you" actions={alertCount > 0 ? newAlertButton : undefined}
      lede="Save a search and get the new matches by email. Pause or delete an alert here at any time."
      tally={alertCount > 0 ? [{ value: activeCount, label: 'active' }, { value: alertCount, label: `of ${MAXIMUM_ALERTS} saved` }] : undefined}
    >
      <div className="ws-sections">
        <EdSection id="alerts" number="01" kicker="Alerts" title="Your saved searches" link={{ label: 'Browse roles', to: '/jobs' }}>
          {isLoading && !alerts ? <ListSkeleton rowHeight={88} label="Loading your alerts" />
            : error ? <LoadError title="Your alerts did not load" message={error.message} onRetry={reload} />
              : alertCount === 0 ? (
                <div style={{ paddingTop: 18 }}>
                  <EmptyState
                    icon={<BellRing size={28} />} title="No alerts yet" action={newAlertButton}
                    body="Make one here, or set filters on the jobs page and choose “Save as alert”."
                  />
                </div>
              ) : (
                <ul className="ct-list">
                  {alerts?.map((alert) => (
                    <AlertRow
                      key={alert.id} alert={alert} onEdit={() => setEditedAlert(alert)} onDelete={() => setAlertToDelete(alert)}
                      onSetEnabled={(isEnabled) => handleSetEnabled(alert, isEnabled)}
                    />
                  ))}
                </ul>
              )}
        </EdSection>
        <EdSection id="reminders" number="02" kicker="Reminders" title="Email me at 08:00 when"><ReminderSettings /></EdSection>
      </div>

      {editedAlert && (
        <AlertModal
          title={editedAlert === 'new' ? 'New alert' : 'Change alert'} onSave={handleSave} onClose={() => setEditedAlert(null)}
          initialSettings={editedAlert === 'new' ? newAlertSettings() : editedAlert}
        />
      )}
      <Modal
        isOpen={alertToDelete !== null} title="Delete this alert?" size="sm" onClose={() => { if (!isDeleting) setAlertToDelete(null); }}
        footer={(
          <>
            <Button variant="ghost" disabled={isDeleting} onClick={() => setAlertToDelete(null)}>Cancel</Button>
            <Button variant="danger" loading={isDeleting} onClick={handleDelete}>Delete</Button>
          </>
        )}
      >
        “{alertToDelete?.name}” will stop and cannot be brought back. Pause it instead to keep it.
      </Modal>
    </SeekerWorkspace>
  );
}
