import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { need } from '@/lib/auth';
import { appleReady, googleReady } from '@/lib/wallet';
import { q } from '@/lib/db';
import { makeCode } from '@/lib/actions';
import { Dots } from '@/lib/dots';
import { Refresh, Submit } from '@/lib/ui';
export default async function Card({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const u = await need('customer', `/join?next=/c/${id}`);
  const [d] = await q(`select b.name,l.reward_name reward,l.stamps_required total,cc.id cc,coalesce(cc.stamps,0) stamps,cc.completed,x.code
    from businesses b join loyalty_cards l on l.business_id=b.id and l.active
    left join customer_cards cc on cc.loyalty_card_id=l.id and cc.customer_id=$2
    left join codes x on x.customer_card_id=cc.id and x.expires_at>now() where b.id=$1`, [id, u.id]);
  if (!d) notFound();
  const ua = (await headers()).get('user-agent') ?? '', ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
  const apple = d.cc && appleReady() && !android, google = d.cc && googleReady() && !ios;
  const history = await q('select id,created_at from stamps where customer_card_id=$1 order by id desc limit 10', [d.cc]);
  const [used] = await q("select count(*)::int n from rewards where customer_card_id=$1 and status='redeemed'", [d.cc]);
  return <><Refresh /><a className="btn" href="/me">بطاقاتي</a>
    <section className="card" aria-live="polite"><h1>{d.name}</h1><h2>{d.reward}</h2><Dots n={d.stamps} total={d.total} />
      <p>{d.completed ? 'مبروك! 🎉 لقد حصلت على مكافأتك' : `المتبقي: ${d.total - d.stamps}`}</p>
      {d.code && <><p className="code">{d.code}</p><p>أعطِ الرمز للموظف. صالح لدقيقتين.</p></>}
      <form action={makeCode}><input type="hidden" name="business" value={id} /><Submit>{d.completed ? 'استخدام المكافأة' : 'احصل على رمز الملصق'}</Submit></form>
      {(apple || google) && <div><h3>احفظ بطاقتك في المحفظة</h3>{apple && <a className="btn" href={`/api/wallet/apple/${d.cc}`}>Add to Apple Wallet</a>}{google && <a className="btn" href={`/api/wallet/google/${d.cc}`}>Add to Google Wallet</a>}</div>}
      <small>ملصق واحد لكل عملية شراء يؤكدها الموظف. المكافآت المستخدمة: {used.n}</small></section>
    <h3>السجل</h3>{history.length ? <ul>{history.map(h => <li key={h.id}>ملصق: {h.created_at.toLocaleString('ar')}</li>)}</ul> : <p>لا توجد زيارات بعد.</p>}</>;
}
