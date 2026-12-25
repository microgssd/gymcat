'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { call, DEMO, mediaUrl } from '../lib/client.js';
import { bannerVars, brandVars, money } from '../lib/core.js';
import { Brand, Ctx, Field, Icon, Sheet } from './ui.jsx';
import { Logo } from './site.jsx';
import { GYM_VIEWS, GymStrip } from './gym.jsx';
import { ADMIN_VIEWS } from './admin.jsx';

export default function App({ brand }) {
  const [me, setMe] = useState();
  useEffect(() => { call('auth.me').then(setMe, () => setMe(null)); }, []);
  if (me === undefined) return null;
  return me ? <Shell key={me.role} role={me.role} leave={() => { location.hash = ''; setMe(null); }} /> : <Gate done={setMe} brand={brand} />;
}

function Gate({ done, brand }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async e => { e.preventDefault(); setErr(''); setBusy(true); try { done(await call('auth.login', { ...Object.fromEntries(new FormData(e.currentTarget)), gym: brand?.slug })); } catch (x) { setErr(x.message); setBusy(false); } };
  if (brand) return <div className="gate own-gate" style={bannerVars(brand)}><div className="art"><div className="gate-name"><Logo gym={brand} size={104} /><p className="big">{brand.name}</p></div></div><div className="in"><form className="form" onSubmit={send}><h1>Staff sign in</h1><Field name="email" label="Email" type="email" required autoComplete="username" /><Field name="password" label="Password" type="password" required autoComplete="current-password" hint="Forgot it? Ask the gym owner for a new one." />{err && <p className="err" role="alert">{err}</p>}<button className="btn go wide" disabled={busy}>Sign in</button></form></div></div>;
  // Your own address: straight to sign-in, nothing to sell.
  return <main className="plain-gate"><form className="form" onSubmit={send}><h1>Sign in</h1><Field name="email" label="Email" type="email" required autoComplete="username" /><Field name="password" label="Password" type="password" required autoComplete="current-password" />{err && <p className="err" role="alert">{err}</p>}<button className="btn go huge" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</button></form></main>;
}

function Shell({ role, leave }) {
  const admin = role === 'admin', [d, setD] = useState(null), [err, setErr] = useState(''), [hash, setHash] = useState(''), [sheet, setSheet] = useState(null), [toast, setToast] = useState(null), timer = useRef();
  const load = useCallback(async () => { try { setD(await call(admin ? 'admin.load' : 'gym.load')); setErr(''); } catch (e) { if (e.status === 401) leave(); else setErr(e.message); } }, [admin]);
  useEffect(() => { load(); const h = () => setHash(location.hash.slice(1)), v = () => { if (!document.hidden) load(); }; h(); addEventListener('hashchange', h); document.addEventListener('visibilitychange', v); return () => { removeEventListener('hashchange', h); document.removeEventListener('visibilitychange', v); }; }, [load]);
  // Payments made on a member's phone show up here without a refresh.
  const seen = useRef();
  useEffect(() => { if (admin) return; const t = setInterval(() => { if (!document.hidden) load(); }, 20000); return () => clearInterval(t); }, [admin, load]);
  useEffect(() => { if (d?.pending && !DEMO) call('pay.sync').then(n => n && load(), () => {}); }, [d]);
  useEffect(() => { if (!d?.payments || admin) return; const top = d.payments[0]?.receipt_no || 0, p = d.payments[0]; if (seen.current != null && top > seen.current && p.method === 'Razorpay') say(`${p.member_name} paid ${money(p.amount, d.gym.currency)}`); seen.current = top; }, [d]);
  useEffect(() => { if (admin || !d?.gym || DEMO) return; document.title = d.gym.name; const src = mediaUrl(d.gym, 'logo'); if (src) { let l = document.querySelector('link[rel=icon]') || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' })); l.href = src; } }, [d?.gym?.name, d?.gym?.logo_v]);
  const say = (text, no) => { clearTimeout(timer.current); setToast({ text, no }); timer.current = setTimeout(() => setToast(null), 4500); };
  const out = async () => { await call('auth.logout').catch(() => {}); leave(); };
  if (!d) return <div className={'wrap ' + (admin ? 'admin' : '')} style={{ paddingTop: 40 }}>{err ? <><p className="err">{err}</p><button className="btn" onClick={load}>Try again</button></> : <p className="soft">Loading</p>}</div>;
  const views = (admin ? ADMIN_VIEWS : GYM_VIEWS).filter(v => !v.show || v.show(d)), [at, arg] = hash.split('/'), view = views.find(v => v.id === at) || views[0], main = views.length > 4 ? views.slice(0, 4) : views, rest = views.slice(main.length);
  const go = id => { location.hash = id; setSheet(null); scrollTo(0, 0); };
  const app = {
    d, arg, go, say, out, load, close: () => setSheet(null), open: (title, body) => setSheet({ title, body, key: Math.random() }),
    // do(): run a change, refresh, confirm. Forms get the error thrown back so it shows beside the button.
    async do(action, payload, ok, keep) { const r = await call(action, payload); await load(); if (!keep) setSheet(null); if (ok) say(ok); return r; },
    async tap(action, payload, ok, keep) { try { return await app.do(action, payload, ok, keep); } catch (e) { say(e.message, true); } },
  };
  const Nav = v => <button key={v.id} aria-current={view === v ? 'page' : undefined} onClick={() => go(v.id)}><Icon n={v.icon} />{v.label}{v.count?.(d) > 0 && <span className="count">{v.count(d)}</span>}</button>;
  const View = view.view;
  return <Ctx.Provider value={app}><div className={'app' + (admin ? ' admin' : '')} style={admin ? undefined : brandVars(d.gym.brand_color)}>
    <aside className="side">{admin ? <Brand /> : <div className="brand"><Logo gym={d.gym} size={38} /><span>{d.gym.name}</span></div>}<nav aria-label="Main">{views.map(Nav)}</nav><div className="who"><b>{d.user.name}</b><p className="soft">{admin ? 'Super admin' : d.gym.name}</p><button className="link" onClick={out}>Sign out</button></div></aside>
    <main>{!admin && <GymStrip />}<View key={view.id} /></main>
    <nav className="tabs" aria-label="Main">{main.map(v => <button key={v.id} aria-current={view === v ? 'page' : undefined} onClick={() => go(v.id)}><Icon n={v.icon} />{v.label}</button>)}
      <button aria-current={rest.includes(view) ? 'page' : undefined} onClick={() => app.open(admin ? 'Super admin' : d.gym.name, <More rest={rest} Nav={Nav} out={out} />)}><Icon n="more" />More</button></nav>
    {sheet && <Sheet key={sheet.key} title={sheet.title} onClose={app.close}>{sheet.body}</Sheet>}
    {toast && <div className={'toast' + (toast.no ? ' no' : '')} role="status" popover="manual" ref={el => { try { el?.showPopover(); } catch {} }}>{toast.text}</div>}</div></Ctx.Provider>;
}
const More = ({ rest, Nav, out }) => <div className="menu">{rest.map(Nav)}<button onClick={out}><Icon n="exit" />Sign out</button></div>;
