// Copy into a gym's custom website. Works in React, Next.js or plain JavaScript, in the browser only.
// Live details need the gym's own domain. Anywhere else, such as a preview address, loadGym() returns null.

/** { gym: { name, phone, address, hours, about, instagram, logo, … }, plans: [{ name, price, duration, unit, … }] } or null */
export async function loadGym() {
  try { const r = await fetch('/api/site'); return r.ok ? await r.json() : null; } catch { return null; }
}

/** Puts a visitor's message under Enquiries in the gym's dashboard. Throws an Error with a message you can show. */
export async function sendEnquiry({ name, phone, note }) {
  const site = await loadGym(); if (!site) throw new Error('This form works once the website is on the gym’s own domain.');
  const r = await fetch('/api/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'site.enquire', payload: { slug: site.gym.slug, name, phone, note } }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong. Please call the gym instead.');
}
