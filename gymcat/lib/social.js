// What members can do for themselves: workouts, personal bests, connections and the feed.
// ctx.me is the member proven by link + PIN. Every query is limited to ctx.gym.id.
import { UserError, KIND, MOMENTS, AUDIENCE, EXERCISES, addDays, addMonths, diffDays, shortName, dayIn } from './core.js';
import { byToken } from './actions.js';

const id = () => crypto.randomUUID(), fail = (m, s) => { throw new UserError(m, s); }, now = () => new Date().toISOString();
const KNOWN = Object.fromEntries(Object.values(EXERCISES).flat());
const PHOTO = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/, SIG = { 'image/png': 'iVBORw0KGgo', 'image/jpeg': '/9j/', 'image/webp': 'UklGR' };
// Under 18s can log and keep photos for themselves, but never appear to other members.
export const isAdult = (m, today) => !m.dob || diffDays(today, m.dob) >= 18 * 365.25;

export async function links(repo, gym, me) {
  const w = { gym_id: gym.id }, all = [...await repo.find('connections', { ...w, from_id: me.id }), ...await repo.find('connections', { ...w, to_id: me.id })], other = c => c.from_id === me.id ? c.to_id : c.from_id, set = f => new Set(all.filter(f).map(other));
  return { all, friends: set(c => c.status === 'yes'), blocked: set(c => c.status === 'blocked') };
}
const visible = (p, author, me, L) => p.member_id === me.id || (!p.hidden_at && p.audience !== 'me' && author?.social_on && !author.archived_at && !L.blocked.has(p.member_id) && (p.audience === 'gym' || L.friends.has(p.member_id)));
export async function canSee(repo, gym, me, postId) {
  const p = await repo.one('posts', { id: String(postId), gym_id: gym.id }); if (!p || (p.hidden_at && p.member_id !== me.id)) return null;
  if (p.member_id !== me.id && (!gym.feed_on || !me.social_on)) return null;
  return visible(p, await repo.one('members', { id: p.member_id, gym_id: gym.id }), me, await links(repo, gym, me)) ? p : null;
}
async function show(c, posts, people) {
  const ids = posts.map(p => p.id), likes = ids.length ? await c.repo.find('post_likes', { gym_id: c.gym.id, post_id: { in: ids } }) : [];
  return posts.map(p => ({ id: p.id, type: p.type, title: p.title, kind: p.kind, amount: p.amount, before: p.before, audience: p.audience, photo: p.photo, at: p.created_at, mine: p.member_id === c.me.id, name: p.member_id === c.me.id ? 'You' : shortName(people[p.member_id].name), who: p.member_id, likes: likes.filter(l => l.post_id === p.id).length, liked: likes.some(l => l.post_id === p.id && l.member_id === c.me.id) }));
}
const people = async c => Object.fromEntries((await c.repo.find('members', { gym_id: c.gym.id })).map(m => [m.id, m]));
const open = c => { if (!c.gym.feed_on) fail('Your gym has turned the feed off.', 403); if (!c.me.social_on) fail('Join the feed first.', 403); };
async function photo(t, c, postId, data) {
  const m = PHOTO.exec(data || ''); if (!m || !m[2].startsWith(SIG[m[1]])) fail('Use a photo from your camera or gallery.'); if (m[2].length > 9e5) fail('That photo is too large.');
  await t.remove('post_photos', { post_id: postId, gym_id: c.gym.id }); await t.insert('post_photos', { post_id: postId, gym_id: c.gym.id, mime: m[1], data: m[2] });
}
const audience = (c, a) => !Object.hasOwn(AUDIENCE, a) ? fail('Choose who can see this.') : a === 'me' || (c.gym.feed_on && c.me.social_on) ? a : fail('Join the feed to share with others.');

