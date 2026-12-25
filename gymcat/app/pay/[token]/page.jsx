import PayPage from '../../../components/pay.jsx';
import { getDb } from '../../../lib/server/db.js';
import { byToken } from '../../../lib/actions.js';
import { notFound } from 'next/navigation';
import { brandMeta, onAdminHost } from '../../../lib/server/brand.js';
import { money } from '../../../lib/core.js';
export const dynamic = 'force-dynamic';
// WhatsApp shows this title as the card under the message.
export async function generateMetadata({ params }) {
  const base = { title: 'Pay your gym', robots: { index: false, follow: false }, referrer: 'no-referrer' };
  try { const { gym, owed } = await byToken((await getDb()).repo, (await params).token), title = owed ? `Pay ${money(owed.amount, gym.currency)} to ${gym.name}` : gym.name; return { ...brandMeta(gym, title), ...base, title }; } catch { return base; }
}
export default async function Page({ params }) { if (await onAdminHost()) notFound(); return <PayPage token={(await params).token} />; }
