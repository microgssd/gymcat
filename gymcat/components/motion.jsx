'use client';
// Small movements made only of transform and opacity, so phones can run them without redrawing the page.
import { useLayoutEffect, useEffect, useRef } from 'react';
const still = () => typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect, EASE = 'cubic-bezier(.2,.8,.2,1)';
const PARTS = '.head,.hero-bar,.bento>*,.wallet>*,.soft-tiles>*,.brief,.claims,.facts>*,.look-up>*,.list>li,.plan,.pt-top,.m-home>:not(.m-tiles),.m-tiles>*,.m-me>*,.post,.p1>*,.p2>*,.p4>*';

// Brings the first screenful in, one piece after another. Long lists cost nothing extra.
export function useEnter(key) {
  const ref = useRef();
  useLayout(() => {
    if (still() || !ref.current) return;
    const seen = []; for (const el of ref.current.querySelectorAll(PARTS)) { if (seen.length > 13) break; if (el.getBoundingClientRect().top < innerHeight) seen.push(el); }
    seen.forEach((el, n) => el.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: n * 30, easing: EASE, fill: 'backwards' }));
  }, [key]);
  return ref;
}
const TEN = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9';
// A number whose digits roll to their new value.
export function Roll({ children }) {
  const ref = useRef(), text = String(children), chars = [...text];
  useLayout(() => { if (still()) return; ref.current?.querySelectorAll('[data-d]').forEach((e, i) => e.animate([{ transform: 'none' }, { transform: `translateY(${-e.dataset.d * 10}%)` }], { duration: 850, delay: i * 45, easing: EASE, fill: 'backwards' })); }, []);
  return <span className="roll"><span className="sr">{text}</span><span aria-hidden="true" ref={ref}>{chars.map((ch, i) => { const k = i - chars.length; return /\d/.test(ch) ? <span key={'d' + k} data-d={ch} style={{ transform: `translateY(${-ch * 10}%)` }}>{TEN}</span> : <span key={'c' + k + ch}>{ch}</span>; })}</span></span>;
}
// A tile grows until it is the next page.
export function grow(el, then) {
  if (still() || !el) return then();
  const r = el.getBoundingClientRect(), g = document.createElement('div'); g.className = 'grow-tile'; g.style.background = getComputedStyle(el).backgroundColor; document.body.append(g);
  const end = () => { then(); g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).finished.then(() => g.remove(), () => g.remove()); };
  g.animate([{ transform: `translate(${r.x}px,${r.y}px) scale(${r.width / innerWidth},${r.height / innerHeight})` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3,.7,.1,1)', fill: 'both' }).finished.then(end, end);
}
// The mark that slides under the open tab.
export const Slider = ({ at, of }) => at < 0 ? null : <i className="ind" aria-hidden="true" style={{ width: `calc((100% - var(--tp, 12px)) / ${of})`, transform: `translateX(${at * 100}%)` }} />;
