'use client';
// FILE: src/components/seeker/career/WorkCountriesModal.tsx
// Where the user can work without a visa. The match checks jobs against it.
import { useState } from 'react';
import { X } from 'lucide-react';
import { saveWorkCountries } from '../../../api/career-api';
import { errorMessage } from '../../../api/seeker-request';
import { COUNTRY_OPTIONS, countryName } from '../../../lib/countries';
import { Alert, Button, Modal, Select } from '../../ui';

interface Props {
  initialCodes: string[];
  onSaved: () => void;
  onClose: () => void;
}

export default function WorkCountriesModal({ initialCodes, onSaved, onClose }: Props) {
  const [countryCodes, setCountryCodes] = useState(initialCodes);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await saveWorkCountries(countryCodes);
      onSaved();
    } catch (failure) {
      setError(errorMessage(failure));
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen onClose={onClose} title="Where can you work without a visa?" size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={isSaving} onClick={handleSave}>Save</Button></>}
    >
      <div className="ct-form">
        <div className="jb-active" style={{ flexWrap: 'wrap' }}>
          {countryCodes.map((code) => (
            <span key={code} className="jb-active__chip">
              <span className="jb-active__value">{countryName(code)}</span>
              <button type="button" className="jb-active__x" aria-label={`Remove ${countryName(code)}`} onClick={() => setCountryCodes(countryCodes.filter((other) => other !== code))}><X size={10} aria-hidden /></button>
            </span>
          ))}
          {countryCodes.length === 0 && <p className="ct-note">No country yet.</p>}
        </div>
        <Select
          aria-label="Add a country" value="" placeholder="Add a country…" options={COUNTRY_OPTIONS}
          onChange={(event) => setCountryCodes([...new Set([...countryCodes, event.target.value])])}
        />
        {error && <Alert type="error">{error}</Alert>}
      </div>
    </Modal>
  );
}
