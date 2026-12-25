'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { call, DEMO } from '../lib/client.js';
import { amountText, brandVars, longDate, money, niceDate, statusOf, waLink, diffDays, addDays, shortName } from '../lib/core.js';
import { Lang, LangSetting } from './lang.jsx';
import { Roll, Slider, useEnter } from './motion.jsx';
import { Logo } from './site.jsx';
import { Qr } from './pay.jsx';
import { Icon, Sheet } from './ui.jsx';
import { Logger } from './workout.jsx';
import { Workout } from './progress.jsx';
import { Feed, Update, Best } from './feed.jsx';
import { terr, tr, tt } from '../lib/i18n.js';

const TABS = [['home', 'Home', 'home'], ['workout', 'Workout', 'plan'], ['feed', 'Feed', 'heart'], ['me', 'Me', 'staff']];
export default function MemberPage({ token, lang }) { return <Lang initial={lang} token={token}><Member token={token} /></Lang>; }
function Member({ token }) {
  const [d, setD] = useState(), [x, setX] = useState(), [err, setErr] = useState(''), [tab, setTab] = useState('home'), [sheet, setSheet] = useState(null), [toast, setToast] = useState(''), [best, setBest] = useState(null), [feedTab, setFeedTab] = useState(''), timer = useRef();
  const act = useCallback((a, p) => call(a, { ...p, token }), [token]);
  const load = useCallback(async () => {
    try { const p = await act('portal.load'); setD(p); setErr(''); if (p.locked) await act('me.load').then(setX, e => { if (e.status === 401) setX(null); else throw e; }); else setX(null); } catch (e) { setErr(terr(e.message)); }
  }, [act]);
  useEffect(() => { load(); const v = () => { if (!document.hidden) load(); }, t = setInterval(v, 45000); document.addEventListener('visibilitychange', v); return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); }; }, [load]);
  const stage = useEnter(d ? tab : null);
  if (!d) return <div className="wrap" style={{ paddingTop: 40 }}><p className={err ? 'err' : 'soft'}>{err ? terr(err) : tt`Loading`}</p></div>;
  const say = t => { clearTimeout(timer.current); setToast(terr(t)); timer.current = setTimeout(() => setToast(''), 4000); }, go = t => { setTab(t); scrollTo(0, 0); if (t === 'feed' && x?.fresh) act('me.seen').catch(() => {}); };
  const app = { feedTab, d, x, act, load, say, go, token, close: () => setSheet(null), open: (title, body) => setSheet({ title, body, key: Math.random() }), do: async (a, p, ok) => { try { const r = await act(a, p); await load(); if (ok) say(ok); return r ?? true; } catch (e) { say(e.message); } },
    log: (begin, day) => x ? app.open(tt`Log a workout`, <Logger app={app} day={day} begin={Array.isArray(begin) ? begin : null} done={r => { setSheet(null); load(); if (r.bests.length) setBest(r.bests); else say(tt`Workout saved`); }} />) : go('workout') };
  const Tab = { home: Home, workout: Workout, feed: Feed, me: Me }[tab], n = x ? x.fresh + x.asks : 0;
  return <div className="mapp" style={brandVars(d.gym.brand_color)}><header className="m-head"><Logo gym={d.gym} size={44} /><div><p>{d.gym.name}</p><b>{tt`Hi ${d.member.name.split(' ')[0]}`}</b></div>{x && <button className="btn go" onClick={() => app.log()}><Icon n="plus" />{tt`Workout`}</button>}</header>
    <main ref={stage}>{tab !== 'home' && tab !== 'me' && !x ? <Pin app={app} fresh={!d.locked} /> : <Tab key={tab + feedTab} app={app} />}</main>
    <nav className="m-tabs" aria-label={tt`Main`}><Slider at={TABS.findIndex(t => t[0] === tab)} of={4} />{TABS.map(([k, l, i]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => { setFeedTab(''); go(k); }}><span className="ti"><Icon n={i} />{k === 'feed' && n > 0 && <i>{n}</i>}</span>{tr(l)}</button>)}</nav>
    {sheet && <Sheet key={sheet.key} title={sheet.title} onClose={app.close}>{sheet.body}</Sheet>}
    {best && <Best app={app} bests={best} done={t => { setBest(null); load(); if (t) say(t); setFeedTab(t ? 'mine' : ''); go(t ? 'feed' : 'workout'); }} />}
    {toast && <div className="toast" role="status" popover="manual" ref={el => { try { el?.showPopover(); } catch {} }}>{toast}</div>}</div>;
}
function Pin({ app, fresh }) {
  const [pin, setPin] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async e => { e.preventDefault(); setBusy(true); setErr(''); try { await app.act(fresh ? 'pin.set' : 'pin.enter', { pin }); await app.load(); } catch (x) { setErr(terr(x.message)); } setBusy(false); };
  return <form className="pin" onSubmit={send}><h1>{fresh ? tt`Choose a 4-number PIN` : tt`Enter your PIN`}</h1><p>{fresh ? tt`It keeps your workouts and photos private, even if someone else opens your link.` : tt`Forgot it? Ask the front desk for a new link.`}</p><input aria-label={tt`PIN`} type="password" inputMode="numeric" autoComplete="off" maxLength={4} pattern="\d{4}" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} required />{err && <p className="err" role="alert">{err}</p>}<button className="btn go huge" disabled={busy || pin.length < 4}>{fresh ? tt`Save my PIN` : tt`Open`}</button></form>;
}

