// GET /api/link?t=... signs the super admin in, then opens the dashboard.
import { getDb } from '../../../lib/server/db.js';
import { linkUser } from '../../../lib/server/link.js';
import { openSession } from '../../../lib/server/auth.js';
import { gymForHost } from '../../../lib/server/host.js';
import { UserError } from '../../../lib/core.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const HEAD = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
export async function GET(req) {
  try {
    const { repo } = await getDb(); if (await gymForHost(repo, req.headers.get('host'))) return new Response('Not found', { status: 404 });
    await openSession(repo, await linkUser(repo, new URL(req.url).searchParams.get('t'), 'gym-signin', true));
    return new Response(null, { status: 303, headers: { ...HEAD, location: '/' } });
  } catch (e) {
    if (e instanceof UserError) return e.status === 404 ? new Response('Not found', { status: 404 }) : new Response(null, { status: 303, headers: { ...HEAD, location: '/' } }); // the normal sign-in form
    console.error(e); return new Response('Something went wrong. Try again.', { status: 500 });
  }
}
