export const DEMO = false;
import { mediaV } from './core.js';
export const mediaUrl = (gym, kind) => { const v = mediaV(gym, kind); return v ? `/api/media/${gym.id}/${kind}?v=${v}` : null; };
export const photoUrl = id => `/api/photo/${id}`;
export async function call(action, payload) {
  let r; try { r = await fetch('/api/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, payload }) }); } catch { throw new Error('No connection. Check your internet and try again.'); }
  const j = await r.json().catch(() => ({ error: 'Something went wrong. Try again.' }));
  if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status });
  return j.data;
}
