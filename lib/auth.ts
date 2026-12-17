import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { q } from './db';
const sign = (v: string) => {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 32) throw new Error('SESSION_SECRET must be 32+ characters');
  return createHmac('sha256', key).update(v).digest('hex');
};
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const hash = (p: string, s = randomBytes(16).toString('hex')) => s + ':' + scryptSync(p, s, 32).toString('hex');
export const verify = (p: string, h: string) => same(hash(p, h.split(':')[0]), h);
export async function login(id: number) {
  const v = `${id}.${Date.now() + 30 * 864e5}`;
  (await cookies()).set('s', `${v}.${sign(v)}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 86400, path: '/' });
}
export async function session() {
  const [id, exp, mac] = ((await cookies()).get('s')?.value ?? '').split('.');
  if (!mac || !same(mac, sign(`${id}.${exp}`)) || Date.now() > +exp) return null;
  return (await q('select id,name,role from users where id=$1', [id]))[0] as { id: number; name: string; role: string } | undefined ?? null;
}
export async function need(role: 'customer' | 'merchant', to: string) {
  const u = await session();
  if (u?.role !== role) redirect(to);
  return u;
}
export async function limit(key: string, max = 8) {
  await q('insert into attempts(key) values($1)', [key]);
  const [r] = await q("select count(*)::int n from attempts where key=$1 and at>now()-interval '10 minutes'", [key]);
  return r.n <= max;
}
