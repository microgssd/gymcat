// GET /api/site on a gym's own address: the public details a custom-coded website can show. Nothing private.
import { hostSite } from '../../../lib/server/brand.js';
import { mediaUrl } from '../../../lib/client.js';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  const s = await hostSite().catch(() => null); if (!s?.gym.site_on) return Response.json({ error: 'This page is not available.' }, { status: 404 });
  const { slug, name, city, address, phone, phone_code, currency, brand_color, site_headline, site_about, site_hours, site_instagram } = s.gym;
  return Response.json({ gym: { slug, name, city, address, phone, phone_code, currency, brand_color, headline: site_headline, about: site_about, hours: site_hours, instagram: site_instagram, logo: mediaUrl(s.gym, 'logo'), cover: mediaUrl(s.gym, 'cover') }, plans: s.plans }, { headers: { 'cache-control': 'public, max-age=60' } });
}
