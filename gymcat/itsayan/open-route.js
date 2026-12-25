// Copy to itsayan as app/admin/gyms/open/route.js (or wherever its admin pages live).
import { gymSignInUrl } from '../../../../lib/gyms.js'; // adjust the path
import { requireAdmin } from '../../../../lib/auth.js'; // REPLACE with itsayan's own admin check

export const dynamic = 'force-dynamic';
// POST, so a page preview or a link on another site can never trigger it.
export async function POST(req) {
  const origin = req.headers.get('origin');
  if (!origin || new URL(origin).host !== req.headers.get('host')) return new Response('Not allowed', { status: 403 });
  if (!(await requireAdmin())) return new Response('Not allowed', { status: 403 }); // must be the site owner, not a client login
  return new Response(null, { status: 303, headers: { location: await gymSignInUrl(), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}
