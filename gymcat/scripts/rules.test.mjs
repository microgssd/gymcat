// npm test – runs the business rules on a throwaway Postgres.
import { createHmac } from 'node:crypto'; import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { portal, claim, summary, site, enquire, dispatch, createGym, applySaasPayment } from '../lib/actions.js'; import { addDays, brandVars, contrast, dayIn, designOf, mediaV, periodEnd } from '../lib/core.js'; import { settle, memberOrder, memberVerify, memberCheck, seal, checkKeys } from '../lib/server/razorpay.js'; import { meDispatch, canSee } from '../lib/social.js'; import { siteUrl, ownHost, gymForHost, adminHost } from '../lib/server/host.js'; import { linkUser } from '../lib/server/link.js'; import { SignJWT } from 'jose'; import EmbeddedPostgres from 'embedded-postgres';
let db, repo, pg, A, B, admin; const env = { siteUrl, ownHost, seal, checkKeys, hash: async p => 'h:' + p }, today = dayIn(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lb-'));
const as = (u, a, p) => dispatch({ repo, env, user: u }, a, p), no = (f, re) => assert.rejects(f, re);
before(async () => {
  fs.rmSync(dir, { recursive: true }); pg = new EmbeddedPostgres({ databaseDir: dir, port: 54329, user: 'postgres', password: 'x', persistent: false, createPostgresUser: process.getuid?.() === 0, onLog() {}, onError() {} });
  await pg.initialise(); await pg.start(); process.env.DATABASE_URL = 'postgresql://postgres:x@localhost:54329/postgres';
  db = await (await import('../lib/server/db.js')).getDb(); repo = db.repo; const sql = fs.readFileSync('db/schema.sql', 'utf8'); await db.script(sql); await db.script(sql);
  await repo.insert('saas_plans', { id: crypto.randomUUID(), name: 'Tiny', price: 500, member_limit: 2, login_limit: 2, sort: 0 });
  const mk = async n => (await createGym(repo, env, { gym: n, owner: n, email: n + '@x.test', password: 'password1' })).user; A = await mk('aaa'); B = await mk('bbb');
  admin = await repo.insert('users', { id: crypto.randomUUID(), name: 'SA', email: 'sa@x.test', password_hash: 'x', role: 'admin' });
});
after(async () => { await db.end(); await pg.stop(); });
test('month ends', () => { assert.equal(periodEnd('2026-01-05', 1), '2026-02-04'); assert.equal(periodEnd('2026-01-31', 1), '2026-02-28'); assert.equal(periodEnd('2026-12-01', 1), '2026-12-31'); assert.equal(periodEnd('2026-12-24', 1, 'day'), '2026-12-24'); });
let plan, m;
test('register, part payment, collect, renew, cancel', async () => {
  plan = await as(A, 'plan.save', { name: 'Monthly', price: '1000', duration: '1', unit: 'month' });
  m = (await as(A, 'member.create', { name: 'One', phone: '5550000001', plan_id: plan.id, fee: '200', paid: '700', method: 'UPI' })).id;
  await no(as(A, 'member.create', { name: 'Dup', phone: '555-000-0001', plan_id: plan.id }), /already registered/);
  let d = await as(A, 'gym.load'); assert.equal(d.members[0].due, 500); assert.equal(d.members[0].code, 1001); assert.equal(d.payments[0].receipt_no, 1); assert.equal(d.months[0].collected, 700);
  await no(as(A, 'payment.add', { member_id: m, amount: 600, method: 'Cash' }), /Only 500/);
  await as(A, 'payment.add', { member_id: m, amount: 500, method: 'Cash' });
  await no(as(A, 'member.renew', { id: m, plan_id: plan.id, start_date: today }), /runs until/);
  await as(A, 'member.renew', { id: m, plan_id: plan.id, start_date: addDays(d.members[0].end_date, 1), paid: 1000, method: 'UPI' });
  const g = await as(A, 'member.get', { id: m }); assert.equal(g.due, 0); assert.equal(g.memberships.length, 2); assert.equal(g.payments.length, 3);
  await as(A, 'payment.void', { id: g.payments[0].id }); assert.equal((await as(A, 'member.get', { id: m })).due, 1000);
});
test('freezing gives the days back', async () => {
  const before_ = (await as(A, 'member.get', { id: m })).end_date; await as(A, 'member.freeze', { id: m });
  await repo.update('memberships', { member_id: m, start_date: today }, { start_date: addDays(today, -10) }); await repo.update('members', { id: m }, { frozen_on: addDays(today, -5) }); await as(A, 'member.unfreeze', { id: m }); assert.equal((await as(A, 'member.get', { id: m })).end_date, addDays(before_, 5));
});
test('one gym can never reach another', async () => {
  assert.equal((await as(B, 'gym.load')).members.length, 0); await no(as(B, 'member.get', { id: m }), /no longer exists/); await no(as(B, 'member.archive', { id: m }), /no longer exists/); await no(as(B, 'payment.add', { member_id: m, amount: 1, method: 'UPI' }), /no longer exists/);
  await no(as(B, 'plan.save', { id: plan.id, name: 'x', price: 1, duration: 1, unit: 'day' }), /no longer exists/); await no(as(B, 'member.create', { name: 'z', phone: '5550000009', plan_id: plan.id, gym_id: A.gym_id }), /no longer exists/); await no(as(A, 'admin.load'), /Not allowed/); await no(as(null, 'gym.load'), /Sign in/);
  await no(as(A, 'member.get', {}), /no longer exists/); await as(A, 'member.get', { id: m });
});
test('a member sees only their own page', async () => {
  const { token } = await as(A, 'member.link', { id: m }), x = await portal(repo, token); assert.equal(x.member.name, 'One'); assert.equal(x.member.notes, undefined); assert.equal(x.member.phone, undefined); assert.equal((await as(A, 'member.link', { id: m })).token, token);
  await no(as(B, 'member.link', { id: m }), /no longer exists/); await no(portal(repo, undefined), /no longer works/); assert.equal((await as(A, 'gym.load')).members[0].portal_token, undefined);
  const n = await as(A, 'member.link', { id: m, reset: true }); await no(portal(repo, token), /no longer works/); await portal(repo, n.token);
});
test('front desk limits and plan limits', async () => {
  await as(A, 'login.create', { name: 'D', email: 'd@x.test', password: 'password1', role: 'desk' }); const D = await repo.one('users', { email: 'd@x.test' }), d = await as(D, 'gym.load');
  assert.deepEqual(d.months, []); assert.deepEqual(d.logins, []); assert.deepEqual(d.saas_payments, []); await no(as(D, 'expense.save', {}), /does not have access/); await no(as(D, 'payment.void', {}), /does not have access/);
  await no(as(A, 'login.create', { name: 'E', email: 'e@x.test', password: 'password1', role: 'desk' }), /includes 2 logins/);
  await as(A, 'member.create', { name: 'Two', phone: '5550000002', plan_id: plan.id }); await no(as(A, 'member.create', { name: 'Three', phone: '5550000003', plan_id: plan.id }), /holds 2 members/);
});
test('receipts stay unique when two desks collect at once', async () => { const x = (await as(A, 'gym.load')).members.find(q => q.name === 'Two'); await Promise.all([1, 2, 3, 4].map(() => as(A, 'payment.add', { member_id: x.id, amount: 100, method: 'Cash' }))); assert.equal((await as(A, 'member.get', { id: x.id })).due, 600); });
test('member pays by UPI and the gym confirms', async () => {
  const x = (await as(A, 'gym.load')).members.find(q => q.name === 'Two'), { token } = await as(A, 'member.link', { id: x.id }); await no(claim(repo, { token }), /nothing to pay/);
  await no(as(A, 'gym.paying', { upi_id: 'nope' }), /does not look right/); await as(A, 'gym.paying', { upi_id: 'gym@okaxis' }); await claim(repo, { token, reference: '123' }); await claim(repo, { token });
  let d = await as(A, 'gym.load'); assert.equal(d.claims.length, 1); assert.equal(d.claims[0].amount, 600); assert.equal((await portal(repo, token)).pay.claimed, true); assert.equal(d.members.find(q => q.id === x.id).due, 600);
  await no(as(B, 'claim.accept', { id: d.claims[0].id }), /no longer exists/); await as(A, 'claim.accept', { id: d.claims[0].id }); d = await as(A, 'gym.load'); assert.equal(d.claims.length, 0); assert.equal(d.members.find(q => q.id === x.id).due, 0); assert.equal(d.payments[0].note, '123');
});
test('member pays online: verified, counted once, renewal extends', async () => {
  const real = globalThis.fetch; let n = 0, items = []; globalThis.fetch = async (u, o) => { const auth = Buffer.from(o.headers.authorization.slice(6), 'base64').toString(); if (auth !== 'rzp_test_abc:topsecret') return new Response('{}', { status: 401 }); return Response.json(u.endsWith('/orders') ? { id: 'order_m' + ++n, amount: JSON.parse(o.body).amount } : { items }); };
  try {
    await no(as(A, 'gym.paying', { upi_id: '', razorpay_key: 'rzp_test_abc', razorpay_secret: 'wrong' }), /did not accept/); await as(A, 'gym.paying', { upi_id: 'gym@okaxis', razorpay_key: 'rzp_test_abc', razorpay_secret: 'topsecret' });
    let d = await as(A, 'gym.load'); assert.equal(d.gym.online_pay, true); assert.equal(d.gym.razorpay_secret, undefined); assert.ok(!JSON.stringify(await as(admin, 'admin.load')).includes('razorpay_secret')); assert.ok(!(await repo.one('gyms', { id: A.gym_id })).razorpay_secret.includes('topsecret'));
    const x = d.members.find(q => q.name === 'Two'), { token } = await as(A, 'member.link', { id: x.id }), ms = await repo.one('memberships', { member_id: x.id }), end = addDays(today, 2); await repo.update('memberships', { id: ms.id }, { start_date: addDays(today, -20), end_date: end });
    assert.equal((await portal(repo, token)).pay.owed.kind, 'renew'); const o = await memberOrder(repo, { token }); assert.equal(o.amount, 100000);
    await no(memberVerify(repo, { token, razorpay_order_id: o.order_id, razorpay_payment_id: 'pay_a', razorpay_signature: 'bad' }), /could not be verified/);
    const sig = createHmac('sha256', 'topsecret').update(o.order_id + '|pay_a').digest('hex'), v = { token, razorpay_order_id: o.order_id, razorpay_payment_id: 'pay_a', razorpay_signature: sig }; await Promise.all([memberVerify(repo, v), memberVerify(repo, v)]);
    d = await as(A, 'member.get', { id: x.id }); assert.equal(d.memberships.length, 2); assert.equal(d.end_date, periodEnd(addDays(end, 1), 1)); assert.equal(d.due, 0); assert.equal(d.payments[0].method, 'Razorpay');
    await repo.update('memberships', { member_id: x.id, start_date: addDays(end, 1) }, { price: 1300 }); await memberOrder(repo, { token }); assert.equal(await memberCheck(repo, { token }), 0); items = [{ id: 'pay_b', status: 'captured' }]; assert.equal(await memberCheck(repo, { token }), 1); assert.equal(await memberCheck(repo, { token }), 0); assert.equal((await as(A, 'member.get', { id: x.id })).due, 0);
  } finally { globalThis.fetch = real; }
});
test('white label: own page, own address, nothing leaks', async () => {
  assert.equal((await as(A, 'gym.load')).gym.slug, 'aaa'); const C = (await createGym(repo, env, { gym: 'AAA', owner: 'c', email: 'c@x.test', password: 'password1' })).gym; assert.equal(C.slug, 'aaa-2');
  let s = await site(repo, { slug: 'aaa' }); assert.equal(s.gym.site_on, false); assert.equal(s.gym.phone, undefined); await no(enquire(repo, { slug: 'aaa', name: 'x', phone: '5550001234' }), /not available/);
  const v = { slug: 'aaa', brand_color: '#F5B700', site_on: true, site_plans: true, site_headline: 'Lift', site_instagram: 'https://instagram.com/aaa_gym/' }; await as(A, 'site.save', v); await no(as(B, 'site.save', v), /already uses/); await no(as(B, 'site.save', { ...v, slug: 'admin' }), /web address/);
  s = await site(repo, { slug: 'aaa' }); assert.equal(s.gym.site_instagram, 'aaa_gym'); assert.equal(s.plans.length, 1); for (const k of ['email', 'saas_plan_id', 'paid_until', 'razorpay_key', 'upi_id']) assert.ok(!(k in s.gym), k);
  for (let i = 0; i < 2; i++) await enquire(repo, { slug: 'aaa', name: 'Walk In', phone: '5550001234' }); await enquire(repo, { slug: 'aaa', name: 'Bot', phone: '5550001235', website: 'spam' }); assert.equal((await as(A, 'gym.load')).leads.filter(l => l.source === 'Website').length, 1);
  await no(as(A, 'site.media', { kind: 'logo', data: 'data:image/svg+xml;base64,PHN2Zz4=' }), /PNG, JPG/); await no(as(A, 'site.media', { kind: 'logo', data: 'data:image/png;base64,PHNjcmlwdD4=' }), /PNG, JPG/); await as(A, 'site.media', { kind: 'logo', data: 'data:image/png;base64,iVBORw0KGgoAAAA=' }); assert.ok((await site(repo, { slug: 'aaa' })).gym.logo_v > 0);
  const D = await repo.one('users', { email: 'd@x.test' }); await no(as(D, 'site.save', v), /does not have access/);
  await as(A, 'site.domain', { domain: 'https://AAA-gym.in/' }); await no(as(B, 'site.domain', { domain: 'aaa-gym.in' }), /already in use/); assert.equal(await gymForHost(repo, 'aaa-gym.in'), null); await as(admin, 'admin.gym.domain', { gym_id: A.gym_id, live: true }); assert.equal((await gymForHost(repo, 'www.aaa-gym.in')).id, A.gym_id); assert.equal((await as(A, 'gym.load')).gym.site_url, 'https://aaa-gym.in');
  process.env.ROOT_DOMAIN = 'host.test'; assert.equal((await gymForHost(repo, 'bbb.host.test:443')).id, B.gym_id); assert.equal(await gymForHost(repo, 'host.test'), null); assert.equal((await as(B, 'gym.load')).gym.site_url, 'https://bbb.host.test'); delete process.env.ROOT_DOMAIN;
  for (const c of ['#ffff00', '#ffffff', '#000000', '#777777', '#f5b700', '#1746d1']) { const b = brandVars(c), [l, k] = b['--act'].match(/#\w{6}/g); assert.ok(contrast(b['--brand'], b['--brand-on']) >= 4.5, c); assert.ok(contrast(l, '#ffffff') >= 4.5 && contrast(k, '#1d1c20') >= 4.5 && contrast(b['--t0'], '#ffffff') >= 4.5, c); }
});
test('super admin designs a gym website', async () => {
  const gym_id = B.gym_id, img = 'data:image/jpeg;base64,/9j/AAAA', base = { gym_id, slug: 'bbb', brand_color: '#112233', site_on: true, site_plans: true, site_headline: 'Go\nbig' }, d = { style: 'own', letters: 'wide', color: '#C8F04A', words: '', theme: 'dark', align: 'center', grip: false, size: 4, shade: 40, x: 10, y: 90, line: 'Free first day', button: '' };
  await no(as(B, 'admin.site.load', { gym_id }), /Not allowed/); await no(as(B, 'site.media', { kind: 'banner', data: img }), /Choose a picture/); await no(as(admin, 'admin.site.media', { gym_id, kind: 'banner', data: 'data:image/svg+xml;base64,PHN2Zz4=' }), /PNG, JPG/); await no(as(admin, 'admin.site.save', { ...base, design: { ...d, color: 'red;}' } }), /colour/); await no(as(admin, 'admin.site.save', { ...base, design: { ...d, style: 'x' } }), /style/);
  await as(admin, 'admin.site.media', { gym_id, kind: 'banner', data: img }); await as(admin, 'admin.site.media', { gym_id, kind: 'shot_a', data: img }); await as(admin, 'admin.site.save', { ...base, design: d });
  const s = await site(repo, { slug: 'bbb' }), g = s.gym; assert.equal(designOf(g).color, '#c8f04a'); assert.equal(designOf(g).button, 'Join now'); assert.ok(mediaV(g, 'banner') && mediaV(g, 'shot_a') && !mediaV(g, 'banner_phone')); assert.ok(!JSON.stringify(s).includes('Tiny'));
  await as(admin, 'admin.site.media', { gym_id, kind: 'banner', data: null }); assert.equal(mediaV((await site(repo, { slug: 'bbb' })).gym, 'banner'), undefined); assert.ok((await as(admin, 'admin.site.load', { gym_id })).gym.razorpay_secret === undefined);
});
test('one-tap sign-in and totals for your own website', async () => {
  const key = 'k'.repeat(40), mk = (o = {}) => { const n = Math.floor(Date.now() / 1000) + (o.at || 0); return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setIssuer('itsayan').setAudience(o.aud || 'gym-signin').setSubject(o.sub || 'sa@x.test').setJti(o.jti || crypto.randomUUID()).setIssuedAt(n).setExpirationTime(n + (o.life || 60)).sign(new TextEncoder().encode(o.key || key)); }, bad = /not valid/;
  await no(linkUser(repo, await mk(), 'gym-signin', true), /Not found/); process.env.LINK_SECRET = key;
  const t = await mk(); assert.equal((await linkUser(repo, t, 'gym-signin', true)).role, 'admin'); await no(linkUser(repo, t, 'gym-signin', true), bad);
  const twice = await mk(), r = await Promise.allSettled([1, 2, 3].map(() => linkUser(repo, twice, 'gym-signin', true))); assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
  for (const o of [{ at: -120 }, { life: 3600 }, { key: 'z'.repeat(40) }, { aud: 'gym-summary' }, { sub: 'aaa@x.test' }, { sub: 'nobody@x.test' }]) await no(linkUser(repo, await mk(o), 'gym-signin', true), bad); await no(linkUser(repo, 'x', 'gym-signin', true), bad);
  const s = await summary(repo, await linkUser(repo, await mk({ aud: 'gym-summary' }), 'gym-summary')); assert.equal(s.gyms, 3); assert.ok(!/@x\.test|555/.test(JSON.stringify(s))); delete process.env.LINK_SECRET;
  process.env.ADMIN_HOST = 'gyms.me.test'; assert.ok(adminHost('gyms.me.test:443')); assert.equal(await gymForHost(repo, 'gyms.me.test'), null); await no(as(admin, 'admin.gym.domain.set', { gym_id: B.gym_id, domain: 'gyms.me.test' }), /domain the gym owns/);
  await as(admin, 'admin.gym.domain.set', { gym_id: B.gym_id, domain: 'https://www.bbb.in/' }); await as(admin, 'admin.gym.domain', { gym_id: B.gym_id, live: true }); assert.equal((await gymForHost(repo, 'bbb.in')).id, B.gym_id); delete process.env.ADMIN_HOST;
});
test('deleting a gym removes all of it and nothing else', async () => {
  const { gym, user } = await createGym(repo, env, { gym: 'Gone  Gym', owner: 'G', email: 'gone@x.test', password: 'password1' }), u = await repo.one('users', { id: user.id }), act = (a, p) => dispatch({ repo, env, user: u }, a, p);
  const pl = await act('plan.save', { name: 'M', price: '100', duration: '1', unit: 'month' }), pt = await act('plan.save', { name: 'PT', price: '50', duration: '1', unit: 'month', kind: 'pt' });
  await act('member.create', { name: 'Zed One', phone: '5550009001', plan_id: pl.id, pt_plan_id: pt.id, paid: '150', method: 'UPI' }); await act('staff.save', { name: 'S', job: 'Trainer' });
  const others = await repo.count('members', {}), mine = await repo.count('members', { gym_id: gym.id });
  await no(as(A, 'admin.gym.delete', { gym_id: gym.id, name: gym.name }), /Not allowed/); await no(as(admin, 'admin.gym.delete', { gym_id: gym.id, name: 'Gone' }), /exactly/); assert.ok(await repo.one('gyms', { id: gym.id }));
  await as(admin, 'admin.gym.delete', { gym_id: gym.id, name: 'gone gym ' });
  for (const t of ['users', 'plans', 'members', 'memberships', 'payments', 'staff']) assert.equal(await repo.count(t, { gym_id: gym.id }), 0, t); assert.ok(!await repo.one('gyms', { id: gym.id }));
  assert.equal(await repo.count('members', {}), others - mine); await createGym(repo, env, { gym: 'Gone Gym', owner: 'G', email: 'gone@x.test', password: 'password1' });
});
test('member app: bests, connections, privacy', async () => {
  const w = { gym_id: A.gym_id }; await repo.update('gyms', { id: A.gym_id }, { saas_plan_id: (await repo.insert('saas_plans', { id: crypto.randomUUID(), name: 'Big', price: 1, sort: 9 })).id });
  const mk = async (n, ph, dob) => { const { id } = await as(A, 'member.create', { name: n, phone: ph, plan_id: plan.id, dob }), { token } = await as(A, 'member.link', { id }); return { id, token }; }, P = await mk('Pia Rao', '5550002001'), Q = await mk('Quin Das', '5550002002'), R = await mk('Ria Sen', '5550002003'), K = await mk('Kid Roy', '5550002004', addDays(today, -365 * 15));
  const me = (x, a, p) => meDispatch(repo, a, { ...p, token: x.token }, () => true), img = 'data:image/jpeg;base64,/9j/AAAA', sq = (kg, reps = 5) => ({ items: [{ exercise: 'Squat', kind: 'weight', sets: [{ amount: kg, reps }] }] });
  await no(meDispatch(repo, 'me.load', { token: P.token }, () => false), /PIN/); await no(me(P, 'me.feed', {}), /Join the feed/);
  for (const x of [P, Q, R]) await me(x, 'me.social', { on: true }); await no(me(K, 'me.social', { on: true }), /18 and over/);
  assert.deepEqual((await me(P, 'me.workout.save', sq(40))).bests, []); await no(me(P, 'me.workout.save', sq(40, 0)), /how many reps/); await no(me(P, 'me.workout.save', sq(9999)), /Check the numbers/);
  await me(Q, 'me.connect', { id: P.id, do: 'ask' }); await no(me(Q, 'me.connect', { id: P.id, do: 'accept' }), /no longer open/); await me(P, 'me.connect', { id: Q.id, do: 'accept' });
  assert.deepEqual((await me(P, 'me.workout.save', sq(40))).bests, []); const b = (await me(P, 'me.workout.save', sq(42.5))).bests[0]; assert.equal(b.before, 40); assert.equal(b.shared, true);
  let q = await me(Q, 'me.load'); assert.equal(q.updates.length, 1); assert.equal(q.updates[0].name, 'Pia R.'); assert.ok(!JSON.stringify(q).includes('5550002001')); assert.equal((await me(R, 'me.feed', { tab: 'gym' })).length, 0); await no(me(R, 'me.like', { id: b.id, on: true }), /no longer exists/);
  await me(Q, 'me.like', { id: b.id, on: true }); await me(Q, 'me.like', { id: b.id, on: true }); assert.equal((await me(P, 'me.load')).posts[0].likes, 1);
  await no(me(Q, 'me.share', { id: b.id, audience: 'gym', photo: img }), /no longer exists/); await no(me(P, 'me.share', { id: b.id, audience: 'gym', photo: 'data:image/svg+xml;base64,PHN2Zz4=' }), /camera/); await me(P, 'me.share', { id: b.id, audience: 'gym', photo: img }); assert.equal((await me(R, 'me.feed', { tab: 'gym' })).length, 1);
  const gym = await repo.one('gyms', { id: A.gym_id }), row = x => repo.one('members', { id: x.id }); assert.ok(await canSee(repo, gym, await row(R), b.id)); assert.equal(await canSee(repo, gym, await row(K), b.id), null); assert.equal(await canSee(repo, await repo.one('gyms', { id: B.gym_id }), await row(R), b.id), null);
  await me(R, 'me.report', { id: b.id }); let f = await as(A, 'feed.load'); assert.equal(f[0].reports, 1); await as(A, 'feed.remove', { id: b.id }); assert.equal((await me(R, 'me.feed', { tab: 'gym' })).length, 0); assert.equal((await as(A, 'gym.load')).reports, 0);
  const mo = await me(P, 'me.share', { title: 'Early start', audience: 'gym', photo: img }); await me(P, 'me.connect', { id: R.id, do: 'block' }); assert.equal((await me(R, 'me.feed', { tab: 'gym' })).length, 0); assert.ok(!(await me(R, 'me.people')).some(x => x.id === P.id)); assert.equal((await me(Q, 'me.feed', { tab: 'friends' })).length, 1);
  await me(P, 'me.social', { on: false }); assert.equal((await me(Q, 'me.feed', { tab: 'friends' })).length, 0); const kb = (await me(K, 'me.workout.save', sq(20))).id; assert.equal((await me(K, 'me.workout.save', sq(25))).bests[0].shared, false); await no(me(K, 'me.share', { title: 'Early start', audience: 'gym', photo: img }), /Join the feed/); await me(K, 'me.share', { title: 'Early start', audience: 'me', photo: img });
  await me(K, 'me.workout.remove', { id: kb }); await no(me(P, 'me.workout.remove', { id: kb }), /no longer exists/); assert.equal((await repo.find('workouts', { ...w, member_id: K.id })).length, 1); await me(P, 'me.post.remove', { id: mo.id }); assert.equal(await repo.count('post_photos', { post_id: mo.id }), 0);
});
test('six days a week for years: nothing falls off the calendar', async () => {
  const { id } = await as(A, 'member.create', { name: 'Six Days', phone: '5550003001', plan_id: plan.id }), { token } = await as(A, 'member.link', { id }), me = (a, p) => meDispatch(repo, a, { ...p, token }, () => true), w = { gym_id: A.gym_id, member_id: id };
  const add = async (n, kg) => { const wid = crypto.randomUUID(); await repo.insert('workouts', { id: wid, ...w, day: addDays(today, -n), created_at: new Date(Date.now() - n * 864e5).toISOString() }); await repo.insert('workout_sets', { id: crypto.randomUUID(), ...w, workout_id: wid, exercise: 'Squat', kind: 'weight', amount: kg, reps: 5, pos: 0 }); };
  await add(420, 100); for (let n = 400; n >= 1; n--) if (n % 7) await add(n, 60); await add(1, 62.5);
  const x = await me('me.load'); assert.equal(x.total, 345); assert.equal(x.progress[0].best, 100); assert.equal(x.workouts.length, 86); assert.equal(x.workouts.filter(q => q.day === addDays(today, -1)).length, 2); assert.ok(x.workouts.every(q => !q.bests.length));
  const m = addDays(today, -200).slice(0, 7), r = await me('me.month', { month: m }); assert.ok(r.workouts.length >= 24); assert.ok(r.workouts.every(q => q.day.startsWith(m)));
});
test('personal training is its own charge on top of the membership', async () => {
  const pt = await as(A, 'plan.save', { name: 'PT', price: '5000', duration: '1', unit: 'month', kind: 'pt', sessions: '12' }), coach = await as(A, 'staff.save', { name: 'Coach', job: 'Trainer' }), other = await as(B, 'staff.save', { name: 'Else', job: 'Trainer' }), get = id => as(A, 'member.get', { id });
  await no(as(A, 'member.create', { name: 'PT', phone: '5550004000', plan_id: pt.id }), /no longer exists/);
  const { id } = await as(A, 'member.create', { name: 'Tara Rao', phone: '5550004001', plan_id: plan.id, paid: '400', method: 'UPI' }), end = (await get(id)).end_date;
  await no(as(A, 'pt.add', { id, plan_id: plan.id, start_date: today }), /no longer exists/); await no(as(A, 'pt.add', { id, plan_id: pt.id, trainer_id: other.id, start_date: today }), /no longer exists/); await no(as(B, 'pt.add', { id, plan_id: pt.id, start_date: today }), /no longer exists/);
  await as(A, 'pt.add', { id, plan_id: pt.id, trainer_id: coach.id, start_date: addDays(today, 3), paid: 2000, method: 'Cash' });
  let x = await get(id); assert.equal(x.plan_name, 'Monthly'); assert.equal(x.end_date, end); assert.equal(x.due, 3600); assert.equal(x.pt_due, 3000); assert.equal(x.pt_trainer_id, coach.id); assert.equal(x.pt_sessions, 12);
  await no(as(A, 'pt.add', { id, plan_id: pt.id, start_date: today }), /already runs/); await as(A, 'member.renew', { id, plan_id: plan.id, start_date: addDays(end, 1), paid: 1000, method: 'UPI' });
  await as(A, 'payment.add', { member_id: id, amount: 1600, method: 'UPI' }); x = await get(id); assert.equal(x.due, 2000); assert.equal(x.pt_due, 2000); assert.equal(x.payments.filter(p => p.pt).reduce((s, p) => s + p.amount, 0), 3000);
  const { token } = await as(A, 'member.link', { id }); let v = await portal(repo, token); assert.equal(v.pt.trainer, 'Coach'); assert.equal(v.pt.state, 'upcoming'); assert.deepEqual([v.pay.owed.amount, v.pay.owed.plan], [2000, 'Personal training']);
  await claim(repo, { token }); const c = (await as(A, 'gym.load')).claims.find(q => q.member_id === id); await as(A, 'claim.accept', { id: c.id }); x = await get(id); assert.equal(x.due, 0); assert.equal(x.pt_due, 0); await no(as(A, 'pt.remove', { id: x.pt_id }), /cancel that payment/);
  const both = (await as(A, 'member.create', { name: 'Both At Once', phone: '5550004002', plan_id: plan.id, start_date: today, pt_plan_id: pt.id, pt_trainer_id: coach.id, pt_price: '4500', paid: '5500', method: 'Card' })).id; x = await get(both); assert.equal(x.due, 0); assert.equal(x.pt_due, 0); assert.deepEqual(x.payments.map(p => p.amount).sort(), [1000, 4500]);
  await no(as(A, 'member.create', { name: 'Too Much', phone: '5550004003', plan_id: plan.id, pt_plan_id: pt.id, paid: '6001', method: 'Card' }), /more than the total/);
  await as(A, 'member.freeze', { id: both }); await repo.update('members', { id: both }, { frozen_on: addDays(today, -4) }); const was = x.pt_end; await as(A, 'member.unfreeze', { id: both }); assert.equal((await get(both)).pt_end, addDays(was, 4));
  for (const p of (await get(both)).payments.filter(p => p.pt)) await as(A, 'payment.void', { id: p.id }); const n = (await get(both)).payments.length; await as(A, 'pt.remove', { id: x.pt_id }); x = await get(both); assert.equal(x.due, 0); assert.equal(x.pt_id, null); assert.equal(x.payments.length, n);
});
test('subscription: lapse, pay, suspend', async () => {
  await repo.update('gyms', { id: A.gym_id }, { paid_until: addDays(today, -10) }); await no(as(A, 'plan.save', {}), /subscription has ended/); assert.equal((await as(A, 'gym.load')).access.state, 'locked');
  const sp = (await as(admin, 'admin.load')).plans[0]; await as(admin, 'admin.gym.pay', { gym_id: A.gym_id, saas_plan_id: sp.id, months: '3', amount: '1500', method: 'UPI' }); let d = await as(A, 'gym.load'); assert.equal(d.access.state, 'active'); assert.equal(d.gym.paid_until, periodEnd(today, 3));
  await as(admin, 'admin.gym.suspend', { gym_id: A.gym_id, suspend: true }); d = await as(A, 'gym.load'); assert.equal(d.members, undefined); await no(as(A, 'member.get', { id: m }), /suspended/); await as(admin, 'admin.gym.suspend', { gym_id: A.gym_id, suspend: false }); assert.equal((await as(A, 'gym.load')).access.state, 'active');
});
test('an online payment is counted once', async () => {
  const sp = await repo.one('saas_plans', {}); await repo.insert('saas_orders', { id: 'order_1', gym_id: B.gym_id, saas_plan_id: sp.id, months: 1, amount: 500 }); await no(settle(repo, 'order_1', 'pay_1', A.gym_id), /not found/);
  await Promise.all([settle(repo, 'order_1', 'pay_1'), settle(repo, 'order_1', 'pay_1', B.gym_id)]); assert.equal(await repo.count('saas_payments', { gym_id: B.gym_id }), 1); const g = await repo.one('gyms', { id: B.gym_id }); assert.equal(g.paid_until, periodEnd(addDays(today, 15), 1));
});
test('custom-coded websites', async () => {
  const gym_id = A.gym_id, set = (url, e = env) => dispatch({ repo, env: e, user: admin }, 'admin.site.custom', { gym_id, url }), now = () => repo.one('gyms', { id: gym_id });
  await no(as(A, 'admin.site.custom', { gym_id, url: 'https://x.vercel.app' }), /./); // owners cannot change it
  for (const bad of ['http://x.vercel.app', 'https://x.vercel.app:8080', 'https://me@x.vercel.app', 'http://localhost:3000', 'https://10.0.0.1', 'nonsense']) await no(set(bad), /Vercel address/);
  await no(set('x.vercel.app', { ...env, reach: async () => false }), /did not open/);
  await set('X.vercel.app/some/page'); assert.equal((await now()).custom_site, 'https://x.vercel.app'); assert.equal((await now()).site_on, true);
  assert.equal('custom_site' in (await site(repo, { id: gym_id })).gym, false); // the address stays private
  await repo.update('gyms', { id: B.gym_id }, { custom_domain: 'loop.in' }); await no(set('www.loop.in'), /already opens this app/); await repo.update('gyms', { id: B.gym_id }, { custom_domain: null });
  await set(''); assert.equal((await now()).custom_site, null);
});
