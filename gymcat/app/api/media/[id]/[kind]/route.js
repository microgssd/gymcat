import { getDb } from '../../../../../lib/server/db.js';
import { MEDIA } from '../../../../../lib/actions.js';
export const runtime = 'nodejs';
export async function GET(_, { params }) {
  const { id, kind } = await params, none = new Response('Not found', { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(id) || !MEDIA.includes(kind)) return none;
  const m = await (await getDb()).repo.one('gym_media', { gym_id: id, kind });
  return m ? new Response(Buffer.from(m.data, 'base64'), { headers: { 'content-type': m.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } }) : none;
}