function Home({ app }) {
  const { d, x, go } = app, { gym, member: m, today, pay } = d, $ = n => money(n, gym.currency), s = statusOf(m, today), on = s === 'active' || s === 'expiring', left = m.end_date ? diffDays(m.end_date, today) + 1 : 0, all = m.end_date ? diffDays(m.end_date, m.start_date) + 1 : 1, canPay = pay.owed && (pay.online || gym.upi_id);
  const month = x ? new Set(x.workouts.map(w => w.day).filter(k => k.startsWith(today.slice(0, 7)))).size : 0, logged = new Set(x?.workouts.map(w => w.day)), top = x?.posts.find(p => p.type === 'best'), days = Array.from({ length: 28 }, (_, i) => addDays(today, i - 27)), href = `/pay/${app.token}`, payClick = DEMO ? e => { e.preventDefault(); dispatchEvent(new CustomEvent('demo-pay', { detail: app.token || 'kavyademopage234' })); } : undefined;
  const line = { active: tt`Until ${longDate(m.end_date)}`, expiring: tt`Ends ${longDate(m.end_date)}`, expired: tt`Ended ${longDate(m.end_date)}`, frozen: tt`Your days are saved`, upcoming: tt`Starts ${longDate(m.cover_start)}` }[s];
  return <div className="m-home"><section className="pass"><i className="c1" /><i className="c2" /><i className="c3" /><div className="p-top"><b>{m.plan_name}</b><span>{tt`Member ${m.code}`}</span></div><h1>{m.name}</h1><div className="p-low"><div><b className="num">{on ? <Roll>{left}</Roll> : s === 'frozen' ? tt`Paused` : s === 'upcoming' ? tt`Soon` : tt`Ended`}</b>{on && <span>{left === 1 ? tt`day left` : tt`days left`}</span>}<p>{line}</p></div><div className="p-qr"><Qr text={String(m.code)} label={tt`Member number ${m.code}`} /></div></div>{on && <div className="p-bar"><i style={{ width: Math.min(100, left / all * 100) + '%' }} /></div>}</section><p className="p-hint">{tt`Show this at the front desk`}</p>
    {d.pt && <section className="m-pt"><Icon n="plan" /><div><span>{tt`Personal training`}</span><b>{d.pt.trainer || tt`Your trainer is being arranged`}</b><p>{{ paused: tt`Paused with your membership`, upcoming: tt`Starts ${longDate(d.pt.pt_from)}` }[d.pt.state] || tt`Until ${longDate(d.pt.pt_end)}`}{d.pt.pt_sessions > 1 && tt`, ${d.pt.pt_sessions} sessions`}</p></div></section>}
    {pay.owed && <section className="m-due"><div><span>{pay.owed.kind === 'due' ? tt`Fees due` : tt`Renew your membership`}</span><b className="num">{$(pay.owed.amount)}</b></div>{pay.claimed ? <span>{tt`Waiting for the gym to confirm`}</span> : canPay ? <a className="btn" href={href} onClick={payClick}>{tt`Pay now`}</a> : <span>{tt`Pay at the front desk`}</span>}</section>}
    {x?.updates.length > 0 && <section className="m-news"><div className="row between"><h2>{tt`Your connections`}</h2><button className="link" onClick={() => go('feed')}>{tt`See all`}</button></div>{x.updates.map(p => <Update key={p.id} p={p} app={app} />)}</section>}
    {x?.asks > 0 && <button className="m-ask" onClick={() => go('feed')}><b>{x.asks === 1 ? tt`1 member wants to connect` : tt`${x.asks} members want to connect`}</b><span>{tt`See who`}</span></button>}
    <section className="m-tiles"><div className="t-streak"><span><Icon n="fire" />{tt`In a row`}</span><div>{x?.weeks === 1 ? <>{tt`${<b className="num">1</b>} week of training`}</> : <>{tt`${<b className="num">{x?.weeks || 0}</b>} weeks of training`}</>}</div></div>
      <button className="t-visits" onClick={() => go('workout')}><span>{month === 1 ? <>{tt`${<b className="num">1</b>} workout this month`}</> : <>{tt`${<b className="num">{month}</b>} workouts this month`}</>}</span><div className="dots" aria-hidden="true">{days.map(k => <i key={k} className={(logged.has(k) ? 'on' : '') + (k === today ? ' today' : '')} />)}</div></button>
      <button className="t-best" onClick={() => go('workout')}>{top ? <><span>{tt`Latest best`}</span><div><b className="num">{amountText(top.kind, top.amount)}</b>{tr(top.title)}</div></> : <><span>{tt`Your progress`}</span><div className="big-t">{tt`Log a workout to start tracking`}</div></>}</button>
      <button className="t-log" onClick={() => app.log()}><Icon n="plan" /><div className="big-t">{tt`Log today’s workout`}</div></button></section></div>;
}
function Me({ app }) {
  const { d, x } = app, { gym, member: m } = d, $ = n => money(n, gym.currency), chat = t => waLink(gym.phone_code, gym.phone, tt`Hi, this is ${m.name}, member ${m.code}. ${t || ''}`);
  return <div className="m-me"><h1>{m.name}</h1><LangSetting /><dl className="dl">{[[tt`Plan`, m.plan_name], [tt`Valid until`, m.end_date && niceDate(m.end_date, true)], [tt`Member number`, m.code], [tt`Member since`, niceDate(m.joined_on, true)], [tt`Trainer`, d.trainer], [tt`Personal training until`, d.pt && niceDate(d.pt.pt_end, true)], [tt`Connections`, x?.friends]].filter(r => r[1] != null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {x?.feed_on && x.adult && <section><h2>{tt`Feed`}</h2>{x.social_on ? <><label className="switch"><input type="checkbox" checked={x.share_bests} onChange={e => app.do('me.social', { on: true, share_bests: e.target.checked }, e.target.checked ? tt`Your connections will see new bests` : tt`New bests stay with you`)} /><span><b>{tt`Tell my connections when I hit a best`}</b><br />{tt`You can still choose each time`}</span></label><p className="soft">{tt`${shortName(m.name)} is how others see your name. They never see your phone or fees.`}</p><button className="btn red" onClick={() => app.do('me.social', { on: false }, tt`You have left the feed. Your posts are hidden.`)}>{tt`Leave the feed`}</button></> : <button className="btn" onClick={() => app.go('feed')}>{tt`Join the feed`}</button>}</section>}
    <section><h2>{tt`Receipts`}</h2>{d.payments.length ? <ul className="list">{d.payments.map(p => <li key={p.receipt_no} className="item" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}><div><b>{niceDate(p.paid_on, true)}</b><p>{tt`${p.method === 'Razorpay' ? tt`Paid online` : tr(p.method)}, receipt ${p.receipt_no}`}</p></div><b className="num">{$(p.amount)}</b></li>)}</ul> : <p className="soft">{tt`No payments yet.`}</p>}</section>
    <section><h2>{gym.name}</h2><p>{[gym.address, gym.city].filter(Boolean).join(', ')}</p>{gym.phone && <div className="row" style={{ marginTop: 12 }}><a className="btn" target="_blank" rel="noreferrer" href={chat()}><Icon n="chat" />{tt`Message the gym`}</a>{['expiring', 'expired'].includes(statusOf(m, d.today)) && <a className="btn" target="_blank" rel="noreferrer" href={chat('I would like to renew my membership.')}>{tt`Ask to renew`}</a>}</div>}</section></div>;
}
