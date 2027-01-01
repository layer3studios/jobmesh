'use client';
// FILE: src/components/admin/ErasureConfirmModal.tsx
// The step before an erasure. Says whom it deletes, and whether that person could
// still cancel: then the admin must tick that they mean to skip the waiting period.
import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Modal, Stack } from '@/components/ui';
import type { RightsRequest } from '@/api/admin-dpdp-api';
import { COPY } from '@/theme/brand';

const C = COPY.employer.dpdp;

export type ErasureTarget = { kind: 'one'; request: RightsRequest } | { kind: 'all' };

interface Props {
  target: ErasureTarget | null;
  isBusy: boolean;
  onConfirm: (options: { isWaitingPeriodSkipped: boolean }) => void;
  onClose: () => void;
}

export const isStillCancellable = ({ status, cancellableUntil }: Pick<RightsRequest, 'status' | 'cancellableUntil'>): boolean =>
  status === 'submitted' && Boolean(cancellableUntil) && new Date(cancellableUntil ?? '').getTime() > Date.now();

export default function ErasureConfirmModal({ target, isBusy, onConfirm, onClose }: Props) {
  const [isSkipAccepted, setIsSkipAccepted] = useState(false);
  const request = target?.kind === 'one' ? target.request : null;
  const isWaiting = request !== null && isStillCancellable(request);
  useEffect(() => { setIsSkipAccepted(false); }, [request?.id, isWaiting]);

  return (
    <Modal
      isOpen={target !== null} size="sm" closeOnOverlayClick={false} onClose={() => { if (!isBusy) onClose(); }}
      title={target?.kind === 'all' ? C.confirmAllTitle : C.confirmTitle}
      footer={(
        <>
          <Button variant="ghost" disabled={isBusy} onClick={onClose}>{COPY.employer.common.cancel}</Button>
          <Button variant="danger" loading={isBusy} disabled={isWaiting && !isSkipAccepted} onClick={() => onConfirm({ isWaitingPeriodSkipped: isWaiting })}>{C.confirmAction}</Button>
        </>
      )}
    >
      <Stack gap={14}>
        <p>{request && <><b>{request.contactEmail}</b>. </>}{target?.kind === 'all' ? C.confirmAllBody : C.confirmBody}</p>
        {isWaiting && (
          <>
            <Alert type="warning">{C.stillCancellable} {new Date(request.cancellableUntil ?? '').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.</Alert>
            <Checkbox label={C.skipWaiting} checked={isSkipAccepted} onChange={() => setIsSkipAccepted((current) => !current)} />
          </>
        )}
      </Stack>
    </Modal>
  );
}
