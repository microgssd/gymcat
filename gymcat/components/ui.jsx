'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { BRAND, METHODS, STATUS, statusOf, diffDays, money } from '../lib/core.js';
import { terr, tr, tt } from '../lib/i18n.js';

const D = {
  home: 'M3 11l9-7 9 7M5 10v10h14V10', in: 'M9 12l3 3 7-8M20 12a8 8 0 1 1-4-6.9', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500',
  fees: 'M7 5h10M7 9h10M13 20L7 13h2.500c5 0 5-8 0-8', lead: 'M4 5h16v11H9l-5 4z', out: 'M5 3h14v18l-3.500-2-3.500 2-3.500-2L5 21zM9 8h6M9 12h6', staff: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 21c0-4 3-6 7-6s7 2 7 6M12 15v3', plan: 'M3 12h2M19 12h2M5 8v8M8 5v14M16 5v14M19 8v8M8 12h8',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', find: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', chat: 'M4 20l1.300-4A8 8 0 1 1 8.500 19z', exit: 'M14 4H5v16h9M10 12h11M18 8.500l3.500 3.500-3.500 3.500', gym: 'M3 21V8l9-5 9 5v13M8 21v-7h8v7', heart: 'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20z', fire: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', cup: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 21h8', cam: 'M4 8h4l1.500-3h5L16 8h4v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', up: 'M4 17l6-6 4 4 6-8M15 7h5v5', star: 'M12 4l2.500 5 5.500.800-4 3.900 1 5.500-5-2.700-5 2.700 1-5.500-4-3.900 5.500-.800z', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', check: 'M5 12.5l4.500 4.500L19 7', look: 'M12 3a9 9 0 1 0 0 18c1.700 0 2-1.200 1.300-2.300-.9-1.500.2-2.700 1.700-2.700h2a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.500 12h.01M10 7.500h.01M15 7.500h.01', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-6', say: 'M4 10v4h3l8 5V5L7 10zM18.500 9a4 4 0 0 1 0 6',
};
export const Icon = ({ n }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={D[n]} /></svg>;
export const Brand = () => <div className="brand"><i aria-hidden="true">{[10, 20, 26].map(h => <b key={h} style={{ height: h }} />)}</i>{BRAND}</div>;

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function Sheet({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === ref.current) onClose(); }}>
    <div className="sh"><h2>{title}</h2><button className="btn icon" onClick={onClose} aria-label={tt`Close`}><Icon n="x" /></button></div><div className="sb">{children}</div></dialog>;
}

// fields: [name, label, {type, half, value, options, hint, required, ...inputProps}] or 'hr'
export function Form({ fields, submit, onSubmit, children }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const send = async e => { e.preventDefault(); setErr(''); setBusy(true); try { await onSubmit(Object.fromEntries(new FormData(e.currentTarget))); } catch (x) { setErr(terr(x.message)); } setBusy(false); };
  return <form className="form" onSubmit={send}>{fields.filter(Boolean).map((f, i) => f === 'hr' ? <hr key={i} /> : <Field key={f[0]} name={f[0]} label={f[1]} {...f[2]} />)}{children}
    {err && <p className="err" role="alert">{err}</p>}<button className="btn go wide" disabled={busy}>{busy ? tt`Saving` : submit}</button></form>;
}
export function Field({ name, label, half, options, hint, value, type, ...p }) {
  const c = half ? 'half' : '';
  if (type === 'pick') return <fieldset className={'pick ' + c}><legend>{tr(label)}</legend>{options.map((o, i) => { const [v, l0] = Array.isArray(o) ? o : [o, o], l = tr(l0); return <label key={v}><input type="radio" name={name} value={v} defaultChecked={value ? value === v : !i} onChange={p.onChange} /><span>{l}</span></label>; })}</fieldset>;
  const id = 'f-' + name;
  return <label className={'field ' + c} htmlFor={id}><span>{tr(label)}</span>{options ? <select id={id} name={name} defaultValue={value ?? ''} {...p}>{options.map(o => { const [v, l0] = Array.isArray(o) ? o : [o, o], l = tr(l0); return <option key={v} value={v}>{l}</option>; })}</select>
    : type === 'area' ? <textarea id={id} name={name} defaultValue={value ?? ''} {...p} /> : <input id={id} name={name} type={type || 'text'} defaultValue={value ?? ''} autoComplete="off" {...(type === 'number' && { inputMode: 'decimal', min: 0, step: 'any' })} {...p} />}{hint && <small>{hint}</small>}</label>;
}
export const methodField = ['method', 'Paid by', { type: 'pick', options: METHODS }];

