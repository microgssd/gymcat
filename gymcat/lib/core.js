// Shared by server, browser and demo. Rename the product here.
import { locale, tr, tt } from './i18n.js';
export const BRAND = 'Gymcat';
export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 3;
export const METHODS = ['UPI', 'Cash', 'Card', 'Bank transfer'];
export const EXPENSE_TYPES = ['Rent', 'Electricity', 'Salaries', 'Equipment', 'Maintenance', 'Marketing', 'Other'];
export const LEAD_STATUS = { new: 'New', trial: 'Trial booked', joined: 'Joined', lost: 'Lost' };
export const ROLES = { owner: 'Owner', manager: 'Manager', desk: 'Front desk' };

export class UserError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

const pad = n => String(n).padStart(2, '0');
const utc = d => new Date(d + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const parts = (tz, at) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at).map(p => [p.type, p.value]));
export const dayIn = (tz = 'Asia/Kolkata', at = new Date()) => { const p = parts(tz, at); return `${p.year}-${p.month}-${p.day}`; };
export const hourIn = (tz = 'Asia/Kolkata', at = new Date()) => Number(parts(tz, at).hour);
export const addDays = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
export const diffDays = (a, b) => Math.round((utc(a) - utc(b)) / 864e5);
export const addMonths = (d, n) => {
  const [y, m, day] = d.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  return `${last.getUTCFullYear()}-${pad(last.getUTCMonth() + 1)}-${pad(Math.min(day, last.getUTCDate()))}`;
};
// Last valid day. 5 Jan + 1 month = 4 Feb; 31 Jan + 1 month = 28 Feb.
export const periodEnd = (start, n, unit = 'month') => {
  if (unit === 'day') return addDays(start, n - 1);
  const e = addMonths(start, n);
  return e.slice(8) === start.slice(8) ? addDays(e, -1) : e;
};

// frozen | upcoming | active | expiring | expired
export const statusOf = (m, today) => {
  if (m.frozen_on) return 'frozen';
  if (!m.end_date || m.end_date < today) return 'expired';
  if (m.cover_start > today) return 'upcoming';
  return diffDays(m.end_date, today) <= 7 ? 'expiring' : 'active';
};
export const STATUS = { active: 'Active', expiring: 'Expiring', expired: 'Expired', frozen: 'Frozen', upcoming: 'Starts soon' };

// Access a gym has, given what it has paid you.
export const accessOf = (gym, today) => {
  const left = diffDays(gym.paid_until, today);
  if (gym.status === 'suspended') return { state: 'suspended', left };
  if (left < -GRACE_DAYS) return { state: 'locked', left };
  if (left < 0) return { state: 'grace', left };
  return { state: gym.status, left };
};

export const money = (n, cur = 'INR') => new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en', { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n || 0);
export const niceDate = (d, year) => d ? new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' }).format(utc(d)) : tt`Not set`;
export const monthName = (ym, style = 'long') => new Intl.DateTimeFormat(locale(), { month: style, timeZone: 'UTC' }).format(utc(ym + '-01'));
export const waLink = (code, phone, text) => { const p = String(phone).replace(/\D/g, ''); return `https://wa.me/${p.length > 10 ? p : code + p}?text=${encodeURIComponent(text)}`; };

export const LOOKS = { bento: 'Tiles', wallet: 'Wallet', gauge: 'Gauge' };
// Personal training runs beside the membership. none | paused | upcoming | on | ending | ended
export const ptState = (m, today) => {
  if (!m.pt_end) return 'none';
  if (m.pt_end < (m.frozen_on || today)) return 'ended';
  if (m.frozen_on) return 'paused';
  if (m.pt_from > today) return 'upcoming';
  return diffDays(m.pt_end, today) <= 7 ? 'ending' : 'on';
};
export const dueFor = m => !(m.pt_due > 0) ? m.plan_name : m.due > m.pt_due ? tt`${m.plan_name} and personal training` : tt`Personal training`;
export const ptMessage = (gym, m, today, trainer) => [tt`Hi ${m.name.split(' ')[0]},`, '', m.pt_end < today ? tt`Your personal training at ${gym.name} ended on ${longDate(m.pt_end)}.` : tt`Your personal training at ${gym.name} ends on ${longDate(m.pt_end)}.`, '', tt`*Reply to this message to renew it.*`, '', gym.message_note || tt`Thank you!`].join('\n');
// What a member should pay now: money owed first, otherwise their next membership.
export const owed = (m, plan, today) => {
  if (m.due > 0) return { kind: 'due', amount: m.due, plan: dueFor(m) };
  if (plan && plan.price >= 1 && ['expiring', 'expired'].includes(statusOf(m, today))) return { kind: 'renew', amount: plan.price, plan: plan.name, plan_id: plan.id };
  return null;
};
export const longDate = d => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(utc(d));
export const canPay = gym => !!(gym.upi_id || gym.online_pay);
// The exact WhatsApp message, in plain words. *stars* are how WhatsApp makes text bold.
export const message = (gym, m, o, today, url) => [
  tt`Hi ${m.name.split(' ')[0]},`, '',
  o?.kind === 'due' ? tt`Your fees at ${gym.name} are due.` : m.end_date < today ? tt`Your membership at ${gym.name} ended on ${longDate(m.end_date)}.` : tt`Your membership at ${gym.name} is valid until ${longDate(m.end_date)}.`,
  ...(o ? ['', tt`*Please pay ${money(o.amount, gym.currency)}*`, tt`For: ${o.plan}`, '', ...(url && canPay(gym) ? [tt`*Tap to pay:*`, url] : [tt`You can pay at the front desk.`])] : []),
  '', gym.message_note || tt`Thank you!`].join('\n');
