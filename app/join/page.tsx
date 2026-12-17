import { join } from '@/lib/actions';
export default async function Join({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { role, next, m } = await searchParams, shop = role === 'merchant';
  return <form action={join} className="card"><h1>{shop ? 'حساب النشاط التجاري' : 'بطاقاتي'}</h1>
    {m && <p role="alert">{m}</p>}
    <input type="hidden" name="role" value={shop ? 'merchant' : 'customer'} /><input type="hidden" name="next" value={next ?? ''} />
    <input name="id" required aria-label={shop ? 'البريد' : 'الجوال'} placeholder={shop ? 'البريد الإلكتروني' : 'رقم الجوال'} type={shop ? 'email' : 'tel'} />
    <input name="password" type="password" required minLength={8} aria-label="كلمة المرور" placeholder="كلمة المرور" />
    <input name="name" aria-label="الاسم" placeholder="الاسم (للتسجيل الجديد فقط)" />
    <button>دخول / تسجيل</button></form>;
}
