import { getDb } from '../../../lib/server/db.js';
import { AUTH, currentUser, env } from '../../../lib/server/auth.js';
import { createOrder, verify, memberOrder, memberVerify, memberCheck, gymSync } from '../../../lib/server/razorpay.js';
import { dispatch, portal, claim, site, enquire } from '../../../lib/actions.js';
import { meDispatch } from '../../../lib/social.js';
import { setPin, enterPin, memberClaims, proves } from '../../../lib/server/member.js';
import { gymForHost } from '../../../lib/server/host.js';
import { UserError } from '../../../lib/core.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAY = { 'billing.order': createOrder, 'billing.verify': verify };
const MEMBER = { 'pin.set': setPin, 'pin.enter': enterPin, 'portal.load': (repo, p) => portal(repo, p.token), 'pay.claim': claim, 'site.load': (repo, p) => site(repo, { slug: String(p.slug || '') }), 'site.enquire': enquire, 'pay.order': memberOrder, 'pay.verify': memberVerify, 'pay.check': memberCheck };
export async function POST(req) {
  try {
    // Same-origin JSON only, on top of the SameSite cookie.
    const origin = req.headers.get('origin');
    if (!req.headers.get('content-type')?.startsWith('application/json') || (origin && new URL(origin).host !== req.headers.get('host'))) throw new UserError('Bad request.', 403);
    const { action, payload } = await req.json(), p = payload && typeof payload === 'object' ? payload : {}, { repo } = await getDb();
    if (String(action).startsWith('me.')) return Response.json({ data: (await meDispatch(repo, action, p, proves(await memberClaims()))) ?? null });
    if (Object.hasOwn(AUTH, action)) return Response.json({ data: await AUTH[action](repo, p, await gymForHost(repo, req.headers.get('host'))) });
    if (Object.hasOwn(MEMBER, action)) return Response.json({ data: (await MEMBER[action](repo, p)) ?? null }); // the link itself is the key
    const user = await currentUser(repo);
    if (action === 'pay.sync') return Response.json({ data: await gymSync(repo, user) });
    if (Object.hasOwn(PAY, action)) { if (user?.role !== 'owner') throw new UserError('Only the gym owner can pay.', 403); return Response.json({ data: await PAY[action](repo, user, p) }); }
    return Response.json({ data: (await dispatch({ repo, env, user }, action, p)) ?? null });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    if (e?.code === '23505') return Response.json({ error: 'That already exists.' }, { status: 409 });
    if (e?.code === '22P02' || e?.code === '23503') return Response.json({ error: 'That record no longer exists.' }, { status: 404 });
    console.error(e);
    return Response.json({ error: 'Something went wrong on the server. Try again.' }, { status: 500 });
  }
}
