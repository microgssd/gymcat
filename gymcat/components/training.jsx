'use client';
import { useState } from 'react';
import { DEMO } from '../lib/client.js';
import { METHODS, addDays, diffDays, monthName, niceDate, periodEnd, ptMessage, ptState, statusOf, waLink } from '../lib/core.js';
import { Bubble, Collect, Member, boss, useMoney } from './gym.jsx';
import { Confirm, Disc, Empty, Field, Form, Icon, Search, useApp } from './ui.jsx';
import { tt, withLang } from '../lib/i18n.js';
import { useMessageLang } from './lang.jsx';

const coachName = (d, id) => d.staff.find(s => s.id === id)?.name;
export const ptText = (m, t) => { const s = ptState(m, t), n = diffDays(m.pt_end, t); return { paused: tt`Paused with the membership`, upcoming: tt`Starts ${niceDate(m.pt_from)}`, on: tt`Until ${niceDate(m.pt_end, n > 300)}`, ending: n ? tt`Ends in ${n} day${n > 1 ? 's' : ''}` : tt`Ends today`, ended: tt`Ended ${niceDate(m.pt_end)}` }[s]; };
export const ptPlans = d => d.plans.filter(p => p.kind === 'pt' && p.active);
const trainers = d => [['', tt`Decide later`], ...[...d.staff].sort((a, b) => /train|coach/i.test(b.job) - /train|coach/i.test(a.job)).map(s => [s.id, s.name])];
const firstTrainer = d => trainers(d).slice(1).find(([id]) => /train|coach/i.test(d.staff.find(s => s.id === id).job))?.[0] || '';
const withCoach = (d, m) => { const n = coachName(d, m.pt_trainer_id); return n ? tt`With ${n}` : tt`No trainer chosen`; };

