'use client';
import { Fragment, createContext, useContext, useEffect, useState } from 'react';
import { call } from '../lib/client.js';
import { LANGS, getLang, isLang, loadLang, setLang, tr, tt } from '../lib/i18n.js';

const Ctx = createContext(null);
export const useLang = () => useContext(Ctx);
let chosen = null; // kept while the page stays open

// Asks for the language once, on the very first visit. After that it comes from the person's login, their member record or this phone.
export function Lang({ initial, token, ask = true, member, children }) {
  const [want, setWant] = useState(initial || chosen || (ask ? null : 'en')), [ready, setReady] = useState(want === 'en' ? 'en' : null);
  useEffect(() => { if (!want) return; let on = true; loadLang(want).catch(() => {}).then(() => { if (on) { setReady(want); document.documentElement.lang = want; } }); return () => { on = false; }; }, [want]);
  const adopt = l => { if (isLang(l) && l !== want) { chosen = l; setWant(l); } }, pick = async l => { adopt(l); await call('lang.set', { lang: l, token }).catch(() => {}); };
  if (!want) return <Choose pick={pick} member={member} />;
  if (!ready) return null;
  setLang(ready);
  return <Ctx.Provider value={{ lang: ready, pick, adopt }}><Fragment key={ready}>{children}</Fragment></Ctx.Provider>;
}
const NOTE = { en: ['Choose your language', 'You can change it later in Settings.'], hi: ['अपनी भाषा चुनें', 'बाद में सेटिंग्स में बदल सकते हैं।'], bn: ['আপনার ভাষা বাছুন', 'পরে সেটিংসে বদলানো যাবে।'] };
function Choose({ pick }) {
  return <main className="choose"><h1>{Object.values(NOTE).map(([t], i) => <span key={i} lang={Object.keys(NOTE)[i]}>{t}</span>)}</h1><div>{Object.entries(LANGS).map(([k, l], i) => <button key={k} lang={k} className={'c' + i} onClick={() => pick(k)}><b>{l}</b><span>{NOTE[k][1]}</span></button>)}</div></main>;
}
// The same three buttons, for Settings.
export function LangSetting({ say }) {
  const { lang, pick } = useLang();
  return <section className="lang-set"><h2>{tt`Language`}</h2><LangButtons value={lang} onChange={l => pick(l)} /></section>;
}
export const LangButtons = ({ value, onChange }) => <div className="trio" role="group" aria-label={tt`Language`}>{Object.entries(LANGS).map(([k, l]) => <button type="button" key={k} lang={k} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
// The language a member's message is written in: theirs if they have chosen one, otherwise yours.
export function useMessageLang(list) {
  const [, redraw] = useState(0), need = [...new Set(list.map(m => m.lang).filter(isLang))].join();
  useEffect(() => { if (need) Promise.all(need.split(',').map(l => loadLang(l).catch(() => {}))).then(() => redraw(n => n + 1)); }, [need]);
  return m => isLang(m.lang) ? m.lang : getLang();
}
