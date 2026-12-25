// Lets your own website (itsayan) open the super admin with one tap and read a few totals.
// Both sites hold the same LINK_SECRET. A sign-in token lasts at most 60 seconds and works once.
import { jwtVerify } from 'jose';
import { UserError } from '../core.js';
const no = () => new UserError('This sign-in link is not valid. Go back and tap the button again.', 401);
export async function linkUser(repo, token, purpose, once) {
  const key = process.env.LINK_SECRET || ''; if (key.length < 32) throw new UserError('Not found.', 404);
  let p; try { ({ payload: p } = await jwtVerify(String(token || ''), new TextEncoder().encode(key), { algorithms: ['HS256'], audience: purpose, issuer: 'itsayan', maxTokenAge: 60, requiredClaims: ['exp', 'iat', 'sub', 'jti'] })); } catch { throw no(); }
  if (p.exp - p.iat > 60 || !/^[\w-]{16,64}$/.test(p.jti)) throw no();
  const u = await repo.one('users', { email: String(p.sub).trim().toLowerCase(), role: 'admin' }); if (!u?.active) throw no();
  if (once) { await repo.remove('used_links', { at: { lte: new Date(Date.now() - 864e5).toISOString() } }); try { await repo.insert('used_links', { id: p.jti }); } catch (e) { if (e?.code === '23505') throw no(); throw e; } }
  return u;
}
