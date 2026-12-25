// Invented sample data, used by the local dev database and the phone demo.
import { slugify, addDays, addMonths, periodEnd, dayIn } from './core.js';
const NAMES = 'Aarav Mehta,Ishita Roy,Kabir Anand,Sneha Pillai,Rohan Deshmukh,Tanvi Kulkarni,Arjun Nair,Meera Joshi,Vikram Rathod,Ananya Ghosh,Dev Malhotra,Pooja Shetty,Nikhil Bose,Riya Kapoor,Sameer Khan,Divya Menon,Aditya Rao,Kavya Iyer,Farhan Ali,Neha Bansal,Yash Patil,Shreya Dutta,Imran Shaikh,Lavanya Reddy,Manav Gill,Priya Chawla,Siddharth Jain,Zoya Mirza,Harsh Vora,Nandini Sen,Omkar Jadhav,Ritika Suri,Varun Thakur,Aisha Fernandes,Gaurav Saxena,Tara Bhatt,Pranav Hegde,Simran Kaur,Rahul Pawar,Mitali Das,Kunal Arora,Esha Naik,Abhishek Tiwari,Juhi Agarwal,Karthik Murthy,Swati Gokhale,Ravi Chauhan,Aditi Verma,Joel Dsouza,Bhavna Solanki,Tushar More,Charu Mathur,Naveen Prasad,Leela Krishnan,Parth Trivedi,Sana Qureshi'.split(',');
export function sample(hashOwner, hashAdmin) {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(r() * (b - a + 1)), of = a => a[ri(0, a.length - 1)];
  let k = 0; const id = () => `00000000-0000-4000-8000-${String(++k).padStart(12, '0')}`;
  const today = dayIn(), at = (d, h = 10, m = 0) => `${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`, iso = x => new Date(x).toISOString();
  const T = { saas_plans: [], gyms: [], gym_media: [], users: [], plans: [], members: [], memberships: [], payments: [], pay_orders: [], leads: [], expenses: [], staff: [], saas_orders: [], saas_payments: [], settings: [{ id: 'announcement', value: '' }], login_attempts: [] };
  const sp = [['Starter', 799, 100, 2], ['Growth', 1499, 400, 6], ['Unlimited', 2999, null, null]].map(([name, price, member_limit, login_limit], sort) => ({ id: id(), name, price, member_limit, login_limit, sort, active: true, created_at: iso(at(addDays(today, -300))) }));
  T.saas_plans = sp;
  const G = [['Steel Yard Fitness', 'Pune', 1, 5, 'active'], ['Third Rep', 'Nagpur', 0, 12, 'active'], ['Barbell Bazaar', 'Indore', 1, 2, 'active'], ['Northside Strength', 'Chandigarh', 2, 19, 'active'], ['Akhada Modern', 'Kolhapur', 0, -2, 'active'], ['Pulse Room', 'Kochi', 1, 26, 'active'], ['Grip House', 'Jaipur', 0, 9, 'trial'], ['Morning Iron', 'Siliguri', 0, 4, 'trial'], ['Kettle Works', 'Surat', 1, -11, 'active'], ['Flex Lane', 'Bhopal', 0, 15, 'active'], ['Deadlift Social', 'Bengaluru', 2, 23, 'active'], ['Old Mill Gym', 'Mysuru', 0, -30, 'suspended']];
  const HEAD = [0, 74, 212, 520, 61, 188, 12, 5, 143, 88, 611, 40];
  G.forEach(([name, city, p, left, status], i) => {
    const g = { id: id(), slug: slugify(name), name, city, address: i ? null : '2nd floor, Linking Lane, Kothrud', phone: `555001${String(i).padStart(4, '0')}`, email: `owner${i || ''}@demo.test`, tax_id: null, phone_code: '91', currency: 'INR', timezone: 'Asia/Kolkata', saas_plan_id: sp[p].id, status, paid_until: addDays(today, left), member_seq: 1000, receipt_seq: 0, created_at: iso(at(addDays(today, status === 'trial' ? left - 14 : -ri(100, 290)))) };
    Object.defineProperty(g, 'head', { value: HEAD[i], enumerable: false });
    T.gyms.push(g); T.users.push({ id: id(), gym_id: g.id, name: i ? 'Gym Owner' : 'Aniket Rane', email: i ? g.email : 'owner@demo.test', password_hash: hashOwner, role: 'owner', active: true, token_version: 0, created_at: g.created_at });
    if (status !== 'trial') for (let m = 1; m <= 6; m++) { const until = addMonths(g.paid_until, 1 - m), on = addDays(addMonths(until, -1), 1); if (on > g.created_at.slice(0, 10) && on <= today) T.saas_payments.push({ id: id(), gym_id: g.id, plan_name: sp[p].name, months: 1, amount: sp[p].price, method: of(['UPI', 'Card', 'UPI']), reference: null, paid_on: on, paid_until: until, created_at: iso(at(on)) }); }
  });
  const g = T.gyms[0], gid = g.id; g.upi_id = 'steelyard@demo';
  T.users.push({ id: id(), gym_id: gid, name: 'Rupali Shinde', email: 'desk@demo.test', password_hash: hashOwner, role: 'desk', active: true, token_version: 0, created_at: g.created_at }, { id: id(), gym_id: null, name: 'Super admin', email: 'admin@demo.test', password_hash: hashAdmin, role: 'admin', active: true, token_version: 0, created_at: g.created_at });
  T.plans = [['Monthly', 1500, 1], ['Quarterly', 3900, 3], ['Half-yearly', 6900, 6], ['Annual', 11999, 12]].map(([name, price, duration], color) => ({ id: id(), gym_id: gid, kind: 'gym', sessions: null, name, price, duration, unit: 'month', color, active: true, created_at: iso(at(addDays(today, -300), 9, color)) }));
  const PT = [['Personal training, 1 month', 5000, 1, 'month', 12], ['Personal training, 3 months', 13500, 3, 'month', 36], ['One session', 500, 1, 'day', 1]].map(([name, price, duration, unit, sessions], color) => ({ id: id(), gym_id: gid, kind: 'pt', sessions, name, price, duration, unit, color, active: true, created_at: iso(at(addDays(today, -200), 9, color)) }));
  T.staff = [['Sagar Bhosale', 'Head trainer', 32000], ['Nisha Thomas', 'Trainer', 24000], ['Rupali Shinde', 'Front desk', 18000], ['Mahesh Kamble', 'Housekeeping', 13000]].map(([name, job, salary], i) => ({ id: id(), gym_id: gid, name, phone: `555002000${i}`, job, salary, joined_on: addDays(today, -ri(100, 280)), archived_at: null, created_at: g.created_at }));
  const pays = [];
  NAMES.forEach((name, i) => {
    const w = r(), pi = w < .5 ? 0 : w < .72 ? 1 : w < .82 ? 2 : w < .93 ? 3 : 0, joined = addDays(today, -(i < 6 ? ri(0, 16) : ri(20, 230))), plan = T.plans[pi], female = 'ai'.includes(name.split(' ')[0].slice(-1));
    const m = { id: id(), gym_id: gid, code: 0, name, phone: `55500${String(30000 + i * 37)}`, email: null, gender: female ? 'Female' : 'Male', dob: addDays(today, -ri(19 * 365, 48 * 365)), address: null, goal: of(['Lose weight', 'Build muscle', 'General fitness', 'Strength']), emergency_name: null, emergency_phone: null, notes: null, trainer_id: null, joined_on: joined, frozen_on: null, archived_at: null, created_at: iso(at(joined)) };
    T.members.push(m);
    let start = joined, first = true, last;
    while (start <= today) {
      const end = periodEnd(start, plan.duration), fee = first ? 500 : 0, cur = end >= today, part = cur && r() < .2, amount = part ? Math.round((plan.price + fee) / 2 / 100) * 100 : plan.price + fee;
      last = { id: id(), gym_id: gid, member_id: m.id, plan_id: plan.id, plan_name: plan.name, kind: 'gym', sessions: null, trainer_id: null, price: plan.price, fee, start_date: start, end_date: end, created_at: iso(at(start)) };
      T.memberships.push(last);
      pays.push({ id: id(), gym_id: gid, member_id: m.id, membership_id: last.id, receipt_no: 0, amount, method: of(['UPI', 'UPI', 'UPI', 'Cash', 'Cash', 'Card']), paid_on: start, note: null, taken_by: 'Rupali Shinde', voided_at: null, created_at: iso(at(start, 11, i % 60)) });
      first = false; if (end >= addDays(today, -9) || r() < .04) break; start = addDays(end, 1);
    }
    if (i === 20 || i === 33) m.frozen_on = last.end_date > today ? addDays(today, -6) : null;
  });
  // Some members also pay for a personal trainer.
  [[1, 0, 0, 20, 1], [2, 0, 1, 27, 1], [6, 1, 0, 60, 1], [9, 0, 1, 9, .5], [12, 0, 0, 25, 1], [14, 1, 1, 41, 1], [19, 0, 0, 5, 1], [25, 0, 1, 33, 1], [29, 0, 0, 14, 0], [36, 0, 1, 24, 1]].forEach(([i, p, s, ago, share]) => {
    const m = T.members[i], plan = PT[p], start = [addDays(today, -ago), m.joined_on].sort()[1], x = { id: id(), gym_id: gid, member_id: m.id, plan_id: plan.id, plan_name: plan.name, kind: 'pt', sessions: plan.sessions, trainer_id: T.staff[s].id, price: plan.price, fee: 0, start_date: start, end_date: periodEnd(start, plan.duration), created_at: iso(at(start, 12)) };
    m.trainer_id = x.trainer_id; T.memberships.push(x);
    if (share) pays.push({ id: id(), gym_id: gid, member_id: m.id, membership_id: x.id, receipt_no: 0, amount: plan.price * share, method: i % 3 ? 'UPI' : 'Cash', paid_on: start, note: null, taken_by: 'Rupali Shinde', voided_at: null, created_at: iso(at(start, 12, i)) });
  });
  T.plans.push(...PT);
  [...T.members].sort((a, b) => a.joined_on < b.joined_on ? -1 : 1).forEach((m, i) => { m.code = 1001 + i; });
  pays.sort((a, b) => a.paid_on < b.paid_on ? -1 : 1).forEach((p, i) => { p.receipt_no = i + 1; }); T.payments = pays;
  g.member_seq = 1000 + T.members.length; g.receipt_seq = pays.length;
  T.leads = [['Chirag Oswal', 'Walk-in', 'Asked about the annual plan', 0, 'new'], ['Fatima Sayed', 'Instagram', 'Wants a women’s morning batch', 1, 'trial'], ['Lokesh Gupta', 'Friend', 'Friend of Kabir Anand', -1, 'new'], ['Preeti Wagh', 'Google', 'Comparing prices', 3, 'new'], ['Sunil Yadav', 'Walk-in', 'Trial done, deciding on quarterly', 2, 'trial'], ['Amrita Lal', 'Instagram', 'Joined another gym', null, 'lost']].map(([name, source, note, f, status], i) => ({ id: id(), gym_id: gid, name, phone: `555007${String(1000 + i * 91)}`, source, note, follow_on: f == null ? null : addDays(today, f), status, created_at: iso(at(addDays(today, -i - 1))) }));
  for (let m = 5; m >= 0; m--) { const b = addMonths(today.slice(0, 8) + '01', -m); [['Rent', 'Rent', 28000, 1], ['Electricity bill', 'Electricity', ri(52, 78) * 100, 7], ['Cleaning supplies', 'Maintenance', ri(12, 22) * 100, 11], ['Instagram ads', 'Marketing', ri(15, 40) * 100, 14], ...(m % 3 === 1 ? [['Cable machine repair', 'Equipment', 5200, 18]] : [])].forEach(([title, category, amount, d]) => { const on = addDays(b, d - 1); if (on <= today) T.expenses.push({ id: id(), gym_id: gid, title, category, amount, spent_on: on, created_at: iso(at(on)) }); }); }
  return T;
}
