// All business rules. Runs on the server against Postgres and, unchanged, in the demo against memory.
// Every gym action is scoped by ctx.gym.id, which comes from the session and never from the request.
import { UserError, METHODS, EXPENSE_TYPES, LEAD_STATUS, TRIAL_DAYS, LOOKS, RESERVED, slugify, addDays, addMonths, diffDays, periodEnd, statusOf, accessOf, dayIn, hourIn, owed, ptState, parse, BANNERS, LETTERS, SHOTS } from './core.js';

const id = () => crypto.randomUUID();
const fail = (m, s) => { throw new UserError(m, s); };
const text = (v, label, { max = 200, need = true } = {}) => {
  v = v == null ? '' : String(v).trim();
  if (!v && need) fail(`Enter ${label}.`);
  if (v.length > max) fail(`Keep ${label} under ${max} characters.`);
  return v || null;
};
const num = (v, label, { min = 0, max = 1e8, int } = {}) => {
  const n = v === '' || v == null ? NaN : Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) fail(`Enter a valid ${label}.`);
  return Math.round(n * 100) / 100;
};
const date = (v, label, need = true) => {
  if (!v && !need) return null;
  if (!/^\d{4}-\d\d-\d\d$/.test(v || '') || isNaN(new Date(v)) || new Date(v).toISOString().slice(0, 10) !== v) fail(`Enter a valid ${label}.`);
  return v;
};
const pick = (v, list, label) => list.includes(v) ? v : fail(`Choose a ${label}.`);
const phone = v => { const p = String(v || '').replace(/\D/g, ''); return p.length >= 7 && p.length <= 15 ? p : fail('Enter a valid phone number.'); };
const email = (v, need = true) => { v = String(v || '').trim().toLowerCase(); if (!v && !need) return null; return /^\S+@\S+\.\S+$/.test(v) && v.length < 200 ? v : fail('Enter a valid email address.'); };
const pass = v => typeof v === 'string' && v.length >= 8 && v.length <= 72 ? v : fail('Use a password of 8 to 72 characters.');
const found = (x, what) => x || fail(`That ${what} no longer exists.`, 404);

export async function createGym(repo, env, p) {
  const mail = email(p.email), password = pass(p.password), owner = text(p.owner, 'the owner name'), name = text(p.gym, 'the gym name');
  if (await repo.one('users', { email: mail })) fail('That email already has an account. Sign in instead.');
  const plan = p.saas_plan_id ? found(await repo.one('saas_plans', { id: p.saas_plan_id }), 'plan') : (await repo.find('saas_plans', { active: true }, { order: 'sort' }))[0];
  if (!plan) fail('No subscription plan is open for sign-up yet.');
  const hash = await env.hash(password), base = slugify(name) || 'gym';
  let slug = RESERVED.includes(base) || base.length < 3 ? base + '-gym' : base;
  for (let i = 2; await repo.one('gyms', { slug }); i++) slug = `${base}-${i}`;
  return repo.tx(async t => {
    const gym = await t.insert('gyms', { id: id(), slug, name, city: text(p.city, 'the city', { need: false }), phone: p.phone ? phone(p.phone) : null, email: mail, saas_plan_id: plan.id, status: 'trial', paid_until: addDays(dayIn(), TRIAL_DAYS) });
    const user = await t.insert('users', { id: id(), gym_id: gym.id, name: owner, email: mail, password_hash: hash, role: 'owner' });
    return { gym, user };
  });
}

// Adds paid months after whatever time is left, so paying early never loses days.
export async function applySaasPayment(t, gymId, { plan, months, amount, method, reference }) {
  const gym = found(await t.one('gyms', { id: gymId }, { lock: true }), 'gym'), today = dayIn(gym.timezone);
  const start = gym.paid_until >= today ? addDays(gym.paid_until, 1) : today, paid_until = periodEnd(start, months);
  await t.update('gyms', { id: gym.id }, { paid_until, saas_plan_id: plan.id, status: 'active' });
  return t.insert('saas_payments', { id: id(), gym_id: gym.id, plan_name: plan.name, months, amount, method, reference: reference || null, paid_on: today, paid_until });
}

