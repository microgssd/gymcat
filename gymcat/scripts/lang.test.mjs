import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { loadLang, setLang, terr, tr, tt, withLang } from '../lib/i18n.js';
import { message } from '../lib/core.js';
import hi from '../lib/lang/hi.js'; import bn from '../lib/lang/bn.js';

test('Hindi and Bengali cover the same phrases and keep every name and amount', () => {
  assert.deepEqual(Object.keys(hi), Object.keys(bn));
  const holes = s => [...new Set(s.match(/\{\d\}/g) || [])].sort();
  for (const [name, book] of [['hi', hi], ['bn', bn]]) for (const [k, v] of Object.entries(book)) {
    assert.ok(v.trim() || !k.trim(), `${name}: "${k}" is empty`);
    // "day{1}" is the English plural s, which the other two do not need.
    if (!/[a-z]\{\d\}/.test(k)) assert.deepEqual(holes(v), holes(k), `${name}: ${k}`);
  }
});
test('every sentence in the screens has a translation', () => {
  const same = new Set(['PIN', 'Google Pay', 'UPI ID {0}', 'yourgym.in', 'steelyard-site.vercel.app', 'steelyardfitness.in']);
  for (const f of fs.readdirSync('components')) for (const m of fs.readFileSync('components/' + f, 'utf8').matchAll(/\btt`([^`$\\]+)`/g)) assert.ok(hi[m[1]] || same.has(m[1]), `${f}: ${m[1]}`);
});
test('sentences, list words and server messages change language', async () => {
  await loadLang('hi'); await loadLang('bn'); setLang('bn');
  assert.equal(tt`Collected in ${'X'}`, bn['Collected in {0}'].replace('{0}', 'X')); assert.equal(tr('Cash'), 'নগদ');
  assert.notEqual(terr('Enter member name.'), 'Enter member name.'); assert.match(terr('Enter member name.'), /সদস্য/);
  assert.equal(terr('Something nobody translated'), 'Something nobody translated'); setLang('en');
});
test('a message goes out in the member’s language and the screen keeps its own', async () => {
  await loadLang('hi'); const g = { name: 'Steel Yard', currency: 'INR', upi_id: 'steel@okaxis' }, m = { name: 'Asha Rao', end_date: '2026-01-10', status: 'active', plan_name: 'Monthly' };
  const out = withLang('hi', () => message(g, m, { kind: 'due', amount: 500, plan_name: 'Monthly' }, '2026-01-05', 'https://x.test/pay/1'));
  assert.match(out, /नमस्ते Asha/); assert.match(out, /₹500/); assert.match(out, /https:\/\/x\.test\/pay\/1/); assert.equal(tr('Cash'), 'Cash');
});
