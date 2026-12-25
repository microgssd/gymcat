'use client';
import { useState } from 'react';
import { call, DEMO, mediaUrl } from '../lib/client.js';
import { brandVars, slugify } from '../lib/core.js';
import { shrink } from '../lib/image.js';
import { Logo, Preview } from './site.jsx';
import { useApp } from './ui.jsx';
import { terr, tr, tt } from '../lib/i18n.js';

const COLORS = [['#c93a20', 'Red clay'], ['#e11d5c', 'Pink'], ['#6d28d9', 'Violet'], ['#1746d1', 'Blue'], ['#0a7f86', 'Teal'], ['#12803f', 'Green'], ['#f5b700', 'Gold'], ['#1d1a22', 'Black']];
function Picture({ kind, label, hint }) {
  const { d, tap, say } = useApp(), [busy, setBusy] = useState(false), src = mediaUrl(d.gym, kind);
  const pick = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setBusy(true); try { await tap('site.media', { kind, data: await shrink(f, kind === 'logo' ? 900 : 1600, kind === 'logo' ? 'image/png' : 'image/jpeg') }, kind === 'logo' ? tt`Your logo is in place` : tt`Your photo is in place`, true); } catch (x) { say(x.message, true); } setBusy(false); };
  return <div className={'pic-field ' + kind}><span className="lbl">{label}</span>{src ? <img src={src} alt={kind === 'logo' ? tt`Your logo` : tt`Your photo`} /> : <div className="none">{kind === 'logo' ? <Logo gym={d.gym} size={72} /> : tt`No photo yet`}</div>}<div className="row"><label className="btn"><input type="file" accept="image/*" id={'file-' + kind} onChange={pick} disabled={busy} />{busy ? tt`Adding` : src ? tt`Change` : kind === 'logo' ? tt`Add logo` : tt`Add photo`}</label>{src && <button type="button" className="link" onClick={() => tap('site.media', { kind, data: null }, tt`Removed`, true)}>{tt`Remove`}</button>}</div><small className="soft">{hint}</small></div>;
}
export default function BrandView() {
  const { d, tap, do: run, say } = useApp(), g = d.gym, [v, setV] = useState({ brand_color: g.brand_color || '', slug: g.slug, site_headline: g.site_headline || '', site_about: g.site_about || '', site_hours: g.site_hours || '', site_instagram: g.site_instagram || '', site_on: g.site_on, site_plans: g.site_plans }), [dom, setDom] = useState(g.custom_domain || ''), [err, setErr] = useState('');
  const set = (k, x) => setV(o => ({ ...o, [k]: x })), changed = Object.keys(v).some(k => (v[k] || '') !== (g[k] || '')), origin = typeof location === 'undefined' ? '' : location.origin, url = g.site_url || `${origin}/g/${g.slug}`, inp = (k, p) => ({ id: 'b-' + k, value: v[k], onChange: e => set(k, e.target.value), ...p });
  const save = async e => { e.preventDefault(); setErr(''); try { await run('site.save', v, tt`Saved. Your page is up to date.`); set('slug', slugify(v.slug)); } catch (x) { setErr(terr(x.message)); } };
  const plans = v.site_plans ? d.plans.filter(p => p.active) : [];
  return <div className="wrap"><div className="head"><h1>{tt`Your brand`}</h1><div className="row">{g.site_on && !DEMO && <a className="btn" target="_blank" rel="noreferrer" href={url}>{tt`Open my website`}</a>}{g.site_on && <button className="btn" onClick={() => navigator.clipboard.writeText(url).then(() => say(tt`Link copied`), () => say(url))}>{tt`Copy link`}</button>}</div></div>
    <p className="soft" style={{ maxWidth: '60ch', marginBottom: 22 }}>{tt`Your logo, name and colour appear on your website, sign-in page, dashboard, member pages and pay pages.`}</p>
    <div className="brand-grid"><form className="brand-form" onSubmit={save}>
      <div className="pics"><Picture kind="logo" label={tt`Logo`} hint={tt`PNG with no background looks best`} /></div>
      <fieldset className="swatches"><legend className="lbl">{tt`Your colour`}</legend><div className="row">{COLORS.map(([c, n]) => <button type="button" key={c} aria-label={tr(n)} aria-pressed={v.brand_color === c} style={{ background: c }} onClick={() => set('brand_color', c)} />)}<label className="any" style={{ background: v.brand_color && !COLORS.some(c => c[0] === v.brand_color) ? v.brand_color : undefined }}><input type="color" aria-label={tt`Any other colour`} value={v.brand_color || '#c93a20'} onChange={e => set('brand_color', e.target.value)} />{tt`Any`}</label></div></fieldset>
      <label className="switch"><input type="checkbox" id="b-on" checked={v.site_on} onChange={e => set('site_on', e.target.checked)} /><span><b>{tt`Show my website`}</b><br />{tt`Anyone with the link can see it`}</span></label>
      <label className="field"><span>{tt`Headline`}</span><textarea {...inp('site_headline', { maxLength: 80, rows: 2, placeholder: g.name })} /></label>
      <label className="field"><span>{tt`About your gym`}</span><textarea {...inp('site_about', { maxLength: 800, rows: 4 })} /></label>
      <label className="field"><span>{tt`Opening hours`}</span><textarea {...inp('site_hours', { maxLength: 300, rows: 2, placeholder: tt`Monday to Saturday: 6 am to 10 pm` })} /></label>
      <label className="field"><span>{tt`Instagram name`}</span><input {...inp('site_instagram', { placeholder: 'steelyardfitness', maxLength: 80 })} /></label>
      <label className="switch"><input type="checkbox" id="b-plans" checked={v.site_plans} onChange={e => set('site_plans', e.target.checked)} /><span><b>{tt`Show my plans and prices`}</b></span></label>
      <label className="field"><span>{tt`Web address`}</span><input {...inp('slug', { maxLength: 40, autoCapitalize: 'none' })} /><small>{tt`${(g.site_url && !g.domain_live ? g.site_url.replace(g.slug, slugify(v.slug) || 'name') : `${origin}/g/${slugify(v.slug) || 'name'}`).replace(/^https?:\/\//, '')}. Links you already shared stop working if you change this.`}</small></label>
      {err && <p className="err" role="alert">{terr(err)}</p>}<button className="btn go huge" disabled={!changed}>{changed ? tt`Save my page` : tt`All saved`}</button></form>
      <div className="own-pv">{g.custom_site ? <p className="soft">{tt`Your website is designed for you. To change it, ask your account manager. Your logo and colour are also used on your sign-in page, dashboard, member pages and pay pages.`}</p> : <><Preview data={{ gym: { ...g, ...v }, plans }} /><p className="soft">{tt`The banner is designed for you. To change it, ask your account manager.`}</p></>}</div></div>
    <section className="own"><h2>{tt`Use your own domain`}</h2><p>{tt`Have your own web address, such as steelyardfitness.in? Members will then see only that in every link.`}</p><form className="row" onSubmit={e => { e.preventDefault(); tap('site.domain', { domain: dom }, dom ? tt`Request sent. We will help you connect it.` : tt`Your links use your address above`); }}><input id="b-domain" aria-label={tt`Your domain`} placeholder={tt`yourgym.in`} autoCapitalize="none" value={dom} onChange={e => setDom(e.target.value)} /><button className="btn">{dom || !g.custom_domain ? tt`Use this domain` : tt`Remove domain`}</button></form>{g.custom_domain && <p className={g.domain_live ? 'good' : 'warn'}>{g.domain_live ? tt`${g.custom_domain} is connected.` : tt`${g.custom_domain} is waiting to be connected. Until then your links use your address above.`}</p>}</section></div>;
}
