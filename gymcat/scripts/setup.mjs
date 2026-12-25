// npm run db:setup  – creates tables, your three subscription plans and your super admin login.
import fs from 'node:fs'; import bcrypt from 'bcryptjs';
try { process.loadEnvFile('.env.local'); } catch {}
const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!DATABASE_URL || !ADMIN_EMAIL || (ADMIN_PASSWORD || '').length < 10) { console.error('Set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) in .env.local first.'); process.exit(1); }
const { getDb } = await import('../lib/server/db.js'), db = await getDb(), id = () => crypto.randomUUID();
await db.script(fs.readFileSync('db/schema.sql', 'utf8'));
if (!await db.repo.count('saas_plans', {})) for (const [sort, [name, price, member_limit, login_limit]] of [['Starter', 799, 100, 2], ['Growth', 1499, 400, 6], ['Unlimited', 2999, null, null]].entries()) await db.repo.insert('saas_plans', { id: id(), name, price, member_limit, login_limit, sort });
const email = ADMIN_EMAIL.trim().toLowerCase(), password_hash = await bcrypt.hash(ADMIN_PASSWORD, 11), u = await db.repo.one('users', { email });
if (u && u.role !== 'admin') { console.error('That email already belongs to a gym login. Use a different ADMIN_EMAIL.'); process.exit(1); }
if (u) await db.repo.update('users', { id: u.id }, { password_hash, token_version: u.token_version + 1 }); else await db.repo.insert('users', { id: id(), name: 'Super admin', email, password_hash, role: 'admin' });
console.log('Ready. Sign in as', email); await db.end();
