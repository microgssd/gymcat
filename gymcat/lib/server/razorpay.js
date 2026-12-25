import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { UserError } from '../core.js';
import { applySaasPayment, byToken, settleMember } from '../actions.js';

export const signed = (body, sig, key) => { if (!key) return false; const a = Buffer.from(createHmac('sha256', key).update(body).digest('hex')), b = Buffer.from(String(sig || '')); return a.length === b.length && timingSafeEqual(a, b); };
async function api(key, secret, path, body) {
  const r = await fetch('https://api.razorpay.com/v1/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64') }, ...(body && { body: JSON.stringify(body) }) });
  if (r.status === 401) throw new UserError('Razorpay did not accept that key and secret.');
  if (!r.ok) throw new UserError('Razorpay could not be reached. Try again.', 502);
  return r.json();
}

/* Each gym's own Razorpay secret, encrypted before it is stored. Changing SESSION_SECRET means gyms must enter it again. */
const lock = () => createHash('sha256').update('gym-razorpay:' + (process.env.SESSION_SECRET || 'local-development-secret')).digest();
export const seal = x => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lock(), iv), d = Buffer.concat([c.update(x, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); };
const unseal = x => { const b = Buffer.from(x, 'base64'), d = createDecipheriv('aes-256-gcm', lock(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
export const checkKeys = (key, secret) => api(key, secret, 'payments?count=1');

/* Members paying their gym. Money goes straight to the gym's own Razorpay account. */
const PAID = { method: 'Razorpay', by: 'Online payment' };
export async function memberOrder(repo, p) {
  const { gym, m, owed } = await byToken(repo, p.token);
  if (!owed) throw new UserError('There is nothing to pay right now.');
  if (!gym.razorpay_key || !gym.razorpay_secret) throw new UserError('This gym does not take online payments yet.');
  const o = await api(gym.razorpay_key, unseal(gym.razorpay_secret), 'orders', { amount: Math.round(owed.amount * 100), currency: gym.currency, receipt: `${m.code}-${Date.now()}`, payment_capture: 1, notes: { member: String(m.code) } });
  await repo.insert('pay_orders', { id: o.id, gym_id: gym.id, member_id: m.id, plan_id: owed.plan_id || null, kind: owed.kind, amount: owed.amount, status: 'created' });
  return { order_id: o.id, key: gym.razorpay_key, amount: o.amount, currency: gym.currency, gym: gym.name, name: m.name, phone: m.phone, email: m.email };
}
export async function memberVerify(repo, p) {
  const { gym, m } = await byToken(repo, p.token), o = await repo.one('pay_orders', { id: String(p.razorpay_order_id || ''), gym_id: gym.id, member_id: m.id });
  if (!o || !gym.razorpay_secret || !signed(`${p.razorpay_order_id}|${p.razorpay_payment_id}`, p.razorpay_signature, unseal(gym.razorpay_secret))) throw new UserError('Payment could not be verified. If money left your account, it will show here shortly.');
  await repo.tx(t => settleMember(t, o.id, { ...PAID, reference: String(p.razorpay_payment_id) }));
}
// Asks Razorpay about checkouts that never reported back, for example when the phone closed the tab. No webhook needed.
async function sync(repo, gym, w = {}) {
  if (!gym.razorpay_key || !gym.razorpay_secret) return 0;
  let n = 0;
  for (const o of await repo.find('pay_orders', { gym_id: gym.id, status: 'created', created_at: { gte: new Date(Date.now() - 2 * 864e5).toISOString() }, ...w }, { order: 'created_at', desc: true, limit: 15 })) {
    const paid = (await api(gym.razorpay_key, unseal(gym.razorpay_secret), `orders/${encodeURIComponent(o.id)}/payments`)).items?.find(x => x.status === 'captured');
    if (paid) { await repo.tx(t => settleMember(t, o.id, { ...PAID, reference: paid.id })); n++; }
  }
  return n;
}
export const memberCheck = async (repo, p) => { const { gym, m } = await byToken(repo, p.token); return sync(repo, gym, { member_id: m.id }); };
export const gymSync = async (repo, user) => user?.gym_id ? sync(repo, await repo.one('gyms', { id: user.gym_id })) : 0;

/* Gym owners paying you. Off until RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set. */
export async function createOrder(repo, user, p) {
  const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!key || !secret) throw new UserError('Online payment is not set up yet.');
  const plan = await repo.one('saas_plans', { id: String(p.saas_plan_id || ''), active: true }), months = [1, 3, 6, 12].includes(Number(p.months)) ? Number(p.months) : null;
  if (!plan || !months) throw new UserError('Choose a plan and a number of months.');
  const members = await repo.count('members', { gym_id: user.gym_id, archived_at: null });
  if (plan.member_limit && members > plan.member_limit) throw new UserError(`You have ${members} members. ${plan.name} holds ${plan.member_limit}.`);
  const gym = await repo.one('gyms', { id: user.gym_id }); if (gym.status === 'suspended') throw new UserError('This gym account is suspended.', 403);
  const amount = Math.round(plan.price * months * 100) / 100;
  const o = await api(key, secret, 'orders', { amount: Math.round(amount * 100), currency: 'INR', receipt: 'sub_' + Date.now(), payment_capture: 1, notes: { gym_id: user.gym_id } });
  await repo.insert('saas_orders', { id: o.id, gym_id: user.gym_id, saas_plan_id: plan.id, months, amount });
  return { order_id: o.id, key, amount: o.amount, name: plan.name };
}
// Safe to call twice (browser and webhook): the order row is locked and only counted once.
export const settle = (repo, orderId, paymentId, gymId) => repo.tx(async t => {
  const o = await t.one('saas_orders', { id: String(orderId) }, { lock: true });
  if (!o || (gymId && o.gym_id !== gymId)) throw new UserError('Payment not found.', 404);
  if (o.status === 'paid') return { done: true };
  await applySaasPayment(t, o.gym_id, { plan: await t.one('saas_plans', { id: o.saas_plan_id }), months: o.months, amount: o.amount, method: 'Razorpay', reference: String(paymentId) });
  await t.update('saas_orders', { id: o.id }, { status: 'paid' });
  return { done: true };
});
export function verify(repo, user, p) {
  if (!signed(`${p.razorpay_order_id}|${p.razorpay_payment_id}`, p.razorpay_signature, process.env.RAZORPAY_KEY_SECRET)) throw new UserError('Payment could not be verified.');
  return settle(repo, p.razorpay_order_id, p.razorpay_payment_id, user.gym_id);
}
