// GET /api/summary with "Authorization: Bearer ..." returns totals for your own website. Call it from your server only.
import { getDb } from '../../../lib/server/db.js';
import { linkUser } from '../../../lib/server/link.js';
import { gymForHost } from '../../../lib/server/host.js';
import { summary } from '../../../lib/actions.js';
import { UserError } from '../../../lib/core.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const head = { 'cache-control': 'no-store' };
  try {
    const { repo } = await getDb(); if (await gymForHost(repo, req.headers.get('host'))) return new Response('Not found', { status: 404 });
    const u = await linkUser(repo, (req.headers.get('authorization') || '').replace(/^Bearer /i, ''), 'gym-summary', false);
    return Response.json(await summary(repo, u), { headers: head });
  } catch (e) { if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status, headers: head }); console.error(e); return Response.json({ error: 'Something went wrong.' }, { status: 500, headers: head }); }
}
