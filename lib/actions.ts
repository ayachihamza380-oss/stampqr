'use server';
import { randomInt } from 'node:crypto';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { q, tx } from './db';
import { syncWallet } from './wallet';
import { hash, verify, login, need, limit } from './auth';
const str = (f: FormData, k: string, max = 80) => String(f.get(k) ?? '').trim().slice(0, max);
const fail = (path: string, msg: string): never => redirect(`${path}?m=${encodeURIComponent(msg)}`);

export async function join(f: FormData) {
  const role = f.get('role') === 'merchant' ? 'merchant' : 'customer';
  const next = str(f, 'next'), back = '/join';
  const q2 = `?role=${role}&next=${encodeURIComponent(next)}`;
  const bad = (m: string): never => redirect(`${back}${q2}&m=${encodeURIComponent(m)}`);
  const col = role === 'merchant' ? 'email' : 'phone';
  const id = str(f, 'id').toLowerCase(), pw = str(f, 'password', 100), name = str(f, 'name');
  if (!(role === 'merchant' ? /^\S+@\S+\.\S+$/ : /^\+?\d{8,15}$/).test(id) || pw.length < 8) bad('تحقق من البيانات. كلمة المرور 8 أحرف على الأقل');
  if (!(await limit('login:' + id))) bad('محاولات كثيرة، انتظر 10 دقائق');
  let [u] = await q(`select id,role,password_hash from users where ${col}=$1`, [id]);
  if (u) { if (u.role !== role || !verify(pw, u.password_hash)) bad('بيانات الدخول غير صحيحة'); }
  else {
    if (!name) bad('للتسجيل لأول مرة اكتب اسمك');
    [u] = await q(`insert into users(name,${col},password_hash,role) values($1,$2,$3,$4) returning id`, [name, id, hash(pw), role]);
  }
  await login(u.id);
  redirect(role === 'merchant' ? '/merchant' : /^\/c\/[0-9a-f-]{36}$/.test(next) ? next : '/me');
}

export async function logout() { (await cookies()).delete('s'); redirect('/'); }

export async function saveCard(f: FormData) {
  const u = await need('merchant', '/join?role=merchant');
  const name = str(f, 'business'), reward = str(f, 'reward'), n = Number(f.get('required'));
  if (!name || !reward || !Number.isInteger(n) || n < 2 || n > 20) fail('/merchant', 'أدخل الاسم والمكافأة وعدداً بين 2 و20');
  await tx(async c => {
    const b = (await c.query('insert into businesses(owner_id,name) values($1,$2) on conflict(owner_id) do update set name=$2 returning id', [u.id, name])).rows[0];
    const old = await c.query('select id from loyalty_cards where business_id=$1', [b.id]);
    // One card per business in the MVP. Its terms lock once customers hold it.
    if (!old.rowCount) await c.query('insert into loyalty_cards(business_id,stamps_required,reward_name) values($1,$2,$3)', [b.id, n, reward]);
    else await c.query('update loyalty_cards set stamps_required=$2,reward_name=$3 where id=$1 and not exists(select 1 from customer_cards where loyalty_card_id=$1)', [old.rows[0].id, n, reward]);
  });
  fail('/merchant', 'تم حفظ البطاقة');
}

export async function makeCode(f: FormData) {
  const businessId = str(f, 'business');
  const u = await need('customer', '/join');
  const [card] = await q('select id from loyalty_cards where business_id=$1 and active', [businessId]);
  if (!card) redirect('/me');
  const [cc] = await q('insert into customer_cards(customer_id,loyalty_card_id) values($1,$2) on conflict(customer_id,loyalty_card_id) do update set updated_at=now() returning id', [u.id, card.id]);
  if (!(await limit('code:' + cc.id, 10))) fail('/c/' + businessId, 'انتظر قليلاً ثم حاول');
  await q("insert into codes values($1,$2,now()+interval '2 minutes') on conflict(customer_card_id) do update set code=excluded.code,expires_at=excluded.expires_at", [cc.id, String(randomInt(1e6)).padStart(6, '0')]);
  revalidatePath('/c/' + businessId);
}

export async function confirm(f: FormData) {
  const u = await need('merchant', '/join?role=merchant');
  const code = str(f, 'code', 6), redeem = f.get('op') === 'redeem';
  if (!(await limit('confirm:' + u.id, 60))) fail('/merchant', 'محاولات كثيرة، انتظر قليلاً');
  let touched = 0;
  const msg = await tx(async c => {
    // Delete-returning makes each code single-use; a failed check rolls it back.
    const r = (await c.query(`delete from codes x using customer_cards cc, loyalty_cards l, businesses b
      where x.code=$1 and x.expires_at>now() and cc.id=x.customer_card_id and l.id=cc.loyalty_card_id and b.id=l.business_id and b.owner_id=$2
      returning cc.id, b.id biz, l.stamps_required need, l.reward_name reward`, [code, u.id])).rows[0];
    if (!r) return 'الرمز غير صحيح أو منتهي';
    touched = r.id;
    const cc = (await c.query('select stamps,completed from customer_cards where id=$1 for update', [r.id])).rows[0];
    if (redeem) {
      if (!cc.completed) return 'لا توجد مكافأة جاهزة';
      await c.query("update rewards set status='redeemed',redeemed_at=now() where customer_card_id=$1 and status='available'", [r.id]);
      await c.query('update customer_cards set stamps=0,completed=false,updated_at=now() where id=$1', [r.id]);
      return 'تم استخدام المكافأة';
    }
    if (cc.completed) return 'البطاقة مكتملة، اصرف المكافأة أولاً';
    const n = cc.stamps + 1, done = n >= r.need;
    await c.query('update customer_cards set stamps=$2,completed=$3,updated_at=now() where id=$1', [r.id, n, done]);
    await c.query('insert into stamps(customer_card_id,business_id,created_by) values($1,$2,$3)', [r.id, r.biz, u.id]);
    if (done) await c.query('insert into rewards(customer_card_id,reward_name) values($1,$2)', [r.id, r.reward]);
    return done ? 'تمت إضافة الملصق. المكافأة جاهزة 🎉' : 'تمت إضافة ملصق';
  });
  if (touched) await syncWallet(touched);
  fail('/merchant', msg);
}
