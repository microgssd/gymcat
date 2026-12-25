import { cookieLang } from '../../../../lib/server/lang.js';
import { notFound } from 'next/navigation';
import App from '../../../../components/App.jsx';
import { slugSite, brandMeta } from '../../../../lib/server/brand.js';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) { const s = await slugSite((await params).slug); return s ? brandMeta(s.gym) : { title: 'Not found' }; }
export default async function Page({ params }) { const s = await slugSite((await params).slug); if (!s) notFound(); return <App brand={s.gym} lang={await cookieLang()} />; }
