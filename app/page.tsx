import Link from 'next/link';
export default function Home() {
  return <><h1>StampQR</h1><h2>اجمع الملصقات واربح مكافآت</h2><p>بطاقة ولاءك أصبحت رقمية.</p>
    <Link className="btn" href="/join">ابدأ الآن</Link><Link className="btn" href="/join?role=merchant">دخول أصحاب الأعمال</Link></>;
}
