import { getDb } from '../../../../lib/server/db.js';
import { currentUser } from '../../../../lib/server/auth.js';
import { memberClaims, proves } from '../../../../lib/server/member.js';
import { canSee } from '../../../../lib/social.js';
export const runtime = 'nodejs';
// A photo opens only for people allowed to see that post, never by guessing its address.
export async function GET(_, { params }) {
  const { id } = await params, none = new Response('Not found', { status: 404 }); if (!/^[0-9a-f-]{36}$/.test(id)) return none;
  const { repo } = await getDb(), claims = await memberClaims(), me = claims && await repo.one('members', { id: claims.sub, archived_at: null }); let ok = null;
  if (me && proves(claims)(me)) { const gym = await repo.one('gyms', { id: me.gym_id }); if (gym.status !== 'suspended') ok = await canSee(repo, gym, me, id); }
  if (!ok) { const u = await currentUser(repo); if (u?.gym_id && u.role !== 'desk') { const p = await repo.one('posts', { id, gym_id: u.gym_id }); if (p && (p.audience === 'gym' || await repo.count('post_reports', { post_id: id, gym_id: u.gym_id }))) ok = p; } }
  const f = ok && await repo.one('post_photos', { post_id: id, gym_id: ok.gym_id });
  return f ? new Response(Buffer.from(f.data, 'base64'), { headers: { 'content-type': f.mime, 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } }) : none;
}
