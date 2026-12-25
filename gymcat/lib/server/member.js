// The member's PIN. The link alone still shows days left and fees; workouts, photos and the feed need the PIN too.
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { UserError } from '../core.js';
import { byToken } from '../actions.js';
import { secret } from './auth.js';
const NAME = 'member';
async function start(m) { (await cookies()).set(NAME, await new SignJWT({ v: m.pin_v, t: 'member' }).setProtectedHeader({ alg: 'HS256' }).setSubject(m.id).setIssuedAt().setExpirationTime('90d').sign(secret()), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.ALLOW_LOCAL_DB, path: '/', maxAge: 90 * 86400 }); }
export async function memberClaims() { const raw = (await cookies()).get(NAME)?.value; if (!raw) return null; try { const { payload } = await jwtVerify(raw, secret(), { algorithms: ['HS256'] }); return payload.t === 'member' ? payload : null; } catch { return null; } }
export const proves = c => m => !!c && !!m.pin_hash && c.sub === m.id && c.v === m.pin_v;
const pin = v => /^\d{4}$/.test(v || '') ? v : (() => { throw new UserError('Your PIN is 4 numbers.'); })();
export async function setPin(repo, p) {
  const { row } = await byToken(repo, p.token), value = pin(p.pin); if (row.pin_hash) throw new UserError('This page already has a PIN. Ask the front desk for a new link if you forgot it.');
  const hash = await bcrypt.hash(value, 10), [m] = await repo.update('members', { id: row.id, gym_id: row.gym_id, pin_hash: null }, { pin_hash: hash }); if (!m) throw new UserError('This page already has a PIN.'); await start(m);
}
export async function enterPin(repo, p) {
  const { row } = await byToken(repo, p.token), email = 'pin:' + row.id, value = pin(p.pin);
  if (await repo.count('login_attempts', { email, at: { gte: new Date(Date.now() - 60 * 6e4).toISOString() } }) >= 6) throw new UserError('Too many tries. Wait an hour, or ask the front desk for a new link.', 429);
  await repo.insert('login_attempts', { id: crypto.randomUUID(), email });
  if (!row.pin_hash || !await bcrypt.compare(value, row.pin_hash)) throw new UserError('That PIN is not right.', 403);
  await repo.remove('login_attempts', { email }); await start(row);
}
