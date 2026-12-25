import { cookieLang } from '../lib/server/lang.js';
import App from '../components/App.jsx';
import Site from '../components/site.jsx';
import { hostSite, brandMeta } from '../lib/server/brand.js';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { const s = await hostSite(); return s ? brandMeta(s.gym) : {}; }
// On a gym's own address this is its opening page. On yours it is the app.
export default async function Page() { const s = await hostSite(); return s ? s.gym.site_on ? <Site data={s} login="/login" /> : <App brand={s.gym} lang={await cookieLang()} /> : <App lang={await cookieLang()} />; }
