'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { call, mediaUrl } from '../lib/client.js';
import { SHOTS, bannerVars, designOf, money, waLink } from '../lib/core.js';
import { Field, Form, Icon } from './ui.jsx';

export const Logo = ({ gym, size = 40 }) => { const src = mediaUrl(gym, 'logo'); return src ? <img className="logo" src={src} alt="" style={{ height: size, maxWidth: size * 3 }} /> : <span className="logo mono" aria-hidden="true" style={{ width: size, height: size, fontSize: size * .42 }}>{gym.name.split(' ').map(w => w[0]).slice(0, 2).join('')}</span>; };
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Poster lettering: every line is set as large as the banner allows, so words of any length fill it.
const linesOf = t => { const own = t.split('\n').map(x => x.trim()).filter(Boolean); if (own.length > 1) return own; const out = []; for (const w of t.trim().split(/\s+/)) { const last = out.at(-1); if (last && (last.length < 5 || w.length < 3 || (last + ' ' + w).length <= 10)) out[out.length - 1] += ' ' + w; else out.push(w); } return out; };
// On a phone the words stack taller: short words join the next one, the rest get a line each.
const stack = ls => ls.flatMap(l => { const out = []; let carry = ''; for (const w of l.split(/\s+/)) { if (w.length < 3) carry += w + ' '; else { out.push(carry + w); carry = ''; } } if (carry) out.length ? out[out.length - 1] += ' ' + carry.trim() : out.push(carry.trim()); return out; });
function Fit({ text }) {
  const ref = useRef(), [slim, setSlim] = useState(false), all = linesOf(text), tall = stack(all), lines = slim && tall.length <= 5 ? tall : all;
  useLayout(() => {
    const el = ref.current, fit = () => {
      const kids = [...el.children], W = el.clientWidth, H = el.parentElement.parentElement.clientHeight * .56; if (!W) return; setSlim(W < 640);
      kids.forEach(k => { k.style.fontSize = '100px'; }); let s = kids.map(k => W / k.firstChild.getBoundingClientRect().width * 100 * (el.getBoundingClientRect().width / W)); const low = Math.min(...s); s = s.map(x => Math.min(x, low * 2.1)); const k = Math.min(1, H / s.reduce((a, b) => a + b * .84, 0)); kids.forEach((e, i) => { e.style.fontSize = s[i] * k + 'px'; });
    };
    fit(); const o = new ResizeObserver(fit); o.observe(el); document.fonts?.ready.then(fit); document.fonts?.addEventListener?.('loadingdone', fit); return () => { o.disconnect(); document.fonts?.removeEventListener?.('loadingdone', fit); };
  });
  return <h1 className="fit" ref={ref} aria-label={lines.join(' ')}>{lines.map((l, i) => <span key={i} aria-hidden="true" style={{ fontSize: `${Math.min(40, 150 / l.length)}cqw` }}><i>{l}</i></span>)}</h1>;
}
const HeroWords = ({ g, d, children }) => { const h = g.site_headline || g.name; return <div className="h-words">{d.style === 'poster' ? <Fit text={h} /> : (d.style !== 'logo' || g.site_headline) && <h1>{h}</h1>}{d.line && <p className="h-line">{d.line}</p>}{children}</div>; };
function Hero({ g, d, chat, onJoin, preview, id }) {
  const cover = mediaUrl(g, 'cover'), wide = mediaUrl(g, 'banner'), tall = mediaUrl(g, 'banner_phone'), logo = mediaUrl(g, 'logo'), pos = { objectPosition: `${d.x}% ${d.y}%` };
  const style = d.style === 'own' && !wide && !tall ? 'poster' : ['photo', 'split'].includes(d.style) && !cover ? 'poster' : d.style, D = { ...d, style };
  const Act = <div className="h-act"><a className="s-btn main" href="#join" onClick={onJoin}>{d.button}</a>{chat && <a className="s-btn" target="_blank" rel="noreferrer" href={chat}><Icon n="chat" />WhatsApp</a>}</div>;
  if (style === 'own') return <section className="h own-pic" id={id}><picture>{preview ? <><img className="o-wide" src={wide || tall} alt={g.site_headline || g.name} />{<img className="o-tall" src={tall || wide} alt="" />}</> : <>{tall && <source media="(max-width: 700px)" srcSet={tall} />}<img src={wide || tall} alt={g.site_headline || g.name} /></>}</picture><div className="own-bar"><div><b>{g.name}</b>{d.line && <p>{d.line}</p>}</div>{Act}</div></section>;
  const Bar = <header>{style !== 'logo' && <><Logo gym={g} size={56} /><b>{g.name}</b></>}</header>;
  return <section className={`h ${style} ${d.align}${d.grip && style !== 'photo' ? ' grip' : ''}`} id={id} style={{ '--shade': d.shade / 100, '--ls': d.size }}>
    {style === 'photo' && <img className="h-photo" src={cover} alt="" style={pos} />}
    {style === 'split' ? <><img className="h-half" src={cover} alt="" style={pos} /><div className="h-side">{Bar}<HeroWords g={g} d={D}>{Act}</HeroWords></div></> : <>{Bar}{style === 'logo' && <div className="h-logo">{logo ? <img src={logo} alt={g.name} /> : <Fit text={g.name} />}</div>}<HeroWords g={g} d={D}>{Act}</HeroWords></>}</section>;
}

