'use client';
// FILE: src/components/seeker/account/ConnectedApps.tsx
// Assistants that can use this account, each with Disconnect.
import { useState } from 'react';
import { disconnectApp, fetchConnectedApps } from '../../../api/seeker-account-api';
import { errorMessage } from '../../../api/seeker-request';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { ConnectedApp } from '../../../types/seeker-account';
import { Button, Modal, useToast } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { formatDay } from '../opportunities/programme-text';

const SCOPE_TEXT: Record<string, string> = {
  'jobmesh.read': 'Match your resume, list your applications', 'jobmesh.save': 'Save jobs for you',
};

export default function ConnectedApps() {
  const { showToast } = useToast();
  const { value: apps, error, isLoading, reload, setValue } = useLoad('connected-apps', fetchConnectedApps);
  const [appToDisconnect, setAppToDisconnect] = useState<ConnectedApp | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const handleDisconnect = async () => {
    if (!appToDisconnect) return;
    setIsDisconnecting(true);
    try {
      await disconnectApp(appToDisconnect.id);
      setValue((current) => current?.filter((app) => app.id !== appToDisconnect.id) ?? null);
      setAppToDisconnect(null);
      showToast('success', 'App disconnected');
    } catch (failure) { showToast('error', errorMessage(failure)); } finally { setIsDisconnecting(false); }
  };

  if (isLoading) return <ListSkeleton rowCount={2} label="Loading connected apps" />;
  if (error || !apps) return <LoadError title="Your apps did not load" message={error?.message ?? ''} onRetry={reload} />;
  return (
    <>
      {apps.length === 0 ? <p className="ed__empty">No app is connected. The guide shows how to add one.</p> : (
        <ul className="ct-list">
          {apps.map((app) => (
            <li key={app.id} className="ct-row">
              <div className="ct-row__main">
                <h3 className="ct-row__title">{app.name}</h3>
                <p className="ct-row__text">{app.scopes.map((scope) => SCOPE_TEXT[scope] ?? scope).join('. ')}</p>
                <p className="ct-meta"><span>{app.host}</span><span>Connected {formatDay(app.connectedAt)}</span></p>
              </div>
              <div className="ct-row__actions"><Button variant="secondary" size="sm" onClick={() => setAppToDisconnect(app)} aria-label={`Disconnect ${app.name}`}>Disconnect</Button></div>
            </li>
          ))}
        </ul>
      )}
      <Modal
        isOpen={appToDisconnect !== null} title={`Disconnect ${appToDisconnect?.name ?? ''}?`} size="sm" onClose={() => { if (!isDisconnecting) setAppToDisconnect(null); }}
        footer={<><Button variant="ghost" disabled={isDisconnecting} onClick={() => setAppToDisconnect(null)}>Cancel</Button><Button variant="danger" loading={isDisconnecting} onClick={handleDisconnect}>Disconnect</Button></>}
      >
        It loses access at once. You can connect it again at any time.
      </Modal>
    </>
  );
}
