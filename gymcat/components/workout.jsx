'use client';
import { useEffect, useState } from 'react';
import { EXERCISES, KIND, addDays, amountText, longDate } from '../lib/core.js';
import { Icon } from './ui.jsx';
import { tr, tt, terr } from '../lib/i18n.js';

const DRAFT = 'workout-draft';
const Step = ({ label, value, set, step, min = 0 }) => <div className="step"><button type="button" aria-label={tt`Less ${label}`} onClick={() => set(Math.max(min, Math.round((Number(value || 0) - step) * 100) / 100))}>−</button><label><input type="number" inputMode="decimal" step="any" min={min} value={value} onChange={e => set(e.target.value)} aria-label={label} /><span>{label}</span></label><button type="button" aria-label={tt`More ${label}`} onClick={() => set(Math.round((Number(value || 0) + step) * 100) / 100)}>+</button></div>;
export function Logger({ app, done, begin, day: from }) {
  const { x, d, act } = app, last = name => x.workouts.map(w => w.sets.filter(s => s.exercise === name)).find(a => a.length);
  const [items, setItems] = useState(begin || []), [day, setDay] = useState(from || d.today), [pick, setPick] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  // Keeps a half-finished workout if the phone closes the page mid-session.
  useEffect(() => { if (begin || from) return; try { const s = JSON.parse(localStorage.getItem(DRAFT)); if (s?.day === d.today && Array.isArray(s.items)) setItems(s.items); } catch {} }, []);
  useEffect(() => { try { items.length ? localStorage.setItem(DRAFT, JSON.stringify({ day: d.today, items })) : localStorage.removeItem(DRAFT); } catch {} }, [items]);
  const add = (exercise, kind) => { const l = last(exercise), sets = l ? l.map(s => ({ amount: s.amount, reps: s.reps ?? '' })) : [{ amount: KIND[kind].start, reps: kind === 'weight' ? 8 : '' }]; setItems(a => [...a, { exercise, kind, sets }]); setPick(false); };
  const upd = (i, f) => setItems(a => a.map((it, k) => k === i ? { ...it, sets: f(it.sets) } : it));
  const save = async () => { setBusy(true); setErr(''); try { const r = await act('me.workout.save', { day, items }); try { localStorage.removeItem(DRAFT); } catch {} done(r); } catch (e) { setErr(terr(e.message)); setBusy(false); } };
  if (pick || !items.length) return <div className="picker">{items.length > 0 && <button className="link" onClick={() => setPick(false)}>{tt`Back to my workout`}</button>}<p>{tt`What did you do?`}</p>{Object.entries(EXERCISES).map(([g, list]) => <section key={g}><h3>{tr(g)}</h3><div>{list.filter(([n]) => !items.some(i => i.exercise === n)).map(([n, k]) => <button key={n} onClick={() => add(n, k)}>{tr(n)}</button>)}</div></section>)}</div>;
  return <div className="logger"><div className="row days">{[[d.today, tt`Today`], [addDays(d.today, -1), tt`Yesterday`], ...(from && from < addDays(d.today, -1) ? [[from, longDate(from)]] : [])].map(([k, l]) => <button key={k} className="chip" aria-pressed={day === k} onClick={() => setDay(k)}>{l}</button>)}</div>
    {items.map((it, i) => { const p = x.progress.find(q => q.exercise === it.exercise), top = Math.max(...it.sets.map(s => Number(s.amount) || 0)), beat = p && top > p.best; return <section key={it.exercise} className={'ex' + (beat ? ' beat' : '')}><div className="row between"><h3>{tr(it.exercise)}</h3><button className="link" onClick={() => setItems(a => a.filter((_, k) => k !== i))}>{tt`Remove`}</button></div><p>{beat ? tt`This beats your best!` : p ? tt`Your best is ${amountText(it.kind, p.best)}` : tt`First time. This is your starting point.`}</p>
      {it.sets.map((s, k) => <div key={k} className={'set' + (it.kind === 'weight' ? ' two' : '')}><b>{k + 1}</b><Step label={tr(KIND[it.kind].unit)} value={s.amount} step={KIND[it.kind].step} set={v => upd(i, a => a.map((q, z) => z === k ? { ...q, amount: v } : q))} />{it.kind === 'weight' && <Step label={tt`reps`} value={s.reps} step={1} min={1} set={v => upd(i, a => a.map((q, z) => z === k ? { ...q, reps: v } : q))} />}{it.sets.length > 1 && <button className="x" aria-label={tt`Remove set ${k + 1}`} onClick={() => upd(i, a => a.filter((_, z) => z !== k))}><Icon n="x" /></button>}</div>)}
      <button className="btn wide" onClick={() => upd(i, a => [...a, { ...a.at(-1) }])}><Icon n="plus" />{tt`Add set`}</button></section>; })}
    <button className="btn wide" onClick={() => setPick(true)}><Icon n="plus" />{tt`Add exercise`}</button>{err && <p className="err" role="alert">{err}</p>}<div className="save"><button className="btn go huge" disabled={busy} onClick={save}>{busy ? tt`Saving` : tt`Save workout`}</button></div></div>;
}
