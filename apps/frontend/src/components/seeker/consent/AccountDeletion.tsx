'use client';
// FILE: src/components/seeker/consent/AccountDeletion.tsx
// Delete my account: a request that waits seven days, with Cancel until then.
import { useState } from 'react';
import { cancelRightsRequest, listRightsRequests, submitRightsRequest } from '../../../api/dpdp-api';
import { errorMessage } from '../../../api/seeker-request';
import { useLoad } from '../../../hooks/shared/useLoad';
import { apiUrl } from '../../../lib/api-base';
import type { RightsRequest } from '../../../types/dpdp';
import { Alert, Button, Card, Checkbox, Modal, Stack, useToast } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';

const WAITING_DAYS = 7;
const isOpenDeletion = ({ requestType, status }: RightsRequest): boolean =>
  requestType === 'erasure' && (status === 'submitted' || status === 'in_progress');
const canCancel = ({ status, cancellableUntil }: RightsRequest): boolean =>
  status === 'submitted' && cancellableUntil !== null && new Date(cancellableUntil).getTime() > Date.now();
const formatMoment = (date: string): string =>
  new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function PendingDeletion({ request, isBusy, onCancel }: { request: RightsRequest; isBusy: boolean; onCancel: () => void }) {
  if (!canCancel(request)) return <Alert type="warning">Your account is about to be deleted. This can no longer be cancelled.</Alert>;
  return (
    <Stack gap={12}>
      <Alert type="warning">Your account will be deleted after {formatMoment(request.cancellableUntil ?? '')}. Until then nothing is deleted, and we send you no alerts or reminders.</Alert>
      <div><Button loading={isBusy} onClick={onCancel}>Cancel the deletion</Button></div>
    </Stack>
  );
}

export default function AccountDeletion() {
  const { showToast } = useToast();
  const { value: requests, error, isLoading, reload } = useLoad('rights-requests', listRightsRequests);
  const [isConfirming, setIsConfirming] = useState(false);
  const [hasUnderstood, setHasUnderstood] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const pendingRequest = requests?.find(isOpenDeletion);

  const run = async (send: () => Promise<RightsRequest>, message: string) => {
    setIsBusy(true);
    try {
      await send();
      setIsConfirming(false);
      showToast('success', message);
    } catch (failure) { showToast('error', errorMessage(failure)); } finally { setIsBusy(false); reload(); }
  };
  const openConfirmation = () => { setHasUnderstood(false); setIsConfirming(true); };

  return (
    <Card variant="raised">
      <Stack gap={14}>
        <div id="delete-account">
          <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>Delete my account</h3>
          <p style={{ fontSize: '0.875rem', color: 'var(--ink-muted)', lineHeight: 1.55 }}>
            Your profile, resume, applications, alerts and saved answers are deleted for good. You have {WAITING_DAYS} days to change your mind.
          </p>
        </div>
        {isLoading && !requests ? <ListSkeleton rowCount={1} label="Loading your requests" />
          : error ? <LoadError title="Your requests did not load" message={error.message} onRetry={reload} />
            : pendingRequest ? <PendingDeletion request={pendingRequest} isBusy={isBusy} onCancel={() => void run(() => cancelRightsRequest(pendingRequest.id), 'Your account stays')} /> : (
              <Stack gap={8} dir="row" wrap>
                <Button as="a" href={apiUrl('/dpdp/export')} download variant="secondary">Download my data</Button>
                <Button variant="danger" onClick={openConfirmation}>Delete my account</Button>
              </Stack>
            )}
      </Stack>
      <Modal
        isOpen={isConfirming} title="Delete your account?" size="sm" closeOnOverlayClick={false} onClose={() => { if (!isBusy) setIsConfirming(false); }}
        footer={(
          <>
            <Button variant="ghost" disabled={isBusy} onClick={() => setIsConfirming(false)}>Keep my account</Button>
            <Button variant="danger" loading={isBusy} disabled={!hasUnderstood} onClick={() => void run(() => submitRightsRequest({ requestType: 'erasure', description: '' }), 'Deletion requested. You can cancel it here.')}>Delete</Button>
          </>
        )}
      >
        <Stack gap={14}>
          <p>Alerts and reminders stop now. After {WAITING_DAYS} days your account and everything in it are deleted. Until then you can cancel on this page.</p>
          <Checkbox label="I understand that this cannot be undone after that" checked={hasUnderstood} onChange={() => setHasUnderstood((current) => !current)} />
        </Stack>
      </Modal>
    </Card>
  );
}