// Every workout in order, with the records it set. Judged against the member's whole history, so old months stay right.
function log(workouts, sets) {
  const at = {}, by = {}; for (const s of sets) (at[s.workout_id] ||= []).push(s);
  const list = [...workouts].sort((a, b) => a.day < b.day || (a.day === b.day && a.created_at < b.created_at) ? -1 : 1).map(x => {
    const top = {}, mine = at[x.id] || []; for (const s of mine) top[s.exercise] = Math.max(top[s.exercise] || 0, s.amount);
    const bests = Object.keys(top).filter(k => by[k] && top[k] > by[k].best);
    for (const s of mine) { const e = by[s.exercise] ||= { exercise: s.exercise, kind: s.kind, best: 0, days: {} }; e.best = Math.max(e.best, s.amount); e.days[x.day] = Math.max(e.days[x.day] || 0, s.amount); }
    return { id: x.id, day: x.day, bests, sets: mine.map(({ exercise, kind, amount, reps }) => ({ exercise, kind, amount, reps })) };
  });
  return { list, by };
}
// Weeks in a row with at least one logged workout. This week counts once they log one, and does not break the run before that.
export const streak = (days, today) => { const had = new Set(days.map(d => Math.floor(diffDays(today, d) / 7))); let n = 0, i = had.has(0) ? 0 : 1; while (had.has(i)) { n++; i++; } return n; };
export const ME = {
  // Months older than the recent window, fetched when the member turns the calendar back.
  async 'me.month'(c, p) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month || '')) fail('Choose a month.'); const w = { gym_id: c.gym.id, member_id: c.me.id }, a = p.month + '-01', b = addDays(addMonths(a, 1), -1);
    const [workouts, sets] = await Promise.all([c.repo.find('workouts', w), c.repo.find('workout_sets', w, { order: 'pos' })]);
    return { workouts: log(workouts, sets).list.filter(x => x.day >= a && x.day <= b).reverse() };
  },
  async 'me.load'(c) {
    const w = { gym_id: c.gym.id, member_id: c.me.id }, [workouts, sets, mine, all, L] = await Promise.all([c.repo.find('workouts', w), c.repo.find('workout_sets', w, { order: 'pos' }), c.repo.find('posts', w, { order: 'created_at', desc: true, limit: 60 }), people(c), links(c.repo, c.gym, c.me)]);
    const { list, by } = log(workouts, sets), progress = Object.values(by).map(e => { const pts = Object.entries(e.days).map(([d, v]) => ({ d, v })); return { exercise: e.exercise, kind: e.kind, best: Math.max(...pts.map(p => p.v)), first: pts[0].v, since: pts[0].d, points: pts.slice(-40) }; }).sort((a, b) => a.points.at(-1).d < b.points.at(-1).d ? 1 : -1);
    const on = c.gym.feed_on && c.me.social_on, feed = on ? await ME['me.feed'](c, { tab: 'friends' }) : [], likes = mine.length ? await c.repo.find('post_likes', { gym_id: c.gym.id, post_id: { in: mine.map(p => p.id) } }) : [];
    return { adult: isAdult(c.me, c.today), social_on: c.me.social_on, share_bests: c.me.share_bests, feed_on: c.gym.feed_on, workouts: list.filter(x => x.day > addDays(c.today, -100)).reverse(), since: list[0]?.day || null, weeks: streak(list.map(q => q.day), c.today), total: workouts.length, progress,
      posts: await show(c, mine, all), likes: likes.length, friends: L.friends.size, updates: feed.filter(p => !p.mine).slice(0, 3), fresh: feed.filter(p => !p.mine && p.at > (c.me.feed_seen || '')).length, asks: on ? L.all.filter(x => x.status === 'asked' && x.to_id === c.me.id && all[x.from_id]?.social_on).length : 0 };
  },
  async 'me.workout.save'(c, p) {
    const day = String(p.day || c.today); if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > c.today || day < addDays(c.today, -14)) fail('Choose a day in the last two weeks.');
    const items = (Array.isArray(p.items) ? p.items : []).slice(0, 20).map(x => { const exercise = String(x.exercise || '').trim().slice(0, 40), kind = KNOWN[exercise] || x.kind; if (!exercise || !Object.hasOwn(KIND, kind)) fail('Choose an exercise.');
      return { exercise, kind, sets: (Array.isArray(x.sets) ? x.sets : []).slice(0, 12).map(s => { const amount = Math.round(Number(s.amount) * 100) / 100, reps = kind === 'weight' ? Number(s.reps) : null; if (!(amount > 0 && amount <= KIND[kind].max)) fail(`Check the numbers for ${exercise}.`); if (kind === 'weight' && !(Number.isInteger(reps) && reps > 0 && reps <= 500)) fail(`Enter how many reps you did for ${exercise}.`); return { amount, reps }; }) }; }).filter(x => x.sets.length);
    if (!items.length) fail('Add at least one exercise.'); if (new Set(items.map(x => x.exercise)).size < items.length) fail('Each exercise can be added once.');
    const w = { gym_id: c.gym.id, member_id: c.me.id };
    return c.repo.tx(async t => {
      await t.one('members', { id: c.me.id, gym_id: c.gym.id }, { lock: true });
      const old = await t.find('workout_sets', { ...w, exercise: { in: items.map(x => x.exercise) } }), wo = await t.insert('workouts', { id: id(), ...w, day }), bests = [], share = c.gym.feed_on && c.me.social_on && c.me.share_bests; let pos = 0;
      for (const x of items) {
        for (const s of x.sets) await t.insert('workout_sets', { id: id(), ...w, workout_id: wo.id, exercise: x.exercise, kind: x.kind, ...s, pos: pos++ });
        const before = Math.max(0, ...old.filter(o => o.exercise === x.exercise).map(o => o.amount)), top = Math.max(...x.sets.map(s => s.amount));
        // The first time is a starting point. Beating it is a personal best, and connections hear about it.
        if (before && top > before) { const post = await t.insert('posts', { id: id(), ...w, workout_id: wo.id, type: 'best', title: x.exercise, kind: x.kind, amount: top, before, audience: share ? 'friends' : 'me' }); bests.push({ id: post.id, exercise: x.exercise, kind: x.kind, amount: top, before, shared: share }); }
      }
      return { id: wo.id, bests };
    });
  },
  'me.workout.remove': (c, p) => c.repo.tx(async t => { const w = { gym_id: c.gym.id, workout_id: String(p.id) }, x = await t.one('workouts', { id: w.workout_id, gym_id: c.gym.id, member_id: c.me.id }); if (!x) fail('That workout no longer exists.', 404); for (const q of await t.find('posts', w)) await wipe(t, c, q.id); await t.remove('workout_sets', w); await t.remove('workouts', { id: x.id, gym_id: c.gym.id }); }),
  // Adds a selfie to a personal best, or shares a moment of its own.
  'me.share': (c, p) => c.repo.tx(async t => {
    const a = audience(c, p.audience), w = { gym_id: c.gym.id, member_id: c.me.id };
    if (p.id) { const x = await t.one('posts', { ...w, id: String(p.id) }); if (!x) fail('That post no longer exists.', 404); if (p.photo) await photo(t, c, x.id, p.photo); await t.update('posts', { id: x.id, gym_id: c.gym.id }, { audience: a, photo: x.photo || !!p.photo }); return { id: x.id }; }
    if (!MOMENTS.includes(p.title)) fail('Choose what this moment is.'); if (!p.photo) fail('Add a photo first.');
    if (await t.count('posts', { ...w, type: 'moment', created_at: { gte: new Date(Date.now() - 864e5).toISOString() } }) >= 10) fail('That is enough moments for today.');
    const x = await t.insert('posts', { id: id(), ...w, type: 'moment', title: p.title, audience: a, photo: true }); await photo(t, c, x.id, p.photo); return { id: x.id };
  }),
  async 'me.post.remove'(c, p) { const x = await c.repo.one('posts', { id: String(p.id), gym_id: c.gym.id, member_id: c.me.id }); if (!x) fail('That post no longer exists.', 404); await c.repo.tx(t => wipe(t, c, x.id)); },
  async 'me.feed'(c, p) {
    open(c); const all = await people(c), L = await links(c.repo, c.gym, c.me), w = { gym_id: c.gym.id, hidden_at: null };
    const posts = (await c.repo.find('posts', w, { order: 'created_at', desc: true, limit: 400 })).filter(x => visible(x, all[x.member_id], c.me, L) && (p.tab === 'gym' ? x.audience === 'gym' : x.audience !== 'me' && (L.friends.has(x.member_id) || x.member_id === c.me.id))).slice(0, 60);
    return show(c, posts, all);
  },
  'me.seen': async c => { await c.repo.update('members', { id: c.me.id, gym_id: c.gym.id }, { feed_seen: now() }); },
  async 'me.like'(c, p) {
    open(c); const x = await canSee(c.repo, c.gym, c.me, p.id); if (!x) fail('That post no longer exists.', 404); if (x.member_id === c.me.id) return;
    const w = { gym_id: c.gym.id, post_id: x.id, member_id: c.me.id }, has = await c.repo.one('post_likes', w);
    if (p.on && !has) await c.repo.insert('post_likes', { id: id(), ...w }); if (!p.on && has) await c.repo.remove('post_likes', w);
  },
  async 'me.report'(c, p) { open(c); const x = await canSee(c.repo, c.gym, c.me, p.id); if (!x || x.member_id === c.me.id) fail('That post no longer exists.', 404); const w = { gym_id: c.gym.id, post_id: x.id, member_id: c.me.id }; if (!await c.repo.one('post_reports', w)) await c.repo.insert('post_reports', { id: id(), ...w }); },
  async 'me.people'(c) {
    open(c); const L = await links(c.repo, c.gym, c.me), state = m => { const x = L.all.find(q => q.from_id === m.id || q.to_id === m.id); return !x ? 'none' : x.status === 'yes' ? 'yes' : x.status === 'blocked' ? x.from_id === c.me.id ? 'blocked' : 'gone' : x.from_id === c.me.id ? 'asked' : 'asks'; };
    return Object.values(await people(c)).filter(m => m.id !== c.me.id && m.social_on && !m.archived_at).map(m => ({ id: m.id, name: shortName(m.name), state: state(m) })).filter(m => m.state !== 'gone').sort((a, b) => a.name < b.name ? -1 : 1);
  },
  'me.connect': (c, p) => { open(c); return c.repo.tx(async t => {
    const o = await t.one('members', { id: String(p.id), gym_id: c.gym.id, archived_at: null, social_on: true }); if (!o || o.id === c.me.id) fail('That member is not on the feed.', 404);
    const w = { gym_id: c.gym.id }, x = await t.one('connections', { ...w, from_id: c.me.id, to_id: o.id }) || await t.one('connections', { ...w, from_id: o.id, to_id: c.me.id }), mine = x?.from_id === c.me.id;
    if (x?.status === 'blocked' && !mine) fail('That member is not on the feed.', 404);
    if (p.do === 'ask') { if (!x) await t.insert('connections', { id: id(), ...w, from_id: c.me.id, to_id: o.id, status: 'asked' }); else if (x.status === 'asked' && !mine) await t.update('connections', { id: x.id, ...w }, { status: 'yes' }); }
    else if (p.do === 'accept') { if (x?.status !== 'asked' || mine) fail('That request is no longer open.'); await t.update('connections', { id: x.id, ...w }, { status: 'yes' }); }
    else if (p.do === 'remove') { if (x) await t.remove('connections', { id: x.id, ...w }); }
    else if (p.do === 'block') { if (x) await t.remove('connections', { id: x.id, ...w }); await t.insert('connections', { id: id(), ...w, from_id: c.me.id, to_id: o.id, status: 'blocked' }); }
    else fail('Not allowed.');
  }); },
  async 'me.social'(c, p) {
    if (p.on && !c.gym.feed_on) fail('Your gym has turned the feed off.'); if (p.on && !isAdult(c.me, c.today)) fail('The feed is for members aged 18 and over. You can still log workouts and save photos for yourself.');
    await c.repo.update('members', { id: c.me.id, gym_id: c.gym.id }, { social_on: !!p.on, share_bests: p.share_bests === undefined ? c.me.share_bests : !!p.share_bests });
  },
};
const wipe = async (t, c, post) => { const w = { gym_id: c.gym.id, post_id: post }; for (const x of ['post_photos', 'post_likes', 'post_reports']) await t.remove(x, w); await t.remove('posts', { id: post, gym_id: c.gym.id }); };

export async function meDispatch(repo, action, p, proven) {
  if (!Object.hasOwn(ME, action)) fail('Not allowed.', 403);
  const { row, gym, today } = await byToken(repo, p.token);
  if (!proven(row)) fail('Enter your PIN.', 401);
  const { token, ...payload } = p; return ME[action]({ repo, gym, me: row, today }, payload);
}
