import MemberPage from '../../../components/member.jsx';
import { getDb } from '../../../lib/server/db.js';
import { byToken } from '../../../lib/actions.js';
import { notFound } from 'next/navigation';
import { brandMeta, onAdminHost } from '../../../lib/server/brand.js';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) { const base = { robots: { index: false, follow: false }, referrer: 'no-referrer' }; try { const { gym } = await byToken((await getDb()).repo, (await params).token); return { ...brandMeta(gym, `My membership at ${gym.name}`), ...base }; } catch { return { title: 'My membership', ...base }; } }
export default async function Page({ params }) { if (await onAdminHost()) notFound(); return <MemberPage token={(await params).token} />; }
