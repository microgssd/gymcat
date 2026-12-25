'use client';
import { useEffect, useState } from 'react';
import { call } from '../lib/client.js';
import { ago } from '../lib/core.js';
import { Photo } from './feed.jsx';
import { photoUrl } from '../lib/client.js';
import { amountText } from '../lib/core.js';
import { Empty, useApp } from './ui.jsx';
export default function FeedAdmin() {
  const { d, tap, say } = useApp(), [list, setList] = useState(), load = () => call('feed.load').then(setList, e => say(e.message, true)); useEffect(() => { load(); }, []);
  const run = async (a, p, ok) => { await tap(a, p, ok, true); load(); };
  return <div className="wrap"><div className="head"><h1>Member feed</h1></div>{d.user.role === 'owner' && <label className="switch" style={{ marginBottom: 20 }}><input type="checkbox" checked={d.gym.feed_on} onChange={e => run('feed.toggle', { on: e.target.checked }, e.target.checked ? 'The feed is on' : 'The feed is off')} /><span><b>Let members share with each other</b><br />Bests and photos, with likes only. No comments or messages.</span></label>}
    <p className="soft" style={{ marginBottom: 18, maxWidth: '60ch' }}>You see posts shared with the whole gym, and any post a member reports. Posts shared only with connections stay private.</p>
    {!list ? <p className="soft">Loading</p> : list.length ? <ul className="f-admin">{list.map(p => <li key={p.id} className={p.reports ? 'rep' : ''}>{p.photo ? <Photo src={photoUrl(p.id)} p={p} /> : <div className="score"><span>New personal best</span><b className="num">{amountText(p.kind, p.amount)}</b><p>{p.title}</p></div>}<p><b>{p.name}</b>, {ago(p.created_at)}</p>{p.reports > 0 && <p className="bad">Reported by {p.reports} member{p.reports > 1 ? 's' : ''}</p>}<div className="row"><button className="btn red" onClick={() => run('feed.remove', { id: p.id }, 'Post removed')}>Remove</button>{p.reports > 0 && <button className="btn" onClick={() => run('feed.keep', { id: p.id }, 'Post kept')}>It is fine</button>}</div></li>)}</ul> : <Empty title="Nothing shared yet">Send members their page link and ask them to log a workout.</Empty>}</div>;
}