const hoursOf = t => t.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(':'), a = l.slice(0, i); return i > 0 && !/\d$/.test(a) ? [a, l.slice(i + 1).trim()] : [l, '']; });
// A gym's website. preview: drawn inside the designer, where links and forms do nothing.
export default function Site({ data, login, preview, onLogin }) {
  const { gym: g, plans } = data, d = designOf(g), [sent, setSent] = useState(false), [want, setWant] = useState(null), [past, setPast] = useState(false), cur = n => money(n, g.currency), root = useRef();
  const chat = g.phone && waLink(g.phone_code, g.phone, `Hi ${g.name}, I would like to know more about joining.`), place = [g.address, g.city].filter(Boolean).join(', '), map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([g.name, place].filter(Boolean).join(', '))}`, shots = SHOTS.map(k => mediaUrl(g, k)).filter(Boolean);
  const T = preview ? 'div' : 'main', join = p => e => { e.preventDefault(); if (preview) return; if (p) setWant(p); root.current.querySelector('.s-join')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  useEffect(() => { if (preview) return; const h = root.current.querySelector('.h'), j = root.current.querySelector('.s-join'), seen = new Map(), o = new IntersectionObserver(es => { es.forEach(e => seen.set(e.target, e.isIntersecting)); setPast(!seen.get(h) && !seen.get(j)); }, { threshold: .05 }); o.observe(h); o.observe(j); return () => o.disconnect(); }, [preview]);
  const term = p => p.kind === 'pt' ? p.sessions > 1 ? `${p.sessions} sessions` : '' : p.unit === 'day' ? `${p.duration} day${p.duration > 1 ? 's' : ''}` : p.duration === 1 ? 'Every month' : `${cur(Math.round(p.price / p.duration))} a month`;
  const Board = ({ title, list }) => list.length > 0 && <div><h2>{title}</h2><ul>{list.map(p => <li key={p.id}><button onClick={join(p)} tabIndex={preview ? -1 : undefined}><span className="p-name">{p.name.replace(/^Personal training, /, '').replace(/^./, c => c.toUpperCase())}</span><b>{cur(p.price)}</b><span className="p-term">{term(p)}</span><span className="p-go">Choose</span></button></li>)}</ul></div>;
  // The website's lettering is loaded only where a website is shown.
  return <><link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Onest:wght@400..900&family=Archivo:wdth,wght@62..125,500..900&family=Newsreader:opsz,wght@6..72,400..700&display=swap" /><T ref={root} className={`site l-${d.letters}${preview ? ' is-preview' : ''}`} data-theme={d.theme} style={bannerVars(g)}>
    <Hero g={g} d={d} chat={chat} onJoin={join()} preview={preview} />
    {g.site_about && <section className="s-about"><p>{g.site_about}</p></section>}
    {shots.length > 0 && <section className={'s-shots n' + shots.length} aria-label="Photos of the gym">{shots.map(s => <img key={s} src={s} alt="" loading="lazy" />)}</section>}
    {plans.length > 0 && <section className="s-board"><Board title="Memberships" list={plans.filter(p => p.kind !== 'pt')} /><Board title="Personal training" list={plans.filter(p => p.kind === 'pt')} /></section>}
    {(g.site_hours || place || g.phone) && <section className="s-visit">{g.site_hours && <div><h2>Open</h2><dl>{hoursOf(g.site_hours).map(([a, b]) => <div key={a}><dt>{a}</dt>{b && <dd>{b}</dd>}</div>)}</dl></div>}<div><h2>Find us</h2>{place && <p>{place}</p>}<div className="v-links">{place && <a target="_blank" rel="noreferrer" href={map}>Get directions</a>}{g.phone && <a href={`tel:+${g.phone_code}${g.phone}`}>Call {g.phone}</a>}{g.site_instagram && <a target="_blank" rel="noreferrer" href={`https://www.instagram.com/${g.site_instagram}`}>Instagram</a>}</div></div></section>}
    <section className="s-join">{sent ? <h2>Got it. We will call you soon.</h2> : <><div><h2>Come and try us</h2><p>Leave your number and we will call you.</p></div>{preview ? <div className="fake"><i /><i /><span className="s-btn main">Ask for a call</span></div> : <Form submit="Ask for a call" fields={[['name', 'Your name', { required: true, autoComplete: 'name' }], ['phone', 'Your phone', { type: 'tel', required: true, autoComplete: 'tel' }], ['note', 'Anything you want to ask?', {}]]} onSubmit={async v => { await call('site.enquire', { ...v, note: [want && `Wants ${want.name}.`, v.note].filter(Boolean).join(' ').slice(0, 300), slug: g.slug }); setSent(true); }}>{want && <p className="want"><span>You chose <b>{want.name}</b>, {cur(want.price)}</span><button type="button" onClick={() => setWant(null)}>Remove</button></p>}<label className="trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label></Form>}</>}</section>
    <footer><Logo gym={g} size={44} /><span>{g.name}</span>{login && <a href={login} onClick={onLogin}>Staff sign in</a>}</footer>
    {!preview && <div className={'s-stick' + (past && !sent ? ' on' : '')} inert={!past || sent}><a className="s-btn main" href="#join" onClick={join()}>{d.button}</a>{chat && <a className="s-btn" target="_blank" rel="noreferrer" href={chat} aria-label="WhatsApp"><Icon n="chat" /></a>}</div>}</T></>;
}
// Draws the website at its real phone or computer size, then scales it to fit.
export function Preview({ data, wide, height }) {
  const box = useRef(), [w, setW] = useState(0), full = wide ? 1280 : 390, tall = wide ? 760 : 780, k = w ? Math.min(w / full, height ? height / tall : 9) : 0;
  useLayout(() => { const o = new ResizeObserver(() => setW(box.current.clientWidth)); o.observe(box.current); return () => o.disconnect(); }, []);
  return <div className="pv" ref={box}><div className="pv-in" style={{ width: full * k, height: tall * k }}><div style={{ width: full, height: tall, transform: `scale(${k || 1})`, '--sh': tall + 'px' }}><Site preview data={data} /></div></div></div>;
}