async function addMembership(t, c, m, p, fee, kind = 'gym') {
  const g = c.gym.id, plan = found(await t.one('plans', { id: p.plan_id, gym_id: g, kind }), 'plan');
  const start = date(p.start_date || c.today, 'start date'), price = num(p.price ?? plan.price, 'plan price'), paid = num(p.paid || 0, 'amount paid');
  if (paid > price + fee) fail('Amount paid is more than the total.');
  const ms = await t.insert('memberships', { id: id(), gym_id: g, member_id: m.id, plan_id: plan.id, plan_name: plan.name, price, fee, kind, sessions: plan.sessions ?? null, trainer_id: p.trainer_id || null, start_date: start, end_date: periodEnd(start, plan.duration, plan.unit) });
  return paid ? takePayment(t, c, { member_id: m.id, membership_id: ms.id, amount: paid, method: p.method, note: p.note || null }) : null;
}
// Puts money against whatever is unpaid, oldest first. Membership and personal training each get their own receipt, so both totals stay right.
async function collect(t, c, mid, amount, p) {
  const w = { gym_id: c.gym.id, member_id: mid }, paid = {}, items = (await t.find('memberships', w)).sort((a, b) => a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : a.kind < b.kind ? -1 : 1);
  for (const x of await t.find('payments', { ...w, voided_at: null })) paid[x.membership_id] = (paid[x.membership_id] || 0) + x.amount;
  const parts = []; let left = amount;
  for (const x of items) { const n = Math.min(left, Math.round((x.price + x.fee - (paid[x.id] || 0)) * 100) / 100); if (n > 0) { parts.push([x.id, n]); left = Math.round((left - n) * 100) / 100; } }
  if (left > 0) { const last = items.filter(x => x.kind === 'gym').at(-1).id, same = parts.find(x => x[0] === last); if (same) same[1] += left; else parts.push([last, left]); }
  let r; for (const [membership_id, n] of parts) r = await takePayment(t, c, { ...p, member_id: mid, membership_id, amount: n });
  return r;
}
const trainer = async (t, c, tid) => tid ? found(await t.one('staff', { id: tid, gym_id: c.gym.id, archived_at: null }), 'trainer').id : null;
async function takePayment(t, c, p) {
  const gym = await t.one('gyms', { id: c.gym.id }, { lock: true }), n = gym.receipt_seq + 1;
  await t.update('gyms', { id: gym.id }, { receipt_seq: n });
  return t.insert('payments', { id: id(), gym_id: gym.id, member_id: p.member_id, membership_id: p.membership_id, receipt_no: n, amount: p.amount, method: c.auto ? p.method : pick(p.method, METHODS, 'payment method'), paid_on: c.today, note: p.note, taken_by: c.user.name });
}
const profile = p => ({
  name: text(p.name, 'the member’s name'), phone: phone(p.phone), email: email(p.email, false), gender: text(p.gender, 'gender', { need: false, max: 30 }), dob: date(p.dob, 'date of birth', false),
  address: text(p.address, 'the address', { need: false, max: 300 }), goal: text(p.goal, 'the goal', { need: false }), emergency_name: text(p.emergency_name, 'the emergency contact', { need: false }),
  emergency_phone: p.emergency_phone ? phone(p.emergency_phone) : null, notes: text(p.notes, 'notes', { need: false, max: 1000 }), trainer_id: p.trainer_id || null,
});
async function checkMember(t, c, v, own) {
  const same = await t.one('members', { gym_id: c.gym.id, phone: v.phone, archived_at: null });
  if (same && same.id !== own) fail(`${same.name} is already registered with this phone number.`);
  if (v.trainer_id) found(await t.one('staff', { id: v.trainer_id, gym_id: c.gym.id }), 'trainer');
}
const member = async (t, c, mid, o) => found(await t.one('members', { id: mid, gym_id: c.gym.id, archived_at: null }, o), 'member');
const hide = ({ portal_token, pin_hash, pin_v, feed_seen, ...m }) => m;
const openGym = ({ razorpay_secret, ...g }) => ({ ...g, online_pay: !!(g.razorpay_key && razorpay_secret) });
const paymentView = (rows, members, pts = []) => { const pt = Object.fromEntries(pts.map(x => [x.id, x])), by = Object.fromEntries(members.map(m => [m.id, m])); return rows.map(p => ({ ...p, member_name: by[p.member_id]?.name || 'Removed member', member_code: by[p.member_id]?.code, pt: !!pt[p.membership_id], pt_trainer_id: pt[p.membership_id]?.trainer_id || null })); };

const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
export async function byToken(repo, token) {
  const gone = 'This link no longer works. Ask your gym for a new one.';
  if (typeof token !== 'string' || !/^[a-z2-9]{16}$/.test(token)) fail(gone, 404);
  const row = await repo.one('members', { portal_token: token, archived_at: null }), gym = row && await repo.one('gyms', { id: row.gym_id });
  if (!gym || gym.status === 'suspended') fail(gone, 404);
  const today = dayIn(gym.timezone), m = (await repo.members(gym.id, today)).find(x => x.id === row.id), plan = m.plan_id ? await repo.one('plans', { id: m.plan_id, gym_id: gym.id }) : null;
  return { row, gym, today, m, owed: owed(m, plan, today) };
}
// Turns a paid order into a receipt, and into a new membership if it was a renewal. Counts once, however often it is called.
export async function settleMember(t, orderId, { method, reference, by }) {
  const o = found(await t.one('pay_orders', { id: String(orderId) }, { lock: true }), 'payment');
  if (o.status === 'paid') return;
  const gym = await t.one('gyms', { id: o.gym_id }, { lock: true }), today = dayIn(gym.timezone), c = { gym, today, auto: true, user: { name: by } }, note = reference || o.reference || null;
  const last = (await t.find('memberships', { gym_id: gym.id, member_id: o.member_id, kind: 'gym' }, { order: 'end_date', desc: true, limit: 1 }))[0];
  if (o.kind === 'renew') await addMembership(t, c, { id: o.member_id }, { plan_id: o.plan_id, start_date: last && last.end_date >= today ? addDays(last.end_date, 1) : today, price: o.amount, paid: o.amount, method, note }, 0);
  else await collect(t, c, o.member_id, o.amount, { method, note });
  await t.update('pay_orders', { id: o.id }, { status: 'paid', reference: note });
}
// The member says they paid by UPI. Nothing counts until the gym confirms it.
export async function claim(repo, p) {
  const x = await byToken(repo, p.token), reference = text(p.reference, 'the payment number', { need: false, max: 40 });
  if (!x.owed || !x.gym.upi_id) fail('There is nothing to pay right now.');
  if (await repo.one('pay_orders', { gym_id: x.gym.id, member_id: x.m.id, status: 'claimed' })) return;
  await repo.insert('pay_orders', { id: 'upi_' + id(), gym_id: x.gym.id, member_id: x.m.id, plan_id: x.owed.plan_id || null, kind: x.owed.kind, amount: x.owed.amount, status: 'claimed', reference });
}

// What a member sees on their own page. Read-only, and only these fields: staff notes and contacts stay private.
// A gym's public opening page. Never includes who runs the software behind it.
const PUBLIC = ['id', 'slug', 'name', 'city', 'address', 'phone', 'phone_code', 'currency', 'brand_color', 'logo_v', 'cover_v', 'site_on', 'site_headline', 'site_about', 'site_hours', 'site_instagram', 'site_design', 'site_media'];
export async function site(repo, w) {
  const gym = w && await repo.one('gyms', w);
  if (!gym || gym.status === 'suspended') fail('This page is not available.', 404);
  const g = Object.fromEntries(PUBLIC.map(k => [k, gym[k]]));
  if (!gym.site_on) return { gym: { id: g.id, slug: g.slug, name: g.name, brand_color: g.brand_color, logo_v: g.logo_v, cover_v: null, site_design: g.site_design, site_on: false }, plans: [] };
  return { gym: g, plans: gym.site_plans ? (await repo.find('plans', { gym_id: gym.id, active: true }, { order: 'created_at' })).map(({ id, name, price, duration, unit, kind, sessions }) => ({ id, name, price, duration, unit, kind, sessions })) : [] };
}
export async function enquire(repo, p) {
  if (p.website) return; // hidden field that only bots fill in
  const gym = typeof p.slug === 'string' && await repo.one('gyms', { slug: p.slug, site_on: true });
  if (!gym || gym.status === 'suspended') fail('This page is not available.', 404);
  const v = { name: text(p.name, 'your name', { max: 80 }), phone: phone(p.phone), note: text(p.note, 'your message', { need: false, max: 300 }) };
  const recent = await repo.find('leads', { gym_id: gym.id, source: 'Website', created_at: { gte: new Date(Date.now() - 36e5).toISOString() } });
  if (recent.some(l => l.phone === v.phone)) return; // tapped twice
  if (recent.length >= 30) fail('Too many messages right now. Please call the gym instead.', 429);
  await repo.insert('leads', { id: id(), gym_id: gym.id, ...v, source: 'Website', status: 'new', follow_on: dayIn(gym.timezone) });
}

