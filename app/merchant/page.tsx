import { need } from '@/lib/auth';
import { q } from '@/lib/db';
import { confirm, saveCard, logout } from '@/lib/actions';
import { Submit } from '@/lib/ui';
export default async function Merchant({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const u = await need('merchant', '/join?role=merchant'), { m } = await searchParams;
  const [b] = await q('select b.id,b.name,l.reward_name reward,l.stamps_required total,l.id card from businesses b join loyalty_cards l on l.business_id=b.id where owner_id=$1', [u.id]);
  const rows = b ? await q(`select cc.id,us.name,cc.stamps,max(s.created_at) last,count(s.id)::int visits,
    (select count(*)::int from rewards r where r.customer_card_id=cc.id) earned,
    (select count(*)::int from rewards r where r.customer_card_id=cc.id and status='redeemed') redeemed
    from customer_cards cc join users us on us.id=cc.customer_id left join stamps s on s.customer_card_id=cc.id
    where cc.loyalty_card_id=$1 group by cc.id,us.name order by last desc nulls last`, [b.card]) : [];
  const sum = (k: string) => rows.reduce((a, r) => a + r[k], 0);
  const stats = [['العملاء', rows.length], ['الزيارات والملصقات', sum('visits')], ['مكافآت مكتسبة', sum('earned')], ['مكافآت مستخدمة', sum('redeemed')],
    ['نسبة إكمال البطاقة', (rows.length ? Math.round(100 * rows.filter(r => r.earned).length / rows.length) : 0) + '%']];
  return <><h1>{b?.name ?? 'أنشئ بطاقتك'}</h1>{m && <p role="status">{m}</p>}
    {b && <><form action={confirm} className="card"><h2>تأكيد عملية</h2>
      <input name="code" required inputMode="numeric" pattern="\d{6}" aria-label="رمز العميل" placeholder="رمز العميل (6 أرقام)" />
      <Submit name="op" value="stamp">إضافة ملصق</Submit><Submit name="op" value="redeem">صرف المكافأة</Submit></form>
      <a className="btn" href="/merchant/qr">عرض رمز QR</a>
      <div className="card">{stats.map(([k, v]) => <p key={k}>{k}: <b>{v}</b></p>)}</div>
      <h2>العملاء</h2>{rows.length === 0 && <p>لا يوجد عملاء بعد. اعرض رمز QR.</p>}
      {rows.map(r => <div className="card" key={r.id}><b>{r.name}</b><p>الملصقات: {r.stamps}/{b.total}، المكافآت: {r.earned}، آخر زيارة: {r.last?.toLocaleDateString('ar') ?? 'لا يوجد'}</p></div>)}</>}
    <form action={saveCard} className="card"><h2>بطاقة الولاء</h2>
      <input name="business" required defaultValue={b?.name} aria-label="اسم النشاط" placeholder="اسم النشاط" />
      <input name="reward" required defaultValue={b?.reward} aria-label="المكافأة" placeholder="اسم المكافأة" />
      <input name="required" type="number" min={2} max={20} required defaultValue={b?.total ?? 4} aria-label="عدد الملصقات" />
      {rows.length > 0 && <small>المكافأة والعدد ثابتان بعد انضمام العملاء.</small>}<Submit>حفظ البطاقة</Submit></form>
    <form action={logout}><button>خروج</button></form></>;
}
