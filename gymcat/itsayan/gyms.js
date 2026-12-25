// Copy to itsayan as lib/gyms.js. Server only: never import this from a client component.
import { SignJWT } from 'jose';

const base = () => (process.env.GYMS_URL || '').replace(/\/$/, '');
async function token(purpose) {
  const key = process.env.GYMS_LINK_SECRET || '';
  if (key.length < 32 || !base() || !process.env.GYMS_ADMIN_EMAIL) throw new Error('Set GYMS_URL, GYMS_ADMIN_EMAIL and GYMS_LINK_SECRET.');
  return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setIssuer('itsayan').setAudience(purpose)
    .setSubject(process.env.GYMS_ADMIN_EMAIL).setJti(crypto.randomUUID()).setIssuedAt().setExpirationTime('60s').sign(new TextEncoder().encode(key));
}
// The address that opens the gym dashboard already signed in. Works once, within a minute, so make it on the tap and never before.
export const gymSignInUrl = async () => `${base()}/api/link?t=${await token('gym-signin')}`;
// Totals for a card in the itsayan admin. Returns null if the gym app cannot be reached, so the itsayan page still opens.
export async function gymSummary() {
  try {
    const r = await fetch(`${base()}/api/summary`, { headers: { authorization: `Bearer ${await token('gym-summary')}` }, cache: 'no-store', signal: AbortSignal.timeout(6000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
