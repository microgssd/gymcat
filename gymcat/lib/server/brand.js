import { headers } from 'next/headers';
import { getDb } from './db.js';
import { adminHost, gymForHost, siteUrl } from './host.js';
import { site } from '../actions.js';
import { mediaUrl } from '../client.js';
export async function hostSite() { const { repo } = await getDb(), g = await gymForHost(repo, (await headers()).get('host')); return g ? site(repo, { id: g.id }).catch(() => null) : null; }
export const onAdminHost = async () => adminHost((await headers()).get('host'));
export async function slugSite(slug) { if (await onAdminHost()) return null; return site((await getDb()).repo, { slug: String(slug) }).catch(() => null); }
// Without its own domain yet, a gym's custom website opens at its Vercel address.
export async function customAt(slug) { const g = await (await getDb()).repo.one('gyms', { slug: String(slug) }); return g?.custom_site ? siteUrl(g) || g.custom_site : null; }
// Browser tab, home screen icon and link previews all carry the gym's name and logo.
export const brandMeta = (gym, title = gym.name, more = {}) => { const logo = mediaUrl(gym, 'logo'), pic = mediaUrl(gym, 'banner') || mediaUrl(gym, 'cover') || logo; return { title, description: gym.site_headline || gym.name, applicationName: gym.name, appleWebApp: { title: gym.name }, icons: logo ? { icon: logo, apple: logo } : { icon: 'data:,' }, openGraph: { title, siteName: gym.name, description: gym.site_headline || undefined, images: pic ? [pic] : undefined }, ...more }; };
