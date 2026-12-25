import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import MemberPage from '../components/member.jsx';
import PayPage from '../components/pay.jsx';
import { Bubble } from '../components/gym.jsx';
import Site from '../components/site.jsx';
import App from '../components/App.jsx';
import { call, setWho } from './client.js';
// Stands in for the member's phone after the gym owner taps Send.
const Chat = ({ c, pay, back }) => <main className="pay chat"><h1>On {c.name.split(' ')[0]}’s phone</h1><p className="soft">This is the message {c.gym} just sent.</p><Bubble text={c.text} /><button className="btn go huge" onClick={pay}>Tap the pay link</button><button className="btn wide" onClick={back}>Back to the gym’s dashboard</button></main>;
function Demo() {
  const [w, set] = useState('owner'), [chat, setChat] = useState(null), [pay, setPay] = useState(null), [site, setSite] = useState(null), go = k => { if (['owner', 'desk', 'admin'].includes(k)) setWho(k); if (k === 'site') call('site.load').then(setSite); history.replaceState(null, '', location.pathname); setChat(null); setPay(null); set(k); scrollTo(0, 0); };
  useEffect(() => { const a = e => { setChat(e.detail); scrollTo(0, 0); }, b = e => { setPay(e.detail); scrollTo(0, 0); }; addEventListener('demo-chat', a); addEventListener('demo-pay', b); return () => { removeEventListener('demo-chat', a); removeEventListener('demo-pay', b); }; }, []);
  return <><div className="demo"><span>Demo with invented data</span><div>{[['owner', 'Owner'], ['desk', 'Desk'], ['site', 'Website'], ['member', 'Member'], ['admin', 'Admin']].map(([k, l]) => <button key={k} id={'as-' + k} aria-pressed={w === k} onClick={() => go(k)}>{l}</button>)}</div></div>
    {pay ? <PayPage token={pay} back={() => go('owner')} /> : chat ? <Chat c={chat} pay={() => { setPay(chat.token); scrollTo(0, 0); }} back={() => go(w)} /> : w === 'site' ? site && <Site data={site} login="#" onLogin={e => { e.preventDefault(); go('owner'); }} /> : w === 'member' ? <MemberPage /> : <App key={w} />}</>;
}
createRoot(document.getElementById('root')).render(<Demo />);
