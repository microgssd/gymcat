// Server component for the itsayan admin home. Style it with itsayan's own classes.
import { gymSummary } from '../lib/gyms.js'; // adjust the path

const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
export default async function GymsCard() {
  const s = await gymSummary();
  return <section>
    <h2>Gyms</h2>
    {s ? <>
      <p><b>{money(s.collected_this_month)}</b> collected this month</p>
      <p>{s.paying} paying, {s.trials} on free trial, {s.members} members</p>
      {s.overdue.length > 0 && <><p><b>{money(s.overdue_total)}</b> overdue</p><ul>{s.overdue.map(o => <li key={o.gym}>{o.gym}: {money(o.amount)}, {o.days_late} days late</li>)}</ul></>}
    </> : <p>The gym dashboard cannot be reached right now.</p>}
    <form action="/admin/gyms/open" method="post" target="_blank"><button>Open gym dashboard</button></form>
  </section>;
}