export async function portal(repo, token) {
  const { row, gym, today, m, owed: pay } = await byToken(repo, token), w = { gym_id: gym.id, member_id: row.id }, claimed = !!await repo.one('pay_orders', { ...w, status: 'claimed' });
  const pt = ['none', 'ended'].includes(ptState(m, today)) ? null : m, [payments, coach, ptCoach] = await Promise.all([repo.find('payments', { ...w, voided_at: null }, { order: 'receipt_no', desc: true, limit: 24 }), row.trainer_id ? repo.one('staff', { id: row.trainer_id, gym_id: gym.id }) : null, pt?.pt_trainer_id ? repo.one('staff', { id: pt.pt_trainer_id, gym_id: gym.id }) : null]);
  const only = (o, k) => Object.fromEntries(k.map(x => [x, o[x]]));
  return { today, gym: only(gym, ['id', 'slug', 'brand_color', 'logo_v', 'feed_on', 'name', 'city', 'address', 'phone', 'phone_code', 'currency', 'upi_id']), pay: { owed: pay, claimed, online: openGym(gym).online_pay }, member: only(m, ['name', 'code', 'joined_on', 'frozen_on', 'plan_name', 'start_date', 'end_date', 'cover_start', 'due']), lang: row.lang || null, trainer: coach?.name || null, pt: pt && { ...only(pt, ['pt_name', 'pt_sessions', 'pt_start', 'pt_from', 'pt_end']), trainer: ptCoach?.name || null, state: ptState(pt, today) }, locked: !!row.pin_hash, payments: payments.map(p => only(p, ['receipt_no', 'amount', 'method', 'paid_on'])) };
}

