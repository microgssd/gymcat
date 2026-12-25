// Three languages. The English sentence in the code is the key; lib/lang/hi.js and bn.js hold the other two.
//   tt`${n} days left`   a sentence with values, in the person's language
//   tr('Paid')           a word that comes from a list or the database
//   terr(message)        a message from the server, values included
import { Fragment, createElement, isValidElement } from 'react';
export const LANGS = { en: 'English', hi: 'हिन्दी', bn: 'বাংলা' };
export const isLang = l => Object.hasOwn(LANGS, l || '');
const books = { en: {} };
let lang = 'en', shapes = {};
export const getLang = () => lang;
export const setLang = l => { lang = books[l] ? l : 'en'; };
// Only the chosen language is downloaded.
export const loadLang = async l => { if (!books[l]) books[l] = (await (l === 'hi' ? import('./lang/hi.js') : import('./lang/bn.js'))).default; };
export const withLang = (l, fn) => { const was = lang; setLang(l); try { return fn(); } finally { lang = was; } };
// Month and day names change; digits stay 1, 2, 3, as people type them.
export const locale = () => ({ hi: 'hi-IN-u-nu-latn', bn: 'bn-IN-u-nu-latn' }[lang] || 'en-GB');

const say = k => books[lang][k] ?? k;
export const tr = s => typeof s === 'string' ? say(s) : s;
export function tt(parts, ...v) {
  const text = say(parts.reduce((s, p, i) => s + `{${i - 1}}` + p)), bits = text.split(/\{(\d+)\}/), show = x => x == null || x === false || x === true ? '' : x;
  if (bits.length === 1) return text;
  const out = bits.map((b, i) => i % 2 ? show(v[b]) : b);
  return out.some(x => isValidElement(x) || Array.isArray(x)) ? out.map((x, i) => createElement(Fragment, { key: i }, x)) : out.join('');
}
export function terr(s) {
  if (typeof s !== 'string' || lang === 'en' || books[lang][s]) return tr(s);
  const list = shapes[lang] ||= Object.keys(books[lang]).filter(k => /\{\d\}/.test(k) && /[a-z]{3}/i.test(k.replace(/\{\d\}/g, ''))).sort((a, b) => b.length - a.length).map(k => [k, new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.*?)') + '$', 's')]);
  for (const [k, re] of list) { const m = re.exec(s); if (m) return books[lang][k].replace(/\{(\d)\}/g, (_, i) => terr(m[+i + 1] ?? '')); }
  return s;
}
