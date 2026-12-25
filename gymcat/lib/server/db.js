// One small repository over Postgres. Production: DATABASE_URL (Supabase). Local dev without it: an embedded Postgres in .data/.
import fs from 'node:fs';
import path from 'node:path';

const TABLES = ['saas_plans', 'gyms', 'gym_media', 'users', 'plans', 'members', 'memberships', 'payments', 'pay_orders', 'leads', 'expenses', 'staff', 'workouts', 'workout_sets', 'posts', 'post_photos', 'post_likes', 'post_reports', 'connections', 'saas_orders', 'saas_payments', 'settings', 'used_links', 'login_attempts'];
const ident = s => { if (!/^[a-z_]+$/.test(s)) throw new Error('Bad identifier ' + s); return `"${s}"`; };
const table = t => { if (!TABLES.includes(t)) throw new Error('Unknown table ' + t); return ident(t); };
const OPS = { gte: '>=', lte: '<=' };
function where(w, args) {
  const c = [];
  for (const [k, v] of Object.entries(w)) {
    if (v === undefined) throw new Error('Missing value for ' + k); // never let an empty filter widen a query
    if (v === null) c.push(`${ident(k)} is null`);
    else if (v.in) { if (!v.in.length) c.push('false'); else c.push(`${ident(k)} in (${v.in.map(x => (args.push(x), '$' + args.length))})`); }
    else if (typeof v === 'object') for (const [op, x] of Object.entries(v)) { args.push(x); c.push(`${ident(k)} ${OPS[op]} $${args.length}`); }
    else { args.push(v); c.push(`${ident(k)} = $${args.length}`); }
  }
  return c.length ? ' where ' + c.join(' and ') : '';
}

const VIEW = `select m.*, l.id membership_id, l.plan_id, l.plan_name, l.price plan_price, l.start_date, l.end_date,
  (select min(s.start_date) from memberships s where s.gym_id = $1 and s.member_id = m.id and s.kind = 'gym' and s.end_date >= $2) cover_start,
  coalesce(b.total, 0) - coalesce(p.total, 0) due, coalesce(b.pt, 0) - coalesce(p.pt, 0) pt_due,
  t.id pt_id, t.plan_id pt_plan_id, t.plan_name pt_name, t.sessions pt_sessions, t.trainer_id pt_trainer_id, t.start_date pt_start, t.end_date pt_end,
  (select min(s.start_date) from memberships s where s.gym_id = $1 and s.member_id = m.id and s.kind = 'pt' and s.end_date >= $2) pt_from
  from members m
  left join lateral (select * from memberships s where s.gym_id = $1 and s.member_id = m.id and s.kind = 'gym' order by s.end_date desc limit 1) l on true
  left join lateral (select * from memberships s where s.gym_id = $1 and s.member_id = m.id and s.kind = 'pt' order by s.end_date desc limit 1) t on true
  left join (select member_id, sum(price + fee) total, sum(price + fee) filter (where kind = 'pt') pt from memberships where gym_id = $1 group by 1) b on b.member_id = m.id
  left join (select y.member_id, sum(y.amount) total, sum(y.amount) filter (where s.kind = 'pt') pt from payments y join memberships s on s.id = y.membership_id where y.gym_id = $1 and y.voided_at is null group by 1) p on p.member_id = m.id
  where m.gym_id = $1 and m.archived_at is null order by m.name`;