export const MEDIA = ['logo', 'cover', 'banner', 'banner_phone', ...SHOTS];
async function saveSite(repo, gym, p) {
  const slug = slugify(p.slug), color = String(p.brand_color || '').toLowerCase(), ig = String(p.site_instagram || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@|\/.*$/g, '');
  if (slug.length < 3 || RESERVED.includes(slug)) fail('Choose a web address of at least 3 letters, such as your gym’s name.');
  if (color && !/^#[0-9a-f]{6}$/.test(color)) fail('Choose a colour.');
  if (ig && !/^[\w.]{1,30}$/.test(ig)) fail('Enter your Instagram name, such as steelyardfitness.');
  const same = await repo.one('gyms', { slug }); if (same && same.id !== gym.id) fail('Another gym already uses that web address. Try adding your city.');
  await repo.update('gyms', { id: gym.id }, { slug, brand_color: color || null, site_on: !!p.site_on, site_plans: !!p.site_plans, site_instagram: ig || null, site_headline: text(p.site_headline, 'the headline', { need: false, max: 80 }), site_about: text(p.site_about, 'the text about your gym', { need: false, max: 800 }), site_hours: text(p.site_hours, 'the opening hours', { need: false, max: 300 }) });
}
async function saveMedia(repo, gym, p) {
  const kind = pick(p.kind, MEDIA, 'picture'), w = { gym_id: gym.id, kind }, mark = async (t, v) => {
    if (['logo', 'cover'].includes(kind)) return t.update('gyms', { id: gym.id }, { [kind + '_v']: v });
    const now = parse((await t.one('gyms', { id: gym.id }, { lock: true })).site_media); if (v) now[kind] = v; else delete now[kind];
    return t.update('gyms', { id: gym.id }, { site_media: JSON.stringify(now) });
  };
  if (p.data == null) { await repo.tx(async t => { await t.remove('gym_media', w); await mark(t, null); }); return; }
  // Photos only. SVG is refused because it can carry scripts.
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(p.data), sig = m && { 'image/png': 'iVBORw0KGgo', 'image/jpeg': '/9j/', 'image/webp': 'UklGR' }[m[1]];
  if (!m || !m[2].startsWith(sig)) fail('Use a PNG, JPG or WebP picture.');
  if (m[2].length > (kind === 'logo' ? 1e6 : 24e5)) fail('That picture is too large. Try a smaller one.');
  await repo.tx(async t => { await t.remove('gym_media', w); await t.insert('gym_media', { id: id(), ...w, mime: m[1], data: m[2] }); await mark(t, Date.now() % 1e9 | 0); });
}
async function saveDomain(repo, env, gym, domain) {
  const d = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (d && (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d) || d.length > 200 || env.ownHost(d))) fail('Enter a domain the gym owns, such as steelyardfitness.in.');
  if (d === (gym.custom_domain || '')) return;
  const same = d && await repo.one('gyms', { custom_domain: d }); if (same) fail('That domain is already in use here.');
  await repo.update('gyms', { id: gym.id }, { custom_domain: d || null, domain_live: false }); // switched on after it is connected
}
function cleanDesign(p) {
  const d = parse(p), hex = v => { v = String(v || '').toLowerCase(); return !v || /^#[0-9a-f]{6}$/.test(v) ? v : fail('Choose a colour.'); }, n = (v, l, max) => num(v, l, { min: 0, max });
  return JSON.stringify({ style: pick(d.style, Object.keys(BANNERS), 'banner style'), letters: pick(d.letters, Object.keys(LETTERS), 'lettering'), color: hex(d.color), words: hex(d.words), theme: pick(d.theme, ['light', 'dark'], 'page colour'), align: pick(d.align, ['left', 'center'], 'position'), grip: !!d.grip, size: num(d.size, 'logo size', { min: 1, max: 5, int: true }), shade: n(d.shade, 'photo darkness', 90), x: n(d.x, 'photo position', 100), y: n(d.y, 'photo position', 100), line: text(d.line, 'the small line', { need: false, max: 120 }) || '', button: text(d.button, 'the button words', { need: false, max: 24 }) || 'Join now' });
}

const LEVEL = { desk: 1, manager: 2, owner: 3 };
export const GYM = {
  async 'gym.load'(c) {
    const { repo, gym, today, user } = c, g = gym.id, access = accessOf(gym, today), full = LEVEL[user.role] > 1;
    const saas_plans = await repo.find('saas_plans', { active: true }, { order: 'sort' }), note = await repo.one('settings', { id: 'announcement' });
    const base = { today, hour: hourIn(gym.timezone), access, user: { id: user.id, name: user.name, email: user.email, role: user.role }, gym: { ...openGym(gym), site_url: c.env.siteUrl(gym) }, saas_plan: await repo.one('saas_plans', { id: gym.saas_plan_id }), saas_plans, announcement: user.role === 'owner' ? note?.value || '' : '',
      saas_payments: user.role === 'owner' ? await repo.find('saas_payments', { gym_id: g }, { order: 'created_at', desc: true, limit: 24 }) : [], online: !!c.env.online };
    if (access.state === 'suspended') return base;
    const from = today.slice(0, 8) + '01';
    const [members, all, plans, pays, leads, staff, claims, pending, pts] = await Promise.all([
      repo.members(g, today), repo.find('members', { gym_id: g }), repo.find('plans', { gym_id: g }, { order: 'created_at' }),
      repo.find('payments', { gym_id: g, paid_on: { gte: full ? from : today } }, { order: 'receipt_no', desc: true }),
      repo.find('leads', { gym_id: g }, { order: 'created_at', desc: true, limit: 300 }), repo.find('staff', { gym_id: g, archived_at: null }, { order: 'name' }),
      repo.find('pay_orders', { gym_id: g, status: 'claimed' }, { order: 'created_at' }), repo.count('pay_orders', { gym_id: g, status: 'created', created_at: { gte: new Date(Date.now() - 2 * 864e5).toISOString() } }), repo.find('memberships', { gym_id: g, kind: 'pt' })]);
    return { ...base, members: members.map(hide), plans, payments: paymentView(pays, all, pts), claims: paymentView(claims, all), pending, reports: full ? await repo.count('post_reports', { gym_id: g }) : 0, leads, staff: full ? staff : staff.map(({ salary, ...s }) => s),
      months: full ? await repo.months(g, addMonths(from, -5)) : [], expenses: full ? await repo.find('expenses', { gym_id: g, spent_on: { gte: from } }, { order: 'spent_on', desc: true }) : [],
      logins: user.role === 'owner' ? (await repo.find('users', { gym_id: g }, { order: 'created_at' })).map(({ password_hash, token_version, ...u }) => u) : [] };
  },
  async 'member.get'(c, p) {
    const w = { gym_id: c.gym.id, member_id: p.id }, m = (await c.repo.members(c.gym.id, c.today)).find(x => x.id === p.id);
    found(m, 'member');
    const [memberships, payments] = await Promise.all([c.repo.find('memberships', w, { order: 'end_date', desc: true }), c.repo.find('payments', w, { order: 'receipt_no', desc: true })]);
    return { ...hide(m), memberships, payments: paymentView(payments, [m], memberships.filter(x => x.kind === 'pt')) };
  },
  async 'member.create'(c, p) {
    const v = profile(p), g = c.gym.id, fee = num(p.fee || 0, 'joining fee');
    return c.repo.tx(async t => {
      const gym = await t.one('gyms', { id: g }, { lock: true }), plan = await t.one('saas_plans', { id: gym.saas_plan_id });
      if (plan.member_limit && await t.count('members', { gym_id: g, archived_at: null }) >= plan.member_limit) fail(`Your ${plan.name} subscription holds ${plan.member_limit} members. Move to a bigger plan in Settings to add more.`);
      await checkMember(t, c, v);
      await t.update('gyms', { id: g }, { member_seq: gym.member_seq + 1 });
      const m = await t.insert('members', { id: id(), gym_id: g, code: gym.member_seq + 1, ...v, joined_on: date(p.start_date || c.today, 'start date') });
      const paid = num(p.paid || 0, 'amount paid'), ptPrice = p.pt_plan_id ? num(p.pt_price ?? (await t.one('plans', { id: p.pt_plan_id, gym_id: g, kind: 'pt' }))?.price, 'personal training price') : 0;
      await addMembership(t, c, m, { ...p, trainer_id: null, paid: 0 }, fee);
      const { price } = await t.one('memberships', { gym_id: g, member_id: m.id });
      if (p.pt_plan_id) { const tid = await trainer(t, c, p.pt_trainer_id); await addMembership(t, c, m, { plan_id: p.pt_plan_id, trainer_id: tid, start_date: p.start_date, price: ptPrice }, 0, 'pt'); if (tid) await t.update('members', { id: m.id, gym_id: g }, { trainer_id: tid }); }
      if (paid > price + fee + ptPrice) fail('Amount paid is more than the total.');
      if (paid) await collect(t, c, m.id, paid, { method: p.method, note: null });
      if (p.lead_id) await t.update('leads', { id: p.lead_id, gym_id: g }, { status: 'joined' });
      return { id: m.id };
    });
  },
  'member.update': (c, p) => c.repo.tx(async t => { const m = await member(t, c, p.id), v = profile(p); await checkMember(t, c, v, m.id); await t.update('members', { id: m.id, gym_id: c.gym.id }, v); }),
  // The member's private page link. reset makes the old link stop working.
  'member.link': (c, p) => c.repo.tx(async t => {
    const m = await member(t, c, p.id, { lock: true });
    if (m.portal_token && !p.reset) return { token: m.portal_token };
    const token = newToken();
    await t.update('members', { id: m.id, gym_id: c.gym.id }, { portal_token: token, pin_hash: null, pin_v: m.pin_v + 1 }); // a new link also clears a forgotten PIN
    return { token };
  }),
  // Links for a whole reminder list at once.
  'member.links': (c, p) => c.repo.tx(async t => {
    const out = {};
    for (const x of (Array.isArray(p.ids) ? p.ids : []).slice(0, 200)) { const m = await member(t, c, x, { lock: true }); out[m.id] = m.portal_token || newToken(); if (!m.portal_token) await t.update('members', { id: m.id, gym_id: c.gym.id }, { portal_token: out[m.id] }); }
    return out;
  }),
  'member.reminded': async (c, p) => { await member(c.repo, c, p.id); await c.repo.update('members', { id: p.id, gym_id: c.gym.id }, { reminded_on: c.today }); },
  'claim.accept': (c, p) => c.repo.tx(async t => {
    const o = found(await t.one('pay_orders', { id: String(p.id), gym_id: c.gym.id, status: 'claimed' }, { lock: true }), 'payment');
    if (o.kind === 'due') { const v = found((await t.members(c.gym.id, c.today)).find(x => x.id === o.member_id), 'member'); if (v.due < o.amount) fail('This member no longer owes that much. Tap “Not received” to clear it.'); }
    await settleMember(t, o.id, { method: 'UPI', by: c.user.name });
  }),
  'claim.reject': async (c, p) => { found((await c.repo.update('pay_orders', { id: String(p.id), gym_id: c.gym.id, status: 'claimed' }, { status: 'rejected' }))[0], 'payment'); },
  'gym.look': (c, p) => c.repo.update('gyms', { id: c.gym.id }, { look: pick(p.look, Object.keys(LOOKS), 'look') }).then(() => null),
  async 'gym.paying'(c, p) {
    const upi = String(p.upi_id || '').trim(), key = String(p.razorpay_key || '').trim(), secret = String(p.razorpay_secret || '').trim(), v = { upi_id: upi || null, razorpay_key: key || null };
    if (upi && !/^[\w.-]{2,}@[a-z][a-z0-9]{1,}$/i.test(upi)) fail('That UPI ID does not look right. It should look like yourgym@okaxis.');
    if (!key) v.razorpay_secret = null;
    else if (secret || key !== c.gym.razorpay_key) { if (!/^rzp_(test|live)_\w+$/.test(key) || !secret) fail('Enter both the Razorpay key ID and its secret.'); await c.env.checkKeys(key, secret); v.razorpay_secret = c.env.seal(secret); }
    await c.repo.update('gyms', { id: c.gym.id }, v);
  },
  // Member feed, for whoever runs the gym
  async 'feed.load'(c) {
    const w = { gym_id: c.gym.id }, posts = await c.repo.find('posts', { ...w, hidden_at: null }, { order: 'created_at', desc: true, limit: 200 }), reports = await c.repo.find('post_reports', w), ms = Object.fromEntries((await c.repo.find('members', w)).map(m => [m.id, m.name])), n = id => reports.filter(x => x.post_id === id).length;
    return posts.filter(p => p.audience === 'gym' || n(p.id)).map(p => ({ ...p, name: ms[p.member_id], reports: n(p.id) })).sort((a, b) => b.reports - a.reports);
  },
  'feed.remove': async (c, p) => { found((await c.repo.update('posts', { id: String(p.id), gym_id: c.gym.id }, { hidden_at: new Date().toISOString() }))[0], 'post'); await c.repo.remove('post_reports', { post_id: p.id, gym_id: c.gym.id }); },
  'feed.keep': (c, p) => c.repo.remove('post_reports', { post_id: String(p.id), gym_id: c.gym.id }),
  'feed.toggle': async (c, p) => { await c.repo.update('gyms', { id: c.gym.id }, { feed_on: !!p.on }); },
  'site.save': (c, p) => saveSite(c.repo, c.gym, p),
  // Owners set their logo. The banner and photos are designed for them by the super admin.
  'site.media': (c, p) => saveMedia(c.repo, c.gym, { ...p, kind: pick(p.kind, ['logo'], 'picture') }),
  'site.domain': (c, p) => saveDomain(c.repo, c.env, c.gym, p.domain),
  'member.archive': async (c, p) => { await member(c.repo, c, p.id); await c.repo.update('members', { id: p.id, gym_id: c.gym.id }, { archived_at: new Date().toISOString() }); },
  'member.renew': (c, p) => c.repo.tx(async t => {
    const m = await member(t, c, p.id, { lock: true });
    if (m.frozen_on) fail('Unfreeze this membership before renewing it.');
    const start = date(p.start_date, 'start date'), clash = (await t.find('memberships', { gym_id: c.gym.id, member_id: m.id, kind: 'gym' })).find(x => x.end_date >= start);
    if (clash) fail(`The current membership runs until ${clash.end_date}. Start the new one after that.`);
    await addMembership(t, c, m, { ...p, trainer_id: null }, 0);
  }),
  // Personal training, charged on top of the membership.
  'pt.add': (c, p) => c.repo.tx(async t => {
    const m = await member(t, c, p.id, { lock: true });
    if (m.frozen_on) fail('Unfreeze this membership before adding personal training.');
    const start = date(p.start_date, 'start date'), clash = (await t.find('memberships', { gym_id: c.gym.id, member_id: m.id, kind: 'pt' })).find(x => x.end_date >= start);
    if (clash) fail(`Personal training already runs until ${clash.end_date}. Start the new one after that.`);
    const tid = await trainer(t, c, p.trainer_id);
    await addMembership(t, c, m, { ...p, trainer_id: tid }, 0, 'pt');
    if (tid) await t.update('members', { id: m.id, gym_id: c.gym.id }, { trainer_id: tid });
  }),
  'pt.trainer': (c, p) => c.repo.tx(async t => {
    const tid = await trainer(t, c, p.trainer_id), x = found((await t.update('memberships', { id: String(p.id), gym_id: c.gym.id, kind: 'pt' }, { trainer_id: tid }))[0], 'personal training');
    if (tid) await t.update('members', { id: x.member_id, gym_id: c.gym.id }, { trainer_id: tid });
  }),
  // For one added by mistake. Cancelled receipts stay in the books.
  'pt.remove': (c, p) => c.repo.tx(async t => {
    const g = c.gym.id, x = found(await t.one('memberships', { id: String(p.id), gym_id: g, kind: 'pt' }), 'personal training');
    await member(t, c, x.member_id, { lock: true });
    if (await t.count('payments', { gym_id: g, membership_id: x.id, voided_at: null })) fail('Money has been taken for this. The owner needs to cancel that payment first.');
    const base = await t.one('memberships', { gym_id: g, member_id: x.member_id, kind: 'gym' });
    await t.update('payments', { gym_id: g, membership_id: x.id }, { membership_id: base.id });
    await t.remove('memberships', { id: x.id, gym_id: g });
  }),
  'member.freeze': (c, p) => c.repo.tx(async t => {
    await member(t, c, p.id, { lock: true });
    const v = (await t.members(c.gym.id, c.today)).find(x => x.id === p.id);
    if (!['active', 'expiring'].includes(statusOf(v, c.today))) fail('Only a running membership can be frozen.');
    await t.update('members', { id: p.id, gym_id: c.gym.id }, { frozen_on: c.today });
  }),
  'member.unfreeze': (c, p) => c.repo.tx(async t => {
    const m = await member(t, c, p.id, { lock: true });
    if (!m.frozen_on) fail('This membership is not frozen.');
    const n = diffDays(c.today, m.frozen_on);
    for (const s of await t.find('memberships', { gym_id: c.gym.id, member_id: m.id, end_date: { gte: m.frozen_on } }))
      await t.update('memberships', { id: s.id, gym_id: c.gym.id }, { end_date: addDays(s.end_date, n), start_date: s.start_date > m.frozen_on ? addDays(s.start_date, n) : s.start_date });
    await t.update('members', { id: m.id, gym_id: c.gym.id }, { frozen_on: null });
    return { days: n };
  }),
  'payment.add': (c, p) => c.repo.tx(async t => {
    const m = await member(t, c, p.member_id, { lock: true }), v = (await t.members(c.gym.id, c.today)).find(x => x.id === m.id), amount = num(p.amount, 'amount', { min: 1 });
    if (amount > v.due) fail(v.due > 0 ? `Only ${v.due} is due. Renew the membership to take more.` : 'Nothing is due. Renew the membership to take a payment.');
    return collect(t, c, m.id, amount, { method: p.method, note: text(p.note, 'the note', { need: false }) });
  }),
  'payment.void': async (c, p) => { const x = found(await c.repo.one('payments', { id: p.id, gym_id: c.gym.id }), 'payment'); if (x.voided_at) fail('This payment is already cancelled.'); await c.repo.update('payments', { id: x.id, gym_id: c.gym.id }, { voided_at: new Date().toISOString() }); },
  async 'payment.month'(c, p) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month || '')) fail('Choose a month.');
    const a = p.month + '-01', b = addDays(addMonths(a, 1), -1), w = { gym_id: c.gym.id };
    return { payments: paymentView(await c.repo.find('payments', { ...w, paid_on: { gte: a, lte: b } }, { order: 'receipt_no', desc: true }), await c.repo.find('members', w), await c.repo.find('memberships', { ...w, kind: 'pt' })), expenses: await c.repo.find('expenses', { ...w, spent_on: { gte: a, lte: b } }, { order: 'spent_on', desc: true }) };
  },
  async 'plan.save'(c, p) {
    const v = { name: text(p.name, 'the plan name', { max: 60 }), price: num(p.price, 'price'), duration: num(p.duration, 'duration', { min: 1, max: 730, int: true }), unit: pick(p.unit, ['month', 'day'], 'duration unit') }, kind = p.kind === 'pt' ? 'pt' : 'gym';
    v.sessions = p.sessions ? num(p.sessions, 'number of sessions', { min: 1, max: 1000, int: true }) : null;
    if (p.id) return found((await c.repo.update('plans', { id: p.id, gym_id: c.gym.id }, v))[0], 'plan');
    return c.repo.insert('plans', { id: id(), gym_id: c.gym.id, ...v, kind, color: await c.repo.count('plans', { gym_id: c.gym.id, kind }) });
  },
  'plan.toggle': async (c, p) => found((await c.repo.update('plans', { id: p.id, gym_id: c.gym.id }, { active: !!p.active }))[0], 'plan'),
  async 'lead.save'(c, p) {
    const v = { name: text(p.name, 'a name'), phone: phone(p.phone), source: text(p.source, 'the source', { need: false }), note: text(p.note, 'the note', { need: false, max: 500 }), follow_on: date(p.follow_on, 'follow-up date', false), status: pick(p.status || 'new', Object.keys(LEAD_STATUS), 'status') };
    if (p.id) return found((await c.repo.update('leads', { id: p.id, gym_id: c.gym.id }, v))[0], 'enquiry');
    return c.repo.insert('leads', { id: id(), gym_id: c.gym.id, ...v });
  },
  async 'expense.save'(c, p) {
    const v = { title: text(p.title, 'what it was for'), category: pick(p.category, EXPENSE_TYPES, 'category'), amount: num(p.amount, 'amount', { min: 1 }), spent_on: date(p.spent_on, 'date') };
    if (p.id) return found((await c.repo.update('expenses', { id: p.id, gym_id: c.gym.id }, v))[0], 'expense');
    return c.repo.insert('expenses', { id: id(), gym_id: c.gym.id, ...v });
  },
  'expense.remove': (c, p) => c.repo.remove('expenses', { id: p.id, gym_id: c.gym.id }),
  async 'staff.save'(c, p) {
    const v = { name: text(p.name, 'a name'), phone: p.phone ? phone(p.phone) : null, job: text(p.job, 'the job', { max: 60 }), salary: num(p.salary || 0, 'salary'), joined_on: date(p.joined_on, 'joining date', false) };
    if (p.id) return found((await c.repo.update('staff', { id: p.id, gym_id: c.gym.id }, v))[0], 'staff member');
    return c.repo.insert('staff', { id: id(), gym_id: c.gym.id, ...v });
  },
  'staff.archive': async (c, p) => found((await c.repo.update('staff', { id: p.id, gym_id: c.gym.id }, { archived_at: new Date().toISOString() }))[0], 'staff member'),
  'login.create': (c, p) => { const v = { name: text(p.name, 'a name'), email: email(p.email), role: pick(p.role, ['manager', 'desk'], 'role') }, password = pass(p.password); return c.env.hash(password).then(password_hash => c.repo.tx(async t => {
    const gym = await t.one('gyms', { id: c.gym.id }, { lock: true }), plan = await t.one('saas_plans', { id: gym.saas_plan_id });
    if (plan.login_limit && await t.count('users', { gym_id: gym.id, active: true }) >= plan.login_limit) fail(`Your ${plan.name} subscription includes ${plan.login_limit} logins.`);
    if (await t.one('users', { email: v.email })) fail('That email already has an account.');
    await t.insert('users', { id: id(), gym_id: gym.id, ...v, password_hash });
  })); },
  'login.toggle': async (c, p) => {
    const u = found(await c.repo.one('users', { id: p.id, gym_id: c.gym.id }), 'login'); if (u.role === 'owner') fail('The owner login cannot be turned off.');
    if (p.active) { const plan = await c.repo.one('saas_plans', { id: c.gym.saas_plan_id }); if (!u.active && plan.login_limit && await c.repo.count('users', { gym_id: c.gym.id, active: true }) >= plan.login_limit) fail(`Your ${plan.name} subscription includes ${plan.login_limit} logins.`); }
    await c.repo.update('users', { id: u.id }, { active: !!p.active, token_version: u.token_version + 1 });
  },
  'login.reset': async (c, p) => { const u = found(await c.repo.one('users', { id: p.id, gym_id: c.gym.id }), 'login'); if (u.role === 'owner') fail('Change your own password from Settings.'); await c.repo.update('users', { id: u.id }, { password_hash: await c.env.hash(pass(p.password)), token_version: u.token_version + 1 }); },
  'gym.update': async (c, p) => {
    const tz = text(p.timezone, 'the time zone'), currency = String(p.currency || '').toUpperCase();
    try { dayIn(tz); } catch { fail('Enter a time zone such as Asia/Kolkata.'); }
    if (!/^[A-Z]{3}$/.test(currency)) fail('Enter a 3-letter currency code such as INR.');
    await c.repo.update('gyms', { id: c.gym.id }, { name: text(p.name, 'the gym name'), city: text(p.city, 'the city', { need: false }), address: text(p.address, 'the address', { need: false, max: 300 }), phone: p.phone ? phone(p.phone) : null, tax_id: text(p.tax_id, 'the tax number', { need: false, max: 40 }), phone_code: text(String(p.phone_code || '').replace(/\D/g, ''), 'the country code', { max: 4 }), currency, timezone: tz, message_note: text(p.message_note, 'the closing line', { need: false, max: 200 }) });
  },
};
// What each action needs. Anything not listed needs only front-desk access.
const NEED = { 'pt.remove': 2, 'pt.trainer': 2, 'feed.load': 2, 'feed.remove': 2, 'feed.keep': 2, 'feed.toggle': 3, 'site.save': 3, 'site.media': 3, 'site.domain': 3, 'gym.look': 3, 'gym.paying': 3, 'member.archive': 2, 'member.freeze': 2, 'member.unfreeze': 2, 'payment.month': 2, 'plan.save': 2, 'plan.toggle': 2, 'expense.save': 2, 'expense.remove': 2, 'staff.save': 2, 'staff.archive': 2, 'payment.void': 3, 'login.create': 3, 'login.toggle': 3, 'login.reset': 3, 'gym.update': 3 };
const READS = ['feed.load', 'gym.load', 'member.get', 'payment.month'];

