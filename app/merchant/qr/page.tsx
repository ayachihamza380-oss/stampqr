import QRCode from 'qrcode';
import { redirect } from 'next/navigation';
import { need } from '@/lib/auth';
import { q } from '@/lib/db';
import { Print } from '@/lib/ui';
export default async function QR() {
  const u = await need('merchant', '/join?role=merchant');
  const [b] = await q('select id,name from businesses where owner_id=$1', [u.id]);
  if (!b) redirect('/merchant');
  const src = await QRCode.toDataURL(`${process.env.APP_URL}/c/${b.id}`, { width: 900, margin: 2 });
  return <><div className="card"><h1>{b.name}</h1><p>اعرض هذا QR لعملائك</p><img src={src} alt="رمز QR لبطاقة الولاء" /></div>
    <div className="noprint"><a className="btn" href={src} download="stampqr.png">تحميل QR</a><Print /><a className="btn" href="/merchant">رجوع</a></div></>;
}
