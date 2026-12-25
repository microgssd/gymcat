'use client';
import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { call, DEMO } from '../lib/client.js';
import { brandVars, longDate, money, upiLink } from '../lib/core.js';
import { Lang, LangButtons, useLang } from './lang.jsx';
import { Logo } from './site.jsx';
import { Icon } from './ui.jsx';
import { terr, tt } from '../lib/i18n.js';

export function Qr({ text, label }) {
  const { size, d } = useMemo(() => { const m = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules; let d = ''; for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) d += `M${x} ${y}h1v1h-1z`; return { size: m.size, d }; }, [text]);
  return <svg className="qr" role="img" aria-label={label} viewBox={`-3 -3 ${size + 6} ${size + 6}`} shapeRendering="crispEdges"><path fill="#fff" d={`M-3-3h${size + 6}v${size + 6}h-${size + 6}z`} /><path fill="#000" d={d} /></svg>;
}
// A picture of the QR with the amount, for phones that can share pictures to WhatsApp.
export async function shareQr({ gym, amount, link, text }) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), q = await QRCode.toCanvas(link, { width: 760, margin: 2 }); c.width = 900; c.height = 1180;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 1180); x.fillStyle = '#1d1a22'; x.textAlign = 'center'; x.font = '600 44px sans-serif'; x.fillText(gym.name, 450, 90, 820); x.font = '800 108px sans-serif'; x.fillText(money(amount, gym.currency), 450, 220); x.drawImage(q, 70, 260); x.font = '500 38px sans-serif'; x.fillText(tt`Scan with any UPI app to pay`, 450, 1100);
  const file = new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'pay.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], text });
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = 'pay.png'; a.click();
}
const script = () => window.Razorpay ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => no(new Error(tt`Could not open the payment window.`)); document.body.append(s); });

// Nobody is stopped with a question on the way to paying: the three languages sit at the top instead.
export default function PayPage({ token, back, lang }) { return <Lang initial={lang} token={token} ask={false}><Pay token={token} back={back} /></Lang>; }
function Pay({ token, back }) {
  const { lang, pick } = useLang();
  const [d, setD] = useState(), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [paid, setPaid] = useState(null), [ref, setRef] = useState('');
  const load = () => call('portal.load', { token }).then(setD, e => setErr(terr(e.message)));
  useEffect(() => { load(); if (DEMO) return; const back = () => { if (!document.hidden) call('pay.check', { token }).then(load, () => {}); }; document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back); }, [token]);
  if (!d) return <div className="wrap" style={{ paddingTop: 40 }}><p className={err ? 'err' : 'soft'}>{err ? terr(err) : tt`Loading`}</p></div>;
  const { gym, member: m, pay: { owed: o, claimed, online } } = d, $ = n => money(n, gym.currency), done = async () => { setPaid(o); setBusy(false); await load(); };
  const online_ = async () => {
    setErr(''); setBusy(true);
    try {
      if (DEMO) { await new Promise(r => setTimeout(r, 900)); await call('pay.demo', { token }); return done(); }
      const [x] = await Promise.all([call('pay.order', { token }), script()]);
      new window.Razorpay({ key: x.key, order_id: x.order_id, amount: x.amount, currency: x.currency, name: x.gym, prefill: { name: x.name, contact: x.phone, email: x.email || undefined }, modal: { ondismiss: () => setBusy(false) }, handler: r => call('pay.verify', { ...r, token }).then(done, e => { setErr(terr(e.message)); setBusy(false); }) }).open();
    } catch (e) { setErr(terr(e.message)); setBusy(false); }
  };
  const Back = back && <button className="btn wide" onClick={back}>{tt`Back to the gym’s dashboard`}</button>;
  if (paid) return <main style={brandVars(gym.brand_color)} className="pay ok"><div className="tick"><Icon n="check" /></div><h1>{tt`${$(paid.amount)} paid`}</h1><p>{tt`Thank you, ${m.name.split(' ')[0]}. ${gym.name} has your payment${m.end_date >= d.today ? tt`, and your membership runs until ${longDate(m.end_date)}` : ''}.`}</p>{Back}</main>;
  if (!o) return <main style={brandVars(gym.brand_color)} className="pay ok"><div className="tick"><Icon n="check" /></div><h1>{tt`All paid`}</h1><p>{tt`You have nothing to pay at ${gym.name}.`}</p>{Back}</main>;
  const link = gym.upi_id && upiLink(gym, o.amount, `${m.name} ${m.code}`), claim = async () => { setBusy(true); try { await call('pay.claim', { token, reference: ref }); await load(); } catch (e) { setErr(terr(e.message)); } setBusy(false); };
  return <main style={brandVars(gym.brand_color)} className="pay"><LangButtons value={lang} onChange={pick} /><p className="gymname"><Logo gym={gym} size={52} />{gym.name}</p><p>{m.name}, {o.kind === 'due' ? tt`fees for ${o.plan}` : tt`next ${o.plan} membership`}</p><h1 className="mega num">{$(o.amount)}</h1>
    {claimed ? <div className="note"><b>{tt`Waiting for ${gym.name}`}</b><p>{tt`You told them you have paid. They will confirm it soon.`}</p></div> : <>
      {online && <><button className="btn go huge" disabled={busy} onClick={online_}>{busy ? tt`Opening` : tt`Pay ${$(o.amount)}`}</button><p className="soft">{tt`Google Pay, PhonePe, any UPI app or card.`}</p></>}
      {link && <section className="upi"><h2>{online ? tt`Or pay by UPI yourself` : tt`Pay by UPI`}</h2><div className="row"><a className={'btn' + (online ? '' : ' go')} href={link}>{tt`Open my UPI app`}</a><a className="btn" href={upiLink(gym, o.amount, `${m.name} ${m.code}`, /iPhone|iPad/.test(typeof navigator === 'undefined' ? '' : navigator.userAgent) ? 'gpay://upi/pay' : 'tez://upi/pay')}>{tt`Google Pay`}</a></div><Qr text={link} label={tt`UPI QR code to pay ${$(o.amount)} to ${gym.name}`} /><p>{tt`UPI ID ${<b>{gym.upi_id}</b>}`}</p>
        <label className="field"><span>{tt`UPI payment number, if you have it`}</span><input value={ref} onChange={e => setRef(e.target.value)} inputMode="numeric" maxLength={40} /></label><button className="btn wide" disabled={busy} onClick={claim}>{tt`I have paid by UPI`}</button></section>}
      {!online && !link && <p>{tt`Please pay at the front desk.`}</p>}</>}
    {err && <p className="err" role="alert">{terr(err)}</p>}{Back}</main>;
}
