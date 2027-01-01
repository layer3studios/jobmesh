'use client';
// FILE: src/components/seeker/career/EmailEditor.tsx
// The draft as fields the user edits, and the ways out of it: Gmail, the mail app
// or a copy. Used for a first email and for a follow-up.
import type { ReactNode } from 'react';
import { ExternalLink, Mail } from 'lucide-react';
import { Button, Input, Textarea } from '../../ui';
import CopyButton from '../common/CopyButton';
import { gmailUrl, isEmailAddress, mailtoUrl, type EmailFields } from './email-links';

const BODY_ROWS = 11;

interface Props {
  fields: EmailFields;
  onChange: (fields: EmailFields) => void;
  /** Shown under the address. */
  recipientNote?: ReactNode;
  onOpened: () => void;
}

export default function EmailEditor({ fields, onChange, recipientNote, onOpened }: Props) {
  const isAddressWrong = fields.to.trim() !== '' && !isEmailAddress(fields.to);
  return (
    <div className="ct-form">
      <Input
        label="To" type="email" value={fields.to} placeholder="name@company.com" autoComplete="off"
        error={isAddressWrong ? 'This does not look like an email address.' : undefined}
        onChange={(event) => onChange({ ...fields, to: event.target.value })}
      />
      {recipientNote}
      <Input label="Subject" value={fields.subject} maxLength={200} onChange={(event) => onChange({ ...fields, subject: event.target.value })} />
      <Textarea label="Message" rows={BODY_ROWS} value={fields.body} onChange={(event) => onChange({ ...fields, body: event.target.value })} />
      <div className="ct-row__actions">
        <Button as="a" href={gmailUrl(fields)} target="_blank" rel="noopener noreferrer" size="sm" iconLeft={<ExternalLink size={13} />} onClick={onOpened}>Open in Gmail</Button>
        <Button as="a" href={mailtoUrl(fields)} variant="secondary" size="sm" iconLeft={<Mail size={13} />} onClick={onOpened}>Open in my mail app</Button>
        <CopyButton text={fields.body} label="Copy message" />
      </div>
      <p className="ct-note">You send it yourself. JobMesh never sends email for you.</p>
    </div>
  );
}
