// FILE: src/lib/visitor-address.ts
// Tells the API which visitor a server-side request is for. Without it every request
// from this server has the server's own address, and all visitors share one rate limit.
//
// Reads X-Real-IP, which nginx always overwrites, never the visitor's own
// X-Forwarded-For. Empty in dev, where there is no nginx.
//
// Not for cached public reads (public-server-fetch): headers() would make those pages
// dynamic, and none of the routes they call has a limit per visitor.
import { headers } from 'next/headers';

export async function getVisitorAddressHeader(): Promise<Record<string, string>> {
  const visitorAddress = (await headers()).get('x-real-ip');
  return visitorAddress ? { 'X-Forwarded-For': visitorAddress } : {};
}
