import { cookieLang } from '../../../lib/server/lang.js';
import { notFound, redirect } from 'next/navigation';
import App from '../../../components/App.jsx';
import Site from '../../../components/site.jsx';
import { slugSite, brandMeta, customAt } from '../../../lib/server/brand.js';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) { const s = await slugSite((await params).slug); return s ? brandMeta(s.gym) : { title: 'Not found' }; }
export default async function Page({ params }) { const s = await slugSite((await params).slug); if (!s) notFound(); const own = s.gym.site_on && await customAt(s.gym.slug); if (own) redirect(own); return s.gym.site_on ? <Site data={s} login={`/g/${s.gym.slug}/login`} /> : <App brand={s.gym} lang={await cookieLang()} />; }