export const ADMIN = {
  async 'admin.load'(c) {
    const [gyms, plans, payments, note, look] = await Promise.all([c.repo.gyms(), c.repo.find('saas_plans', {}, { order: 'sort' }), c.repo.find('saas_payments', { paid_on: { gte: addMonths(c.today.slice(0, 8) + '01', -5) } }, { order: 'created_at', desc: true }), c.repo.one('settings', { id: 'announcement' }), c.repo.one('settings', { id: 'admin_look' })]);
    const by = Object.fromEntries(gyms.map(g => [g.id, g.name]));
    return { today: c.today, hour: hourIn(), user: { name: c.user.name, email: c.user.email, role: 'admin' }, plans, announcement: note?.value || '', look: look?.value || 'bento', payments: payments.map(p => ({ ...p, gym_name: by[p.gym_id] })), gyms: gyms.map(openGym).map(g => ({ ...g, sign_in: c.env?.signInUrl?.(g) || null, access: accessOf(g, dayIn(g.timezone)) })) };
  },
  'admin.gym.create': async (c, p) => { const { gym } = await createGym(c.repo, c.env, p); return { id: gym.id }; },
  'admin.gym.pay': (c, p) => c.repo.tx(async t => {
    const plan = found(await t.one('saas_plans', { id: p.saas_plan_id }), 'plan');
    return applySaasPayment(t, p.gym_id, { plan, months: num(p.months, 'number of months', { min: 1, max: 24, int: true }), amount: num(p.amount, 'amount'), method: pick(p.method, METHODS, 'payment method'), reference: text(p.reference, 'the reference', { need: false, max: 100 }) });
  }),
  'admin.gym.extend': (c, p) => c.repo.tx(async t => { const g = found(await t.one('gyms', { id: p.gym_id }, { lock: true }), 'gym'), today = dayIn(g.timezone), n = num(p.days, 'number of days', { min: 1, max: 365, int: true }); await t.update('gyms', { id: g.id }, { paid_until: addDays(g.paid_until > today ? g.paid_until : today, n) }); }),
  'admin.gym.domain.set': async (c, p) => saveDomain(c.repo, c.env, found(await c.repo.one('gyms', { id: String(p.gym_id) }), 'gym'), p.domain),
  'admin.gym.domain': async (c, p) => { const g = found(await c.repo.one('gyms', { id: p.gym_id }), 'gym'); if (!g.custom_domain) fail('Enter this gym’s domain first.'); await c.repo.update('gyms', { id: g.id }, { domain_live: !!p.live }); },
  // The website designer
  async 'admin.site.load'(c, p) {
    const g = found(await c.repo.one('gyms', { id: String(p.gym_id) }), 'gym'), plans = await c.repo.find('plans', { gym_id: g.id, active: true }, { order: 'created_at' });
    return { gym: { ...openGym(g), site_url: c.env.siteUrl(g) }, plans: plans.map(({ id, name, price, duration, unit, kind, sessions }) => ({ id, name, price, duration, unit, kind, sessions })) };
  },
  async 'admin.site.save'(c, p) { const g = found(await c.repo.one('gyms', { id: String(p.gym_id) }), 'gym'), site_design = cleanDesign(p.design); await saveSite(c.repo, g, p); await c.repo.update('gyms', { id: g.id }, { site_design }); },
  // A custom-coded website: its own Vercel project, shown on this gym's address by proxy.js.
  async 'admin.site.custom'(c, p) {
    const g = found(await c.repo.one('gyms', { id: String(p.gym_id) }), 'gym'), raw = String(p.url || '').trim();
    if (!raw) { await c.repo.update('gyms', { id: g.id }, { custom_site: null }); return; }
    let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { fail('Enter the website’s Vercel address, such as steelyard-site.vercel.app.'); }
    const h = u.hostname.toLowerCase(), local = !!c.env.localSites && h === 'localhost';
    if (!local && (u.protocol !== 'https:' || u.port || u.username || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(h))) fail('Enter the website’s Vercel address, such as steelyard-site.vercel.app.');
    // Pointing a gym at an address this app already answers would go round in circles.
    if (c.env.ownHost(h) || await c.repo.one('gyms', { custom_domain: h.replace(/^www\./, '') })) fail('That address already opens this app. Use the design’s own Vercel address instead.');
    if (c.env.reach && !await c.env.reach(u.origin)) fail('That address did not open. Check it works in a private window, then try again.');
    await c.repo.update('gyms', { id: g.id }, { custom_site: u.origin, site_on: true });
  },
  async 'admin.site.media'(c, p) { await saveMedia(c.repo, found(await c.repo.one('gyms', { id: String(p.gym_id) }), 'gym'), p); },
  'admin.gym.suspend': async (c, p) => {
    const g = found(await c.repo.one('gyms', { id: p.gym_id }), 'gym'), paid = await c.repo.count('saas_payments', { gym_id: g.id });
    await c.repo.update('gyms', { id: g.id }, { status: p.suspend ? 'suspended' : paid ? 'active' : 'trial' });
  },
  // Removes a gym and everything in it for good. The typed name guards against a wrong tap.
  'admin.gym.delete': (c, p) => c.repo.tx(async t => {
    const g = found(await t.one('gyms', { id: String(p.gym_id) }, { lock: true }), 'gym'), same = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (same(p.name) !== same(g.name)) fail(`Type the gym’s name exactly: ${g.name}`);
    for (const x of ['post_likes', 'post_reports', 'post_photos', 'posts', 'workout_sets', 'workouts', 'connections', 'pay_orders', 'payments', 'memberships', 'members', 'plans', 'leads', 'expenses', 'staff', 'saas_orders', 'saas_payments', 'gym_media', 'users']) await t.remove(x, { gym_id: g.id });
    await t.remove('gyms', { id: g.id });
  }),
  'admin.owner.reset': async (c, p) => { const u = found(await c.repo.one('users', { gym_id: p.gym_id, role: 'owner' }), 'owner'); await c.repo.update('users', { id: u.id }, { password_hash: await c.env.hash(pass(p.password)), token_version: u.token_version + 1 }); },
  async 'admin.plan.save'(c, p) {
    const limit = (v, l) => v === '' || v == null ? null : num(v, l, { min: 1, int: true });
    const v = { name: text(p.name, 'the plan name', { max: 60 }), price: num(p.price, 'price'), member_limit: limit(p.member_limit, 'member limit'), login_limit: limit(p.login_limit, 'login limit'), active: p.active !== false && p.active !== 'false' };
    if (p.id) return found((await c.repo.update('saas_plans', { id: p.id }, v))[0], 'plan');
    return c.repo.insert('saas_plans', { id: id(), ...v, sort: await c.repo.count('saas_plans', {}) });
  },
  async 'admin.look'(c, p) { const value = pick(p.look, Object.keys(LOOKS), 'look'); if (!(await c.repo.update('settings', { id: 'admin_look' }, { value })).length) await c.repo.insert('settings', { id: 'admin_look', value }); },
  async 'admin.announce'(c, p) {
    const value = text(p.text, 'the announcement', { need: false, max: 240 });
    if (!(await c.repo.update('settings', { id: 'announcement' }, { value })).length) await c.repo.insert('settings', { id: 'announcement', value });
  },
};

