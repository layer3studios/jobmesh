// FILE: tests/components/seeker/privacy-update-message.test.tsx
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PrivacyUpdateMessage from '@/components/seeker/legal/PrivacyUpdateMessage';

describe('PrivacyUpdateMessage', () => {
  beforeEach(() => localStorage.clear());

  it('stays away once it was closed', async () => {
    const first = render(<PrivacyUpdateMessage />);
    expect((await screen.findByText('Read it')).getAttribute('href')).toBe('/legal/privacy');
    fireEvent.click(screen.getByLabelText('Close this message'));
    expect(screen.queryByText('Read it')).toBeNull();
    first.unmount();
    render(<PrivacyUpdateMessage />);
    expect(screen.queryByText('Read it')).toBeNull();
  });
});
