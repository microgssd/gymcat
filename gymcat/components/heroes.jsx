'use client';
import { useState } from 'react';
import { LOOKS } from '../lib/core.js';
import { Roll } from './motion.jsx';
import { Icon, useApp } from './ui.jsx';
import { getLang, tr, tt } from '../lib/i18n.js';

// h: { label, total, expected, pct, due, dueLabel, renew, renewNote, tiles: [[value, label, view]], months: [{ k, a }], links: { total, due, renew } }
export function Hero({ look, h, title, action, save, canChange }) {
  const { open } = useApp(), V = { bento: Bento, wallet: Wallet, gauge: Gauge }[look] || Bento;
  return <section className={'top-hero look-' + look}><div className="hero-bar"><h1>{title}</h1><div className="row">{canChange && <button className="btn icon" aria-label={tt`Change look`} title={tt`Change look`} onClick={() => open(tt`Choose your look`, <Looks h={h} look={look} save={save} />)}><Icon n="look" /></button>}{action}</div></div><V h={h} /></section>;
}
const first = s => typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(getLang()).segment(s)][0]?.segment : s[0];
const Tile = ({ to, className, children }) => { const { go } = useApp(); return to ? <button className={className} onClick={e => go(to, e.currentTarget)}>{children}</button> : <div className={className}>{children}</div>; };

function Bento({ h }) {
  const max = Math.max(1, ...h.months.map(m => m.a)), [a, b, ...rest] = h.tiles;
  return <div className="bento"><Tile to={h.links.total} className="b-main"><i className="fill" style={{ transform: `scaleX(${Math.min(100, h.pct) / 100})` }} /><span>{h.label}</span><span><b className="mega num"><Roll>{h.total}</Roll></b>{tt`${h.pct}% of ${h.expected} expected`}</span></Tile>
    <Tile to={h.links.due} className="b-due"><span>{h.dueLabel}</span><b className="num"><Roll>{h.due}</Roll></b></Tile><Tile to={a[2]} className="b-a"><span>{a[1]}</span><b className="num"><Roll>{a[0]}</Roll></b></Tile>
    <Tile to={h.links.renew} className="b-renew"><span>{tt`Renewals coming`}</span><b className="num"><Roll>{h.renew}</Roll></b><small>{h.renewNote}</small></Tile>
    <div className="b-chart"><span>{tt`Last 6 months`}</span><div className="cols6" role="img" aria-label={h.months.map(m => `${m.k} ${Math.round(m.a)}`).join(', ')}>{h.months.map((m, i) => <span key={m.k} title={`${m.k}: ${Math.round(m.a).toLocaleString('en-IN')}`}><i className={i === 5 ? 'now' : ''} style={{ height: Math.max(3, m.a / max * 100) + '%' }} />{first(m.k)}</span>)}</div></div>
    {[b, ...rest].slice(0, 2).map((t, i) => <Tile key={t[1]} to={t[2]} className={'b-s' + i}><span>{t[1]}</span><b className="num"><Roll>{t[0]}</Roll></b></Tile>)}</div>;
}
const Strip = ({ tiles }) => <div className="facts">{tiles.map(([n, l, to]) => <Tile key={l} to={to}><b>{n}</b><span>{l}</span></Tile>)}</div>;
function Wallet({ h }) {
  return <><div className="wallet"><Tile to={h.links.total} className="w0"><span className="wl">{h.label}<small>{h.pct}%</small></span><b className="mega num">{h.total}</b><small>{tt`of ${h.expected} expected`}</small></Tile><Tile to={h.links.due} className="w1"><span className="wl">{tt`Dues`}<small>{h.dueLabel}</small></span><b className="num">{h.due}</b></Tile><Tile to={h.links.renew} className="w2"><span className="wl">{tt`Renewals`}<small>{h.renewNote}</small></span><b className="num">{h.renew}</b></Tile></div><Strip tiles={h.tiles} /></>;
}
function Gauge({ h }) {
  const L = Math.PI * 130, p = Math.min(100, h.pct) / 100, an = Math.PI * (1 - p);
  return <div className="soft-look"><div className="raise dial"><svg viewBox="0 0 330 182" role="img" aria-label={tt`${h.pct}% collected`}><defs><linearGradient id="dial"><stop offset="0" stopColor="var(--g0)" /><stop offset="1" stopColor="var(--g1)" /></linearGradient></defs><path d="M35 160A130 130 0 0 1 295 160" className="track" />{p > 0 && <path d="M35 160A130 130 0 0 1 295 160" stroke="url(#dial)" strokeDasharray={`${L * p} ${L * 2}`} />}<circle cx={165 + 130 * Math.cos(an)} cy={160 - 130 * Math.sin(an)} r="11" /></svg><div className="dial-t"><span>{h.label}</span><b className="mega num">{h.total}</b><span>{tt`${h.pct}% of ${h.expected}`}</span></div></div>
    <div className="soft-tiles">{[[h.due, h.dueLabel, h.links.due], [h.renew, tt`Renewals coming`, h.links.renew], ...h.tiles].map(([n, l, to]) => <Tile key={l} to={to} className="raise"><b className="num">{n}</b><span>{l}</span></Tile>)}</div></div>;
}
function Looks({ h: live, look, save }) {
  const h = { ...live, links: {}, tiles: live.tiles.map(t => t.slice(0, 2)) }; // previews are pictures, not buttons
  const [on, set] = useState(look), V = { bento: Bento, wallet: Wallet, gauge: Gauge }, about = { bento: tt`Every number in its own tile`, wallet: tt`Big stacked cards`, gauge: tt`A calm dial with soft tiles` };
  return <><div className="looks">{Object.entries(LOOKS).map(([k, l]) => { const X = V[k]; return <button key={k} aria-pressed={on === k} onClick={() => set(k)}><span className="mini" inert=""><span className={'top-hero look-' + k}><X h={h} /></span></span><b>{tr(l)}</b><span className="soft sm">{about[k]}</span></button>; })}</div><button className="btn go wide" onClick={() => save(on)}>{tt`Use this look`}</button></>;
}