export const plateColor = i => i == null || i < 0 ? 'var(--soft)' : `var(--p${i % 6})`;
export function Bar({ loaded, waiting, cur, plain }) {
  const on = loaded.filter(x => x.amount > 0).sort((a, b) => b.amount - a.amount), off = waiting.filter(x => x.amount > 0), short = n => n >= 1e5 ? +(n / 1e5).toFixed(1) + 'L' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'k' : String(Math.round(n));
  const desc = [...on.map(x => `${x.label} ${money(x.amount, cur)}`), ...off.map(x => tt`still to come, ${x.label} ${money(x.amount, cur)}`)].join(', ');
  return <figure><div className="bar" role="img" aria-label={plain ? tt`A loaded barbell` : desc}><div className="knurl" /><div className="collar" /><div className="plates">
    {on.map((x, i) => <div key={x.label} className="plate" title={`${x.label}: ${money(x.amount, cur)}`} style={{ flexGrow: x.amount, '--h': Math.max(62, 100 - i * 8) + '%', '--c': plateColor(x.color), '--t': x.color % 6 === 4 ? '#211d10' : '#fff' }}>{!plain && <span>{short(x.amount)}</span>}</div>)}
    {off.map(x => <div key={x.label} className="plate ghost" title={`${x.label}: ${money(x.amount, cur)}`} style={{ flexGrow: x.amount, '--h': '54%' }}>{!plain && <span>{short(x.amount)}</span>}</div>)}</div></div>
    {!plain && <ul className="keys">{on.map(x => <li key={x.label}><i className="key" style={{ '--c': plateColor(x.color) }} />{x.label} <b className="num">{money(x.amount, cur)}</b></li>)}{off.map(x => <li key={x.label}><i className="key ghost" />{x.label} <b className="num">{money(x.amount, cur)}</b></li>)}</ul>}</figure>;
}

const TONE = { active: 'good', expiring: 'warn', expired: 'bad', frozen: 'frozen', upcoming: 'upcoming' };
export const Tag = ({ s, children }) => <span className={'tag ' + (TONE[s] || s)}>{children || tr(STATUS[s])}</span>;
// The ring around the initials is the time left on the membership.
export function Disc({ m, today }) {
  const s = statusOf(m, today), all = m.end_date ? diffDays(m.end_date, m.start_date) + 1 : 1, v = s === 'expired' ? 100 : Math.max(4, Math.min(100, (diffDays(m.end_date, today) + 1) / all * 100));
  return <span className="disc" aria-hidden="true" style={{ '--v': v, '--r': `var(--${{ active: 'good', expiring: 'warn', expired: 'bad', frozen: 'act', upcoming: 'soft' }[s]})` }}>{m.name.split(' ').map(w => w[0]).slice(0, 2).join('')}</span>;
}
export const Empty = ({ title, children }) => <div className="empty"><b>{title}</b>{children}</div>;
export const Search = ({ value, onChange, label, ...p }) => <div className="search"><Icon n="find" /><input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} {...p} /></div>;
export const Chips = ({ items, value, onChange }) => <div className="filters">{items.map(([k, l]) => <button key={k} className="chip" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
export function Confirm({ text, yes, onYes }) { const [busy, set] = useState(false); return <><p>{text}</p><button className="btn wide red" disabled={busy} onClick={async () => { set(true); await onYes(); set(false); }}>{yes}</button></>; }
export const Months = ({ rows, cur, a, b }) => { const max = Math.max(1, ...rows.flatMap(r => [r.a, r.b || 0])); return <><p className="legend"><span>{a}</span>{b && <span className="out">{b}</span>}</p><ul className="mon" style={rows.some(r => r.k.length > 5) ? { '--k': '92px' } : undefined}>{rows.map(r => <li key={r.k}><span>{r.k}</span><div className="t"><i style={{ width: r.a / max * 100 + '%' }} />{b && <i className="out" style={{ width: r.b / max * 100 + '%' }} />}</div><span className="right num"><b>{money(r.a, cur)}</b>{b && <span className="soft">{money(r.b, cur)}</span>}</span></li>)}</ul></>; };
