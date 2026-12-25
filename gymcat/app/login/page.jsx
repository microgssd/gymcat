import { cookieLang } from '../../lib/server/lang.js';
import App from '../../components/App.jsx';
import { hostSite, brandMeta } from '../../lib/server/brand.js';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { const s = await hostSite(); return s ? brandMeta(s.gym) : {}; }
export default async function Page() { return <App brand={(await hostSite())?.gym} lang={await cookieLang()} />; }
