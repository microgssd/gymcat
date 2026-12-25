import './globals.css';
import './progress.css';
import './living.css';
import { BRAND } from '../lib/core.js';
export const metadata = { title: `${BRAND} | Gym management`, description: 'Members, monthly fees and dues for gyms.' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#1d1c20' }] };
export default function Layout({ children }) {
  return <html lang="en" suppressHydrationWarning><head><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wdth,wght@75..125,400..800&family=Anek+Devanagari:wdth,wght@75..125,400..800&family=Anek+Latin:wdth,wght@75..125,400..800&display=swap" /></head><body>{children}</body></html>;
}
