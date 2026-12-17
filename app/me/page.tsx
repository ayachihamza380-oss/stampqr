import Link from 'next/link';
import { need } from '@/lib/auth';
import { q } from '@/lib/db';
import { logout } from '@/lib/actions';
import { Dots } from '@/lib/dots';
export default async function Me() {
  const u = await need('customer', '/join');
  const cards = await q(`select b.id,b.name,l.reward_name reward,l.stamps_required total,cc.stamps from customer_cards cc
    join loyalty_cards l on l.id=cc.loyalty_card_id join businesses b on b.id=l.business_id where cc.customer_id=$1 order by cc.updated_at desc`, [u.id]);
  return <><h1>أهلاً {u.name}</h1>
    {cards.length === 0 && <p>لا توجد بطاقات. امسح رمز QR في المتجر لتبدأ.</p>}
    {cards.map(c => <Link className="card" key={c.id} href={`/c/${c.id}`}><h2>{c.name}</h2><p>{c.reward}</p><Dots n={c.stamps} total={c.total} /></Link>)}
    <form action={logout}><button>خروج</button></form></>;
}