export const upiLink = (gym, amount, note, app = 'upi://pay') => `${app}?${new URLSearchParams({ pa: gym.upi_id, pn: gym.name, am: Number(amount).toFixed(2), cu: 'INR', tn: note })}`.replaceAll('+', '%20');

/* Member workouts */
export const EXERCISES = { Legs: [['Squat', 'weight'], ['Leg press', 'weight'], ['Lunges', 'weight'], ['Hip thrust', 'weight']], Back: [['Deadlift', 'weight'], ['Lat pulldown', 'weight'], ['Row', 'weight'], ['Pull-ups', 'reps']], Chest: [['Bench press', 'weight'], ['Push-ups', 'reps']], Arms: [['Shoulder press', 'weight'], ['Bicep curl', 'weight'], ['Tricep pushdown', 'weight']], Core: [['Plank', 'time'], ['Sit-ups', 'reps']], Cardio: [['Running', 'distance'], ['Cycling', 'distance'], ['Rowing', 'distance']] };
export const MOMENTS = ['Workout done', 'Feeling strong', 'Early start', 'Back at it', 'Tough day, still came', 'Training with friends'];
export const KIND = { weight: { unit: 'kg', max: 600, step: 2.5, start: 20 }, reps: { unit: 'reps', max: 500, step: 1, start: 10 }, time: { unit: 'seconds', max: 7200, step: 5, start: 30 }, distance: { unit: 'km', max: 200, step: .5, start: 2 } };
export const amountText = (kind, n) => kind === 'time' ? n < 60 ? tt`${n} sec` : `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')} ${tr('min')}` : `${+Number(n).toFixed(2)} ${tr(KIND[kind]?.unit || '')}`;
export const AUDIENCE = { friends: 'My connections', gym: 'Everyone at my gym', me: 'Only me' };
// Members see each other as "Rohan D.", never a full name or number.
export const shortName = n => { const [a, ...b] = String(n).trim().split(/\s+/); return b.length ? `${a} ${b.at(-1)[0]}.` : a; };
export const ago = (iso, now = Date.now()) => { const m = Math.max(0, (now - new Date(iso)) / 6e4); return m < 2 ? tt`Just now` : m < 60 ? tt`${Math.round(m)} min ago` : m < 1440 ? tt`${Math.round(m / 60)} h ago` : m < 2880 ? tt`Yesterday` : tt`${Math.floor(m / 1440)} days ago`; };

/* White label */
export const slugify = s => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
export const RESERVED = ['www', 'app', 'admin', 'api', 'login', 'signin', 'signup', 'mail', 'help', 'support', 'pay', 'm', 'g', 'static', 'status', 'billing', 'dashboard'];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => '#' + rgb(a).map((x, i) => Math.round(x + (rgb(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
const lum = h => { const [r, g, b] = rgb(h).map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const until = (h, to, bg, min) => { for (let i = 0; i < 40 && contrast(h, bg) < min; i++) h = mix(h, to, .08); return h; };
// Turns any colour a gym picks into a readable set, so a pale or neon choice never makes text vanish.
export const brandVars = h => {
  if (!/^#[0-9a-f]{6}$/i.test(h || '')) return {};
  const light = until(h, '#000000', '#ffffff', 4.8), dark = until(h, '#ffffff', '#1d1c20', 5.5), deep = until(mix(h, '#000000', .3), '#000000', '#ffffff', 7);
  // The part of the main tile already collected: lighter than the tile, still dark enough for white words.
  let tf = until(h, '#000000', '#ffffff', 4.6); if (contrast(tf, deep) < 1.35) tf = until(mix(deep, '#ffffff', .28), '#000000', '#ffffff', 4.6);
  return { '--brand': h, '--brand-on': contrast(h, '#ffffff') >= contrast(h, '#000000') ? '#ffffff' : '#000000', '--act': `light-dark(${light}, ${dark})`, '--act-on': 'light-dark(#ffffff, #16131a)', '--t0': deep, '--tf': tf, '--go': `light-dark(${light}, ${dark})`, '--go-on': 'light-dark(#ffffff, #16131a)', '--w0': deep, '--field': deep, '--on': '#ffffff' };
};

/* Website banner */
export const BANNERS = { poster: 'Big words', logo: 'Logo', photo: 'Photo', split: 'Photo and words', own: 'My own picture' };
export const LETTERS = { tall: 'Tall', wide: 'Wide', clean: 'Clean', classic: 'Classic' };
export const SHOTS = ['shot_a', 'shot_b', 'shot_c', 'shot_d'];
const DESIGN = { style: 'poster', letters: 'tall', color: '', words: '', theme: 'light', align: 'left', grip: true, size: 3, shade: 55, x: 50, y: 50, line: '', button: 'Join now' };
export const parse = s => { try { return typeof s === 'string' ? JSON.parse(s) || {} : s || {}; } catch { return {}; } };
export const designOf = g => ({ ...DESIGN, ...parse(g.site_design) });
// The version of a gym's picture, or nothing if it has none.
export const mediaV = (g, kind) => ['logo', 'cover'].includes(kind) ? g?.[kind + '_v'] : parse(g?.site_media)[kind];
export const inkOn = h => contrast(h, '#ffffff') >= 3.2 ? '#ffffff' : '#14110f';
export const bannerVars = g => { const d = designOf(g), brand = /^#[0-9a-f]{6}$/i.test(g.brand_color || '') ? g.brand_color : '#1d1a22', bg = d.color || brand; return { ...brandVars(brand), '--brand': brand, '--brand-on': inkOn(brand), '--h-bg': bg, '--h-on': d.words || inkOn(bg) }; };
