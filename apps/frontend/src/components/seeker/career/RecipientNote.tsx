'use client';
// FILE: src/components/seeker/career/RecipientNote.tsx
// Where the address came from, or, when the company publishes none, how to find a
// person to write to. An address is never guessed.
import { fetchRecruiterSearch } from '../../../api/career-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import type { EmailDraft } from '../../../types/career';
import { formatDay } from '../opportunities/programme-text';

interface Props {
  companyName: string;
  email: EmailDraft;
}

export default function RecipientNote({ companyName, email }: Props) {
  const contact = email.publishedContact;
  const isPublished = email.recipientSource === 'published' && contact;
  const { value: search, error } = useLoad(companyName, (signal) => fetchRecruiterSearch(companyName, signal));
  const searchLink = search && <a href={search.url} target="_blank" rel="noopener noreferrer">Find a recruiter at {companyName} on LinkedIn</a>;

  if (isPublished) {
    return (
      <div className="ct-box">
        <p className="ct-note">
          {companyName} publishes this address{contact.sourceUrl && <> on <a href={contact.sourceUrl} target="_blank" rel="noopener noreferrer">its own page</a></>}, last seen {formatDay(contact.lastSeenAt)}.
        </p>
        {contact.quote && <p className="ct-note">“{contact.quote}”</p>}
        {searchLink && <p className="ct-note">{searchLink}</p>}
      </div>
    );
  }
  return (
    <div className="ct-box">
      <p className="ct-note">We found no hiring address that {companyName} publishes, and we do not guess one.</p>
      <p className="ct-note">{searchLink ?? (error ? 'The LinkedIn search did not load. Search for the company and “recruiter” there.' : 'Loading the LinkedIn search…')}</p>
    </div>
  );
}
