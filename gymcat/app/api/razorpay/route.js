// Webhook: covers owners who close the tab right after paying. Subscribe it to "order.paid".
import { getDb } from '../../../lib/server/db.js';
import { signed, settle } from '../../../lib/server/razorpay.js';
export const runtime = 'nodejs';
export async function POST(req) {
  const body = await req.text();
  if (!signed(body, req.headers.get('x-razorpay-signature'), process.env.RAZORPAY_WEBHOOK_SECRET)) return new Response('Bad signature', { status: 401 });
  const e = JSON.parse(body);
  if (e.event === 'order.paid') { try { await settle((await getDb()).repo, e.payload.order.entity.id, e.payload.payment.entity.id); } catch (x) { if (x.status !== 404) throw x; } }
  return new Response('ok');
}
