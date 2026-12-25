// A gym with a custom-coded website: on that gym's own address, visitors get that site (its own Vercel project),
// while sign-in, member pages, payments and the dashboard are still answered here. The address bar never changes.
import { NextResponse } from 'next/server';
import { getDb } from './lib/server/db.js';
import { gymForHost } from './lib/server/host.js';

// Everything else on a gym's address, including the design's own /api routes, belongs to the custom site.
const OURS = /^\/(login|m|pay|g|_gymcat)(\/|$)|^\/api\/(rpc|site|media|photo|razorpay|link|summary)(\/|$)/;
const PRIVATE = /^\s*(session|member)=/;
const seen = new Map(), KEEP = 30_000;

async function customSite(host) {
  const hit = seen.get(host); if (hit && hit.until > Date.now()) return hit.url;
  const g = await gymForHost((await getDb()).repo, host), url = g?.custom_site && g.site_on && g.status !== 'suspended' ? g.custom_site : null;
  if (seen.size > 2000) seen.clear();
  seen.set(host, { url, until: Date.now() + KEEP }); return url;
}
export async function proxy(req) {
  const { pathname, search } = req.nextUrl; if (OURS.test(pathname)) return NextResponse.next();
  let to; try { to = await customSite(req.headers.get('host')); } catch (e) { console.error(e); }
  if (!to) return NextResponse.next();
  // Sign-in cookies stay here. The design never receives them.
  const headers = new Headers(req.headers), kept = (headers.get('cookie') || '').split(';').filter(c => c.trim() && !PRIVATE.test(c)).join(';');
  if (kept) headers.set('cookie', kept); else headers.delete('cookie');
  return NextResponse.rewrite(new URL(pathname + search, to), { request: { headers } });
}
