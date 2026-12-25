// Which gym a web address belongs to. ROOT_DOMAIN=yourdomain.com gives every gym steelyard.yourdomain.com.
const root = () => (process.env.ROOT_DOMAIN || '').toLowerCase();
// ADMIN_HOST=gyms.itsayan.online keeps your own address for the super admin alone. Gyms and members never work there.
const admin = () => (process.env.ADMIN_HOST || '').toLowerCase();
export const adminHost = host => !!admin() && String(host || '').toLowerCase().replace(/:\d+$/, '') === admin();
export const ownHost = h => h === admin() || (!!root() && (h === root() || h.endsWith('.' + root())));
export const siteUrl = g => g.custom_domain && g.domain_live ? 'https://' + g.custom_domain : root() ? `https://${g.slug}.${root()}` : null;
export async function gymForHost(repo, host) {
  const h = String(host || '').toLowerCase().replace(/:\d+$/, '');
  if (!h || h === admin() || h === 'localhost' || h === root() || h === 'www.' + root()) return null;
  if (root() && h.endsWith('.' + root())) return repo.one('gyms', { slug: h.slice(0, -root().length - 1) });
  return repo.one('gyms', { custom_domain: h.replace(/^www\./, ''), domain_live: true });
}
