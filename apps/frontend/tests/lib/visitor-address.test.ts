import { describe, it, expect, vi } from 'vitest';

let incoming = new Headers();
vi.mock('next/headers', () => ({ headers: async () => incoming }));

import { getVisitorAddressHeader } from '@/lib/visitor-address';

describe('getVisitorAddressHeader', () => {
  it('names the visitor nginx saw, not the one the visitor claims to be', async () => {
    incoming = new Headers({ 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '198.51.100.1, 203.0.113.5' });
    expect(await getVisitorAddressHeader()).toEqual({ 'X-Forwarded-For': '203.0.113.5' });
  });

  it('sends nothing when nginx did not say, even if the visitor did', async () => {
    incoming = new Headers({ 'x-forwarded-for': '198.51.100.1' });
    expect(await getVisitorAddressHeader()).toEqual({});
  });
});
