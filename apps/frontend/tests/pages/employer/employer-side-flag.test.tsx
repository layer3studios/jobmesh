// The employerSideEnabled flag hides every page under /employer, sign-in included.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmployerSideLayout from '@/app/(employer)/employer/layout';

const isEmployerSideEnabled = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server-api/flags', () => ({ isEmployerSideEnabled }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); } }));

describe('employer side flag', () => {
  beforeEach(() => isEmployerSideEnabled.mockReset());

  it('answers "not found" while the flag is off', async () => {
    isEmployerSideEnabled.mockResolvedValue(false);
    await expect(EmployerSideLayout({ children: 'sign in' })).rejects.toThrow('NOT_FOUND');
  });

  it('shows the page once the flag is on', async () => {
    isEmployerSideEnabled.mockResolvedValue(true);
    await expect(EmployerSideLayout({ children: 'sign in' })).resolves.toBe('sign in');
  });
});
