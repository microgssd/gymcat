import { cookies } from 'next/headers';
import { isLang } from '../i18n.js';
export const cookieLang = async () => { const l = (await cookies()).get('lang')?.value; return isLang(l) ? l : null; };
// Set by the server, because iPhones forget a cookie that a page sets itself after a week.
export const keepLang = async l => { (await cookies()).set('lang', l, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.ALLOW_LOCAL_DB, path: '/', maxAge: 400 * 86400 }); };