// The few numbers your own website may show. No owner, member or contact details.
export async function summary(repo, user) {
  const d = await ADMIN['admin.load']({ repo, user, today: dayIn() }), price = g => d.plans.find(p => p.id === g.saas_plan_id)?.price || 0, late = d.gyms.filter(g => ['grace', 'locked'].includes(g.access.state));
  return { currency: 'INR', gyms: d.gyms.length, paying: d.gyms.filter(g => g.access.state === 'active').length, trials: d.gyms.filter(g => g.access.state === 'trial').length, members: d.gyms.reduce((s, g) => s + g.members, 0),
    collected_this_month: d.payments.filter(p => p.paid_on.startsWith(d.today.slice(0, 7))).reduce((s, p) => s + p.amount, 0), overdue_total: late.reduce((s, g) => s + price(g), 0), overdue: late.map(g => ({ gym: g.name, days_late: -g.access.left, amount: price(g) })).sort((a, b) => b.days_late - a.days_late) };
}
export async function dispatch({ repo, env, user }, action, p = {}) {
  if (!user) fail('Sign in to continue.', 401);
  if (!p || typeof p !== 'object') fail('Bad request.');
  if (user.role === 'admin') {
    if (!Object.hasOwn(ADMIN, action)) fail('Not allowed.', 403);
    return ADMIN[action]({ repo, env, user, today: dayIn() }, p);
  }
  if (!Object.hasOwn(GYM, action)) fail('Not allowed.', 403);
  const gym = found(await repo.one('gyms', { id: user.gym_id }), 'gym'), today = dayIn(gym.timezone), state = accessOf(gym, today).state;
  if (LEVEL[user.role] < (NEED[action] || 1)) fail('Your login does not have access to this.', 403);
  if (state === 'suspended' && action !== 'gym.load') fail('This gym account is suspended.', 403);
  if (state === 'locked' && !READS.includes(action)) fail('Your subscription has ended. Renew it in Settings to make changes.', 402);
  return GYM[action]({ repo, env, user, gym, today }, p);
}