export function AddTraining({ m }) {
  const { d, do: run, go } = useApp(), $ = useMoney(), t = d.today, plans = ptPlans(d), again = plans.find(p => p.id === m.pt_plan_id), [id, setId] = useState((again || plans[0])?.id), p = plans.find(x => x.id === id), start = m.pt_end >= t ? addDays(m.pt_end, 1) : t, [from, setFrom] = useState(start), [price, setPrice] = useState(p?.price), [paid, setPaid] = useState(null), total = Number(price || 0), pay = paid ?? total;
  if (!plans.length) return <><p>{tt`Set your personal training price first, such as ₹5,000 for 1 month.`}</p><button className="btn go wide" onClick={() => go('plans')}>{tt`Set a price`}</button></>;
  return <Form submit={m.pt_end ? tt`Renew personal training` : tt`Add personal training`} fields={[]} onSubmit={v => run('pt.add', { ...v, id: m.id }, tt`Personal training added for ${m.name}`)}>
    <Field name="plan_id" label={tt`Personal training`} options={plans.map(x => [x.id, `${x.name}, ${$(x.price)}`])} value={id} onChange={e => { setId(e.target.value); setPrice(plans.find(x => x.id === e.target.value).price); setPaid(null); }} />
    <Field name="trainer_id" label={tt`Trainer`} options={trainers(d)} value={d.staff.some(s => s.id === m.pt_trainer_id) ? m.pt_trainer_id : firstTrainer(d)} />
    <Field name="start_date" label={tt`Starts on`} type="date" half required value={start} onChange={e => setFrom(e.target.value)} hint={from && tt`Until ${niceDate(periodEnd(from, p.duration, p.unit), true)}`} />
    <label className="field half"><span>{tt`Price`}</span><input name="price" type="number" min="0" step="any" value={price ?? ''} onChange={e => setPrice(e.target.value)} required /><small>{tt`Lower it to give a discount`}</small></label>
    <label className="field"><span>{tt`Paid now`}</span><input name="paid" type="number" min="0" step="any" value={pay} onChange={e => setPaid(e.target.value)} /><small>{tt`Enter 0 to collect it later`}</small></label>
    <Field name="method" label={tt`Paid by`} type="pick" options={METHODS} /><p className="total"><span>{tt`Total ${$(total)}`}</span><b className={'num ' + (total - pay > 0 ? 'bad' : 'good')}>{total - pay > 0 ? tt`${$(total - pay)} due` : tt`Fully paid`}</b></p></Form>;
}
// Inside the registration form: membership and personal training in one go.
export function TrainingToo({ onPrice }) {
  const { d } = useApp(), $ = useMoney(), plans = ptPlans(d), [on, setOn] = useState(false), [id, setId] = useState(plans[0]?.id), [price, setPrice] = useState(plans[0]?.price);
  if (!plans.length) return null;
  const set = n => { setPrice(n); onPrice(Number(n || 0)); };
  return <><label className="switch pt-switch"><input type="checkbox" checked={on} onChange={e => { setOn(e.target.checked); onPrice(e.target.checked ? Number(price || 0) : 0); }} /><span><b>{tt`Add personal training`}</b></span></label>
    {on && <><Field name="pt_plan_id" label={tt`Personal training`} options={plans.map(x => [x.id, `${x.name}, ${$(x.price)}`])} value={id} onChange={e => { setId(e.target.value); set(plans.find(x => x.id === e.target.value).price); }} /><Field name="pt_trainer_id" label={tt`Trainer`} half options={trainers(d)} value={firstTrainer(d)} /><label className="field half"><span>{tt`Training price`}</span><input name="pt_price" type="number" min="0" step="any" value={price ?? ''} onChange={e => set(e.target.value)} required /></label></>}</>;
}
function Remind({ m }) {
  const { d } = useApp(), g = d.gym, langOf = useMessageLang([m]), text = withLang(langOf(m), () => ptMessage(g, m, d.today, coachName(d, m.pt_trainer_id)));
  return <><p className="soft">{tt`${m.name.split(' ')[0]} will get this message:`}</p><Bubble text={text} />{DEMO ? <p className="total">{tt`In your real dashboard, a button here opens WhatsApp with this message.`}</p> : <a className="btn go huge" target="_blank" rel="noreferrer" href={waLink(g.phone_code, m.phone, text)}><Icon n="chat" />{tt`Send on WhatsApp`}</a>}</>;
}
function Manage({ id }) {
  const { d, open, tap, do: run } = useApp(), $ = useMoney(), m = d.members.find(x => x.id === id);
  if (!m?.pt_id) return <p className="soft">{tt`This member has no personal training.`}</p>;
  return <><dl className="dl">{[[tt`Bought`, m.pt_name], [tt`Runs`, `${niceDate(m.pt_start)} to ${niceDate(m.pt_end, true)}`], [tt`Sessions included`, m.pt_sessions], [tt`Still to pay`, m.pt_due > 0 && $(m.pt_due)]].filter(x => x[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <Form submit={tt`Change trainer`} fields={[['trainer_id', tt`Trainer`, { options: trainers(d), value: m.pt_trainer_id }]]} onSubmit={v => run('pt.trainer', { ...v, id: m.pt_id }, tt`Trainer changed`)} />
    <button className="btn red wide" onClick={() => open(tt`Remove personal training?`, <Confirm text={tt`Use this if it was added to ${m.name} by mistake. The amount will no longer be due.`} yes={tt`Remove it`} onYes={() => tap('pt.remove', { id: m.pt_id }, tt`Personal training removed`)} />)}>{tt`Remove personal training`}</button></>;
}
export function TrainingPart({ m }) {
  const { d, open } = useApp(), $ = useMoney(), s = ptState(m, d.today), live = !['none', 'ended'].includes(s);
  if (s === 'none' && !ptPlans(d).length) return null;
  const add = l => <button className={'btn' + (live && s !== 'ending' ? '' : ' go')} onClick={() => open(tt`${m.pt_end ? tt`Renew` : tt`Add`} personal training`, <AddTraining m={m} />)}>{l}</button>;
  return <section className="pt-card"><h3>{tt`Personal training`}</h3>{s === 'none' ? <><p>{tt`Not added. It is charged on top of the membership.`}</p>{!m.frozen_on && add(tt`Add personal training`)}</> : <><b className="pt-big">{withCoach(d, m)}</b><p className={{ ended: 'bad', ending: 'warn' }[s]}>{ptText(m, d.today)}</p>{m.pt_due > 0 && <p className="bad">{tt`${$(m.pt_due)} due`}</p>}<div className="row">{!m.frozen_on && add(tt`Renew`)}{boss(d) && live && <button className="btn" onClick={() => open(tt`${m.name}’s training`, <Manage id={m.id} />)}>{tt`Change`}</button>}</div></>}</section>;
}
function PickMember() {
  const { d, open } = useApp(), [q, setQ] = useState(''), s = q.trim().toLowerCase(), free = d.members.filter(m => !m.frozen_on && ['none', 'ended'].includes(ptState(m, d.today)) && statusOf(m, d.today) !== 'expired'), show = free.filter(m => !s || m.name.toLowerCase().includes(s) || String(m.code) === s || (/^\d{3,}$/.test(s) && m.phone.includes(s)));
  if (!ptPlans(d).length) return <AddTraining m={{}} />;
  return <><Search label={tt`Name, number or phone`} value={q} onChange={setQ} /><ul className="list">{show.slice(0, 30).map(m => <li key={m.id}><button className="item" style={{ gridTemplateColumns: 'auto minmax(0,1fr)' }} onClick={() => open(tt`Personal training for ${m.name}`, <AddTraining m={m} />)}><Disc m={m} today={d.today} /><div><b>{m.name}</b><p>{m.plan_name}, {m.code}</p></div></button></li>)}</ul>{!show.length && <p className="soft">{tt`No member without personal training matches.`}</p>}</>;
}

export default function Training() {
  const { d, go, open } = useApp(), $ = useMoney(), t = d.today, month = t.slice(0, 7), own = boss(d);
  const all = d.members.map(m => ({ ...m, p: ptState(m, t) })), live = all.filter(m => !['none', 'ended'].includes(m.p)), gone = all.filter(m => m.p === 'ended' && diffDays(t, m.pt_end) <= 30), list = [...live, ...gone].sort((a, b) => a.pt_end < b.pt_end ? -1 : 1);
  const pays = d.payments.filter(p => p.pt && !p.voided_at && p.paid_on.slice(0, 7) === month), sum = a => a.reduce((s, p) => s + p.amount, 0), due = sum(all.filter(m => m.pt_due > 0).map(m => ({ amount: m.pt_due })));
  const ids = [...new Set([...live.map(m => m.pt_trainer_id), ...pays.map(p => p.pt_trainer_id)].map(x => coachName(d, x) ? x : null))], rows = ids.map(id => { const mine = x => (coachName(d, x.pt_trainer_id) ? x.pt_trainer_id : null) === id; return { id, name: coachName(d, id) || tt`No trainer chosen`, n: live.filter(mine).length, got: sum(pays.filter(mine)) }; }).sort((a, b) => b.got - a.got || b.n - a.n), top = Math.max(1, ...rows.map(r => own ? r.got : r.n));
  return <div className="wrap"><div className="head"><h1>{tt`Personal training`}</h1><button className="btn go" onClick={() => open(tt`Who is it for?`, <PickMember />)}><Icon n="plus" />{tt`Add`}</button></div>
    <section className="pt-top">{own ? <><span>{tt`Collected in ${monthName(month)}`}</span><b className="num">{$(sum(pays))}</b></> : <><span>{tt`Training now`}</span><b className="num">{live.length}</b></>}<p>{own && tt`${live.length} member${live.length === 1 ? '' : 's'} training now`}{due > 0 && <>{own && <br />}{tt`${$(due)} still due`}</>}</p></section>
    {!list.length && !rows.length ? <Empty title={tt`No personal training yet`}>{ptPlans(d).length ? tt`Tap Add to put a member with a trainer.` : <>{tt`Set your price first, then add it to any member.`}<br /><button className="btn go" style={{ marginTop: 14 }} onClick={() => go('plans')}>{tt`Set a price`}</button></>}</Empty> : <div className="cols"><section><h2>{tt`Members`}</h2><ul className="list" style={{ marginTop: 10 }}>{list.map(m => <li key={m.id} className="item act"><Disc m={{ name: m.name, frozen_on: m.frozen_on, start_date: m.pt_start, end_date: m.pt_end, cover_start: m.pt_from }} today={t} /><button className="item" style={{ display: 'block', minHeight: 44, padding: 0 }} onClick={() => open(m.name, <Member id={m.id} />)}><b>{m.name}</b><p>{withCoach(d, m)}</p><p><span className={{ ended: 'bad', ending: 'warn' }[m.p]}>{ptText(m, t)}</span>{m.pt_due > 0 && <span className="bad">{tt`, ${$(m.pt_due)} due`}</span>}</p></button>
        <div className="acts">{['ending', 'ended'].includes(m.p) && <><button className="btn" onClick={() => open(tt`Message to ${m.name}`, <Remind m={m} />)}><Icon n="chat" />{tt`Remind`}</button>{!m.frozen_on && <button className="btn go" onClick={() => open(tt`Renew personal training`, <AddTraining m={m} />)}>{tt`Renew`}</button>}</>}{m.pt_due > 0 && <button className="btn go" onClick={() => open(tt`Collect from ${m.name}`, <Collect m={m} />)}>{tt`Collect`}</button>}</div></li>)}</ul></section>
      <section><h2>{tt`By trainer`}</h2><ul className="pt-by">{rows.map(r => <li key={r.id || 'none'}><div className="row between"><b>{r.name}</b>{own && <b className="num">{$(r.got)}</b>}</div><i style={{ width: Math.max(3, (own ? r.got : r.n) / top * 100) + '%' }} /><p className="soft">{tt`${r.n} member${r.n === 1 ? '' : 's'} training now`}</p></li>)}</ul></section></div>}</div>;
}