function repo(run, begin) {
  return {
    async find(t, w = {}, { order, desc, limit, lock } = {}) { const a = [], q = `select * from ${table(t)}${where(w, a)}${order ? ` order by ${ident(order)}${desc ? ' desc' : ''}` : ''}${limit ? ` limit ${Number(limit)}` : ''}${lock ? ' for update' : ''}`; return run(q, a); },
    async one(t, w, o) { return (await this.find(t, w, { ...o, limit: 1 }))[0] || null; },
    async count(t, w) { const a = []; return (await run(`select count(*)::int n from ${table(t)}${where(w, a)}`, a))[0].n; },
    async insert(t, v) { const k = Object.keys(v); return (await run(`insert into ${table(t)} (${k.map(ident)}) values (${k.map((_, i) => '$' + (i + 1))}) returning *`, Object.values(v)))[0]; },
    async update(t, w, v) { const k = Object.keys(v), a = Object.values(v); return run(`update ${table(t)} set ${k.map((x, i) => `${ident(x)} = $${i + 1}`)}${where(w, a)} returning *`, a); },
    async remove(t, w) { if (!Object.keys(w).length) throw new Error('Refusing to delete everything'); const a = []; await run(`delete from ${table(t)}${where(w, a)}`, a); },
    members: (g, today) => run(VIEW, [g, today]),
    months: (g, from) => run(`select coalesce(a.m, b.m) "month", coalesce(a.t, 0) collected, coalesce(b.t, 0) spent from
      (select to_char(paid_on, 'YYYY-MM') m, sum(amount) t from payments where gym_id = $1 and paid_on >= $2 and voided_at is null group by 1) a
      full join (select to_char(spent_on, 'YYYY-MM') m, sum(amount) t from expenses where gym_id = $1 and spent_on >= $2 group by 1) b on a.m = b.m order by 1`, [g, from]),
    gyms: () => run(`select g.*, u.name owner_name, u.email owner_email, coalesce(m.n, 0)::int members, coalesce(m.w, 0)::int joined_30, k.last_day last_fee
      from gyms g left join lateral (select name, email from users where gym_id = g.id and role = 'owner' limit 1) u on true
      left join (select gym_id, count(*) n, count(*) filter (where created_at > now() - interval '30 days') w from members where archived_at is null group by 1) m on m.gym_id = g.id
      left join (select gym_id, max(paid_on) last_day from payments where voided_at is null group by 1) k on k.gym_id = g.id order by g.created_at desc`, []),
    tx: begin,
  };
}

// Dates stay 'YYYY-MM-DD' strings, money becomes numbers, timestamps ISO strings.
const stamp = v => new Date(v).toISOString();
async function connect() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import('postgres');
    const type = (oid, parse) => ({ to: oid, from: [oid], serialize: String, parse });
    const sql = postgres(url, { prepare: false, max: 5, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require', onnotice() {}, types: { day: type(1082, v => v), numeric: type(1700, Number), stamp: { ...type(1184, stamp), serialize: v => v instanceof Date ? v.toISOString() : v } } });
    const on = s => async (q, a) => [...await s.unsafe(q, a)];
    return { repo: repo(on(sql), fn => sql.begin(t => fn(repo(on(t))))), script: q => sql.unsafe(q), end: () => sql.end() };
  }
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_LOCAL_DB) throw new Error('Set DATABASE_URL to your Supabase connection string.');
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = path.join(process.cwd(), '.data'); fs.mkdirSync(dir, { recursive: true });
  const db = await PGlite.create(path.join(dir, 'pg'), { parsers: { 1082: v => v, 1700: Number, 1184: stamp } });
  const on = s => async (q, a) => (await s.query(q, a)).rows;
  const c = { repo: repo(on(db), fn => db.transaction(t => fn(repo(on(t))))), script: q => db.exec(q), end: () => db.close() };
  await c.script(fs.readFileSync(path.join(process.cwd(), 'db/schema.sql'), 'utf8'));
  if (!await c.repo.count('gyms', {})) await fillSample(c.repo);
  return c;
}
export async function fillSample(r) {
  const { sample } = await import('../sample.js'), { default: bcrypt } = await import('bcryptjs'), h = await bcrypt.hash('demo1234', 10);
  await r.tx(async t => { for (const [name, rows] of Object.entries(sample(h, h))) for (const row of rows) await t.insert(name, row); });
}
export const getDb = () => (globalThis.__gymcatDb ||= connect().catch(e => { globalThis.__gymcatDb = null; throw e; }));
