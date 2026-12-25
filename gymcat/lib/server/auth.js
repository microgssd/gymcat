import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies, headers } from 'next/headers';
import { siteUrl, signInUrl, ownHost, adminHost } from './host.js';
import { cookieLang, keepLang } from './lang.js';
import { isLang } from '../i18n.js';
import { UserError } from '../core.js';
import { seal, checkKeys } from './razorpay.js';
import { byToken, createGym } from '../actions.js';

const COOKIE = 'session', DAYS = 14;
export const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_LOCAL_DB) throw new Error('Set SESSION_SECRET to at least 32 random characters.');
  return new TextEncoder().encode('local-development-secret-not-for-production');
};
// Can a visitor open this address? Also catches Vercel projects that are still private.
const reach = async url => { try { return (await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' })).ok; } catch { return false; } };
export const env = { reach, localSites: !!process.env.ALLOW_LOCAL_DB || process.env.NODE_ENV !== 'production', siteUrl, signInUrl, ownHost, seal, checkKeys, hash: p => bcrypt.hash(p, 11), get online() { return !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET); } };

async function start(repo, user) {
  const token = await new SignJWT({ v: user.token_version }).setProtectedHeader({ alg: 'HS256' }).setSubject(user.id).setIssuedAt().setExpirationTime(DAYS + 'd').sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.ALLOW_LOCAL_DB, path: '/', maxAge: DAYS * 86400 });
  // Their own language follows them to any phone. A first sign-in remembers the one just picked.
  let lang = user.lang; if (lang) await keepLang(lang); else if ((lang = await cookieLang())) await repo.update('users', { id: user.id }, { lang }).catch(() => {}); // never stops a sign-in
  return { role: user.role, lang: lang || null };
}
// Checked against the database on every request, so a disabled login or changed password takes effect at once.
export const openSession = start;
export async function currentUser(repo) {
  const raw = (await cookies()).get(COOKIE)?.value; if (!raw) return null;
  try {
    const { payload } = await jwtVerify(raw, secret(), { algorithms: ['HS256'] }), u = await repo.one('users', { id: payload.sub });
    return payload.t !== 'member' && u && u.active && u.token_version === payload.v ? u : null;
  } catch { return null; }
}
const DUMMY = bcrypt.hashSync('x', 11);
export const AUTH = {
  // On a gym's own address only that gym's people can sign in, so your super admin login never works or shows there.
  async 'auth.login'(repo, p, hostGym) {
    const only = hostGym || (p.gym ? await repo.one('gyms', { slug: String(p.gym) }) : null);
    const email = String(p.email || '').trim().toLowerCase().slice(0, 200);
    if (await repo.count('login_attempts', { email, at: { gte: new Date(Date.now() - 15 * 6e4).toISOString() } }) >= 8) throw new UserError('Too many attempts. Wait 15 minutes and try again.', 429);
    const u = await repo.one('users', { email }), ok = await bcrypt.compare(String(p.password || '').slice(0, 72), u?.password_hash || DUMMY);
    if (!u || !ok || (only && u.gym_id !== only.id)) { await repo.insert('login_attempts', { id: crypto.randomUUID(), email }); throw new UserError('That email and password do not match.', 401); }
    if (!u.active) throw new UserError('This login has been turned off. Ask the gym owner.', 403);
    await repo.remove('login_attempts', { email });
    // Only said after the password is right, so it gives nothing away.
    if (u.role !== 'admin' && adminHost((await headers()).get('host'))) { const at = signInUrl(await repo.one('gyms', { id: u.gym_id })); throw new UserError(at ? `Your password is right, but gym owners and staff sign in at ${at.replace('https://', '')}` : 'Your password is right, but gym owners and staff sign in at their gym’s own address, not here.', 403); }
    return start(repo, u);
  },
  async 'auth.signup'(repo, p, hostGym) { if (hostGym || process.env.OPEN_SIGNUP !== '1') throw new UserError('Not allowed.', 403); return start(repo, (await createGym(repo, env, { gym: p.gym, owner: p.owner, email: p.email, password: p.password, city: p.city, phone: p.phone })).user); },
  async 'auth.logout'() { (await cookies()).delete(COOKIE); return {}; },
  async 'auth.me'(repo) { const u = await currentUser(repo); return u ? { role: u.role, lang: u.lang || null } : null; },
  async 'lang.set'(repo, p) {
    if (!isLang(p.lang)) throw new UserError('Bad request.');
    await keepLang(p.lang); const u = p.token ? null : await currentUser(repo); if (u) await repo.update('users', { id: u.id }, { lang: p.lang });
    if (typeof p.token === 'string' && p.token) { const { row } = await byToken(repo, p.token); await repo.update('members', { id: row.id, gym_id: row.gym_id }, { lang: p.lang }); }
    return {};
  },
  async 'auth.password'(repo, p) {
    const u = await currentUser(repo); if (!u) throw new UserError('Sign in to continue.', 401);
    if (!await bcrypt.compare(String(p.current || ''), u.password_hash)) throw new UserError('Your current password is not right.');
    if (typeof p.password !== 'string' || p.password.length < 8 || p.password.length > 72) throw new UserError('Use a password of 8 to 72 characters.');
    const [n] = await repo.update('users', { id: u.id }, { password_hash: await env.hash(p.password), token_version: u.token_version + 1 });
    return start(repo, n);
  },
};
